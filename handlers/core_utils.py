import os
import json
import time
import threading
import requests
from concurrent.futures import ThreadPoolExecutor
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

from handlers.crypto_utils import aes_encrypt, aes_decrypt, get_secure_random_bytes
from handlers.network_utils import (
    NETWORK_MODE_LOCAL,
    NETWORK_MODE_LAN,
    set_network_mode,
    is_allowed_origin,
    is_allowed_target_url,
)
from handlers.cache_utils import (
    CACHE_LOCK,
    VALIDATION_CACHE_TTL,
    FAVORITE_CACHE_TTL,
    validated_keys_cache,
    favorite_cache,
    set_validated_key,
    set_favorite_cache,
    invalidate_caches,
)
from handlers.storage_utils import (
    BASE_DIR,
    API_KEY_FILE,
    API_KEY_ENCRYPTION_FILE,
    MY_FAVORITES_FILE,
    EXCLUDED_TAGS_FILE,
    SETTINGS_FILE,
    PUZZLE_COMPLETED_FILE,
    TURSO_CONFIG_FILE,
    SAFE_SCREEN_DIR,
    GAME_DATA_DIR,
    CHARACTER_FRANCHISE_CACHE_FILE,
    load_session_token,
    save_session_token,
    FILE_LOCK,
    with_file_lock,
    get_encryption_key,
    load_excluded_tags,
    save_excluded_tags,
    load_turso_config,
    save_turso_config,
    load_settings,
    is_valid_settings_key,
    sanitize_settings,
    save_settings,
    load_character_franchise_cache,
    save_character_franchise_cache,
)
from handlers.puzzle_store import (
    PUZZLES_PURGE_DAYS,
    load_puzzle_completed,
    optimize_puzzles,
    convert_puzzles_to_optimized,
    purge_old_deleted_puzzles,
    merge_puzzle_lists,
    save_puzzle_completed_optimized,
)

# Import turso_handler
from handlers import turso_handler

REAL_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

# How many days a tombstoned favorite (is_deleted=1) stays around before being
# permanently purged (physically removed from both my_favorites.json and the
# Turso 'favorites' table), instead of lingering forever as a hidden row.
FAVORITES_PURGE_DAYS = 20
# Locks
# Room multiplayer directory lock (used by /api/rooms/*)
ROOM_LOCK = threading.RLock()

# Requests Session
session = requests.Session()
adapter = HTTPAdapter(
    max_retries=Retry(total=3, connect=3, backoff_factor=0.1),
    pool_connections=20,
    pool_maxsize=50
)
session.mount('https://', adapter)
session.mount('http://', adapter)

@with_file_lock
def get_saved_api_key():
    if os.path.exists(API_KEY_FILE):
        try:
            with open(API_KEY_FILE, 'r', encoding='utf-8') as f:
                content = f.read().strip()
            if not content:
                return None, None
            
            try:
                creds_data = json.loads(content)
                if isinstance(creds_data, dict) and 'user_id' in creds_data and 'encrypted_api_key' in creds_data:
                    user_id = creds_data['user_id']
                    encrypted_api_key = creds_data['encrypted_api_key']
                    key = get_encryption_key()
                    api_key = aes_decrypt(key, encrypted_api_key)
                    return user_id, api_key
            except json.JSONDecodeError:
                try:
                    key = get_encryption_key()
                    payload = aes_decrypt(key, content)
                    parts = payload.split(':', 1)
                    if len(parts) >= 2:
                        return parts[0], parts[1]
                except Exception:
                    parts = content.split(':')
                    if len(parts) >= 2:
                        return parts[0], ':'.join(parts[1:])
        except Exception as e:
            print('Error reading API key file:', e)
    return None, None

@with_file_lock
def save_api_creds(user_id, api_key):
    """Сохраняет креды, зашифровав api_key.

    Пишем через временный файл и os.replace: если процесс упадёт или питание
    пропадёт посреди записи, на диске останется либо старый полный файл, либо
    новый полный — но не обрезанный JSON, из которого креды уже не прочитать.

    Раньше здесь после ошибки записи шёл ВТОРОЙ такой же блок записи (просто
    продублированный), а за ним второй `except` — синтаксически недостижимый.
    Повторять ровно ту же операцию, которая только что упала, смысла нет:
    если диск недоступен или нет прав, второй заход упадёт так же. Поэтому
    ошибка теперь просто логируется и возвращается False — вызывающий код
    (auth_routes) по False поймёт, что креды не сохранены.
    """
    tmp_path = API_KEY_FILE + '.tmp'
    try:
        os.makedirs(os.path.dirname(API_KEY_FILE), exist_ok=True)
        key = get_encryption_key()
        creds_data = {
            'user_id': user_id,
            'encrypted_api_key': aes_encrypt(key, api_key)
        }
        with open(tmp_path, 'w', encoding='utf-8') as f:
            json.dump(creds_data, f, ensure_ascii=False, indent=2)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp_path, API_KEY_FILE)
        try:
            os.chmod(API_KEY_FILE, 0o600)
        except Exception:
            # На Windows chmod меняет только read-only-флаг, реальных прав
            # файл этим не получает. Не критично: креды и так зашифрованы.
            pass
        return True
    except Exception as e:
        print('Error saving API creds:', e)
        try:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)
        except Exception:
            pass
        return False

@with_file_lock
def clear_creds():
    with CACHE_LOCK:
        validated_keys_cache.clear()
    invalidate_caches()
    if os.path.exists(API_KEY_FILE):
        try:
            os.remove(API_KEY_FILE)
        except Exception as e:
            print('Error clearing creds:', e)

def api_key_status(user_id, api_key):
    """Проверяет ключи и отвечает одним из трёх слов.

    'valid' — ключи рабочие; 'invalid' — сервер rule34 их отверг; 'unknown' —
    проверить не удалось (нет сети, таймаут, ответ не разобрать).

    Третье состояние нужно, чтобы отличать «ключ неверный» от «сети нет».
    Без него любой сбой связи выглядел как неверный ключ, и сохранённые
    ключи стирались: вход слетал при каждом запуске без интернета.
    """
    if not user_id or not api_key:
        return 'invalid'

    if not user_id.isdigit():
        return 'invalid'

    cache_key = f"{user_id}:{api_key}"
    now = time.time()
    with CACHE_LOCK:
        if cache_key in validated_keys_cache:
            is_valid, ts = validated_keys_cache[cache_key]
            if now - ts < VALIDATION_CACHE_TTL:
                return 'valid' if is_valid else 'invalid'

    url = 'https://api.rule34.xxx/index.php'
    params = {
        'page': 'dapi',
        's': 'post',
        'q': 'index',
        'user_id': user_id,
        'api_key': api_key,
        'limit': '1',
        'json': '1'
    }
    headers = {'User-Agent': REAL_USER_AGENT}
    try:
        resp = session.get(url, params=params, headers=headers, timeout=10)
        
        if resp.status_code in (401, 403):
            set_validated_key(cache_key, False)
            return 'invalid'
            
        text = resp.text or ""
        if "Missing authentication" in text or "Unauthorized" in text:
            set_validated_key(cache_key, False)
            return 'invalid'
            
        if resp.status_code == 200:
            stripped = text.strip()
            if stripped.startswith('[') or stripped.startswith('<'):
                set_validated_key(cache_key, True)
                return 'valid'
                
        print(f"Validation failed for {user_id} with status {resp.status_code}")
        set_validated_key(cache_key, False)
        return 'invalid'
    except Exception as e:
        # Сеть недоступна или ответ не пришёл: это не повод стирать ключи.
        print('API key check error:', e)
        return 'unknown'


def check_api_key_valid(user_id, api_key):
    """Короткий ответ на вопрос «ключи рабочие?» для остального кода."""
    return api_key_status(user_id, api_key) == 'valid'

def purge_old_deleted_favorites(favorites, days=FAVORITES_PURGE_DAYS):
    """Physically drop tombstoned favorites (is_deleted=1) whose 'change'
    timestamp is older than `days` days — this is the actual permanent-delete
    step of the mark-then-purge lifecycle: is_deleted=1 stops a favorite from
    being shown/re-added, and after this many days it's dropped from the list
    entirely instead of lingering forever. Only ever touches records already
    marked is_deleted=1 — an active favorite is never removed here regardless
    of how old it is. Returns (kept_list, changed_bool)."""
    if not favorites:
        return favorites, False
    cutoff = int(time.time() * 1000) - days * 24 * 60 * 60 * 1000
    kept = [
        f for f in favorites
        if not (isinstance(f, dict) and f.get('is_deleted', 0) == 1 and f.get('change', 0) < cutoff)
    ]
    return kept, len(kept) != len(favorites)

@with_file_lock
def load_my_favorites():
    try:
        if os.path.exists(MY_FAVORITES_FILE):
            with open(MY_FAVORITES_FILE, 'r', encoding='utf-8') as f:
                content = f.read().strip()
                if content:
                    data = json.loads(content)
                    if isinstance(data, list):
                        # Detect "old" (pre-optimized) format by the presence of full post-data
                        # fields (tags/file_url/etc). NOTE: this used to be `len(data[0]) <= 2`,
                        # which broke the moment `is_deleted` became a normal 3rd field on every
                        # entry — every already-optimized favorite (id, change, is_deleted) was
                        # misdetected as "old format" and silently stripped of is_deleted on
                        # every single load (see convert_favorites_to_optimized below), which is
                        # why removed favorites kept coming back. Checking for the real markers
                        # of the old raw-post format is what actually distinguishes the formats.
                        OLD_FORMAT_MARKER_KEYS = ('tags', 'file_url', 'sample_url', 'preview_url', 'score', 'rating')
                        looks_old = bool(data) and isinstance(data[0], dict) and any(k in data[0] for k in OLD_FORMAT_MARKER_KEYS)
                        if data == [] or (isinstance(data[0], dict) and 'id' in data[0] and not looks_old):
                            purged, changed = purge_old_deleted_favorites(data)
                            if changed:
                                print(f'[Favorites Purge] Removed {len(data) - len(purged)} tombstoned favorite(s) older than {FAVORITES_PURGE_DAYS} days (local)')
                                save_my_favorites_optimized(purged)
                            return purged
                        print('Converting old favorites format to new optimized format...')
                        converted = convert_favorites_to_optimized(data)
                        purged, changed = purge_old_deleted_favorites(converted)
                        if changed:
                            print(f'[Favorites Purge] Removed {len(converted) - len(purged)} tombstoned favorite(s) older than {FAVORITES_PURGE_DAYS} days (local)')
                            save_my_favorites_optimized(purged)
                        return purged
        else:
            dir_path = os.path.dirname(MY_FAVORITES_FILE)
            if dir_path:
                os.makedirs(dir_path, exist_ok=True)
            with open(MY_FAVORITES_FILE, 'w', encoding='utf-8') as f:
                json.dump([], f, ensure_ascii=False, indent=2)
    except Exception as e:
        print('Error loading my_favorites.json:', e)
    return []

@with_file_lock
def convert_favorites_to_optimized(old_favorites):
    optimized = []
    for fav in old_favorites:
        if isinstance(fav, dict):
            fav_id = fav.get('id')
            if fav_id:
                # Preserve is_deleted if it's already present on the entry — this function is
                # meant for genuinely old raw-post-data records that never had it, but defensively
                # carrying it over (instead of dropping it) means a false "old format" detection
                # can no longer silently un-delete a tombstoned favorite.
                optimized.append({
                    'id': fav_id,
                    'change': fav.get('change', 0),
                    'is_deleted': fav.get('is_deleted', 0)
                })
    save_my_favorites_optimized(optimized)
    return optimized

@with_file_lock
def save_my_favorites_optimized(favorites):
    try:
        os.makedirs(os.path.dirname(MY_FAVORITES_FILE), exist_ok=True)
        with open(MY_FAVORITES_FILE, 'w', encoding='utf-8') as f:
            json.dump(favorites, f, ensure_ascii=False, indent=2)
        return True
    except Exception as e:
        print('Error saving my_favorites.json:', e)
        return False

def are_favorites_equal(list_a, list_b):
    if not isinstance(list_a, list) or not isinstance(list_b, list):
        return False
    if len(list_a) != len(list_b):
        return False
    map_a = {str(f.get('id')): f for f in list_a if isinstance(f, dict)}
    for f in list_b:
        if not isinstance(f, dict):
            return False
        fid = str(f.get('id'))
        if fid not in map_a:
            return False
        if f.get('change', 0) != map_a[fid].get('change', 0) or f.get('is_deleted', 0) != map_a[fid].get('is_deleted', 0):
            return False
    return True

def enrich_favorites_with_post_data(optimized_favorites):
    """Дополняет "оптимизированное" избранное (id/change/is_deleted) полными
    данными постов. Данные всегда берутся из API заново, никогда из кэша —
    избранное обязано показывать актуальную информацию.

    Раньше здесь был последовательный цикл с отдельным запросом на каждый пост:
    сотня избранных = сотня запросов друг за другом. Теперь сначала идёт один
    пакетный запрос `tags=fav:<user_id>` (он и так возвращает полные данные обо
    всём избранном пользователя), и только то, чего в нём не оказалось,
    добирается поштучно — зато параллельно."""
    need_ids = [
        str(f['id']) for f in optimized_favorites
        if isinstance(f, dict) and 'id' in f and 'image' not in f
    ]

    posts_by_id = {}
    if need_ids:
        posts_by_id = fetch_all_favorites_from_api()
        # Посты, которых нет в списке fav: пользователя — например, добавленные
        # вручную по ID через /api/add-post-by-id, или уже удалённые из
        # избранного на самом сайте, но ещё живые в локальном списке.
        missing = [pid for pid in need_ids if pid not in posts_by_id]
        if missing:
            posts_by_id.update(fetch_posts_data_parallel(missing))

    enriched = []
    for fav in optimized_favorites:
        if isinstance(fav, dict) and 'id' in fav and 'image' not in fav:
            fav_id = fav['id']
            base = {
                'id': fav_id,
                'change': fav.get('change', 0),
                'is_deleted': fav.get('is_deleted', 0)
            }
            post_data = posts_by_id.get(str(fav_id))
            if post_data:
                enriched.append({**base, **post_data})
            else:
                enriched.append({**base, 'api_failed': True})
        else:
            enriched.append(fav)
    return enriched

def fetch_post_data(post_id):
    try:
        user_id, api_key = get_saved_api_key()
        url = f"https://api.rule34.xxx/index.php?page=dapi&s=post&q=index&id={post_id}&json=1&fields=tag_info"
        if user_id:
            url += f"&user_id={user_id}"
        if api_key:
            url += f"&api_key={api_key}"
        headers = {'User-Agent': REAL_USER_AGENT}
        response = session.get(url, headers=headers, timeout=10)
        if response.status_code == 200:
            text = response.text
            if text and text.strip().startswith('['):
                posts = json.loads(text)
                if isinstance(posts, list) and len(posts) > 0:
                    return posts[0]
    except Exception as e:
        print(f'Error fetching post data for ID {post_id}: {e}')
    return None

# Сколько запросов к API rule34 идёт одновременно, когда данные постов
# приходится добирать поштучно. Число намеренно небольшое: ToS API просит не
# долбить сервис, а лимиты там могут поменяться в любой момент — шесть потоков
# дают ускорение в разы против последовательного цикла и при этом не выглядят
# как флуд.
POST_FETCH_WORKERS = 6

# Хардлимит API rule34 на один запрос списка постов — больше 1000 за раз отдать
# нельзя, дальше только через pid (номер страницы).
API_POSTS_PAGE_LIMIT = 1000
# Потолок страниц на всякий случай, чтобы кривой ответ API не превратился в
# бесконечный цикл запросов.
FAVORITES_MAX_PAGES = 10

def fetch_posts_data_parallel(post_ids):
    """Тянет данные постов по списку ID параллельно вместо последовательного
    цикла. Данные НЕ кэшируются — каждый вызов реально идёт в API, чтобы
    информация всегда была свежей; ускорение достигается только за счёт
    одновременности запросов. Возвращает {str(post_id): post_dict}, и только
    для тех ID, по которым API реально что-то отдал."""
    ids = [str(pid) for pid in post_ids if pid]
    if not ids:
        return {}
    result = {}
    with ThreadPoolExecutor(max_workers=min(POST_FETCH_WORKERS, len(ids))) as pool:
        for pid, post in zip(ids, pool.map(fetch_post_data, ids)):
            if post:
                result[pid] = post
    return result

def fetch_all_favorites_from_api():
    """Один запрос (плюс по одному на каждую следующую 1000) вместо N запросов
    по одному посту: метатег `fav:<user_id>` возвращает полные данные сразу обо
    всех постах в избранном пользователя. Свежесть та же самая — просто данные
    добываются за один заход, а не сотней последовательных обращений.
    Возвращает {str(id): post} либо {}, если ключей нет или запрос не удался."""
    user_id, api_key = get_saved_api_key()
    if not user_id or not api_key:
        return {}
    posts_by_id = {}
    try:
        for page in range(FAVORITES_MAX_PAGES):
            url = (
                'https://api.rule34.xxx/index.php?page=dapi&s=post&q=index'
                f'&tags=fav:{user_id}&user_id={user_id}&api_key={api_key}'
                f'&json=1&fields=tag_info&limit={API_POSTS_PAGE_LIMIT}&pid={page}'
            )
            resp = session.get(url, headers={'User-Agent': REAL_USER_AGENT}, timeout=20)
            if resp.status_code != 200:
                break
            text = (resp.text or '').strip()
            if not text.startswith('['):
                break
            batch = json.loads(text)
            if not isinstance(batch, list) or not batch:
                break
            for post in batch:
                if isinstance(post, dict) and post.get('id') is not None:
                    posts_by_id[str(post['id'])] = post
            if len(batch) < API_POSTS_PAGE_LIMIT:
                break
    except Exception as e:
        print('Error bulk-fetching favorites from API:', e)
    return posts_by_id

def _puzzle_source_fields(puzzle):
    """Достаёт из записи пазла (в любом из исторических форматов) id поста,
    URL картинки и размеры — ровно то, что нужно и для проверки "чего не
    хватает", и для сборки итоговой записи."""
    post_id = puzzle.get('postId') or puzzle.get('id') or (puzzle.get('post', {}).get('id') if isinstance(puzzle.get('post'), dict) else None)
    image_url = puzzle.get('imageUrl') or puzzle.get('thumbnail')
    post_obj = puzzle.get('post') or {}
    if not image_url and isinstance(post_obj, dict):
        image_url = post_obj.get('sample_url') or post_obj.get('file_url') or post_obj.get('preview_url')
    width = puzzle.get('width') or (post_obj.get('width') if isinstance(post_obj, dict) else None)
    height = puzzle.get('height') or (post_obj.get('height') if isinstance(post_obj, dict) else None)
    return post_id, image_url, width, height

def enrich_puzzles_with_post_data(optimized_puzzles):
    # Данные постов для пазлов без сохранённой картинки раньше добирались
    # последовательно прямо в цикле ниже — на десятке-другом таких пазлов
    # запросы шли друг за другом, и /api/puzzle-completed отвечал секундами.
    # Сначала выясняем, чего не хватает, и тянем всё одним параллельным заходом.
    need_ids = []
    for puzzle in optimized_puzzles:
        if not isinstance(puzzle, dict):
            continue
        # Удалённые не тянем: картинка им больше не нужна.
        if puzzle.get('is_deleted', 0) == 1:
            continue
        post_id, image_url, _, _ = _puzzle_source_fields(puzzle)
        if post_id and not image_url:
            need_ids.append(str(post_id))
    posts_by_id = fetch_posts_data_parallel(need_ids) if need_ids else {}

    enriched = []
    for puzzle in optimized_puzzles:
        if isinstance(puzzle, dict):
            # Томбстон переживает enrichment как есть — картинку для него
            # не добираем, но и не теряем флаг удаления.
            if puzzle.get('is_deleted', 0) == 1:
                enriched.append(puzzle)
                continue
            post_id, image_url, width, height = _puzzle_source_fields(puzzle)
            if not post_id:
                continue

            # Не тянуть API за картинкой удалённого пазла уже обработано выше,
            # но добирать её для ЖИВОГО пазла по-прежнему надо.
            if not image_url:
                post_data = posts_by_id.get(str(post_id))
                if post_data:
                    image_url = post_data.get('sample_url') or post_data.get('file_url') or post_data.get('preview_url') or ""
                    width = post_data.get('width') or 1000
                    height = post_data.get('height') or 1000
                    puzzle['imageUrl'] = image_url
                    puzzle['width'] = width
                    puzzle['height'] = height

            image_url = image_url or ""
            width = width or 1000
            height = height or 1000

            minimal_post = {
                'id': int(post_id) if str(post_id).isdigit() else post_id,
                'width': width,
                'height': height,
                'sample_url': image_url,
                'file_url': image_url,
                'preview_url': image_url
            }

            enriched.append({
                'id': post_id,
                'postId': post_id,
                'imageUrl': image_url,
                'thumbnail': image_url,
                'width': width,
                'height': height,
                'post': minimal_post,
                'variants': puzzle.get('variants', []),
                'lastUpdated': puzzle.get('lastUpdated', ''),
                # Томбстон должен пережить enrichment-раундтрип, иначе удаление
                # (is_deleted=1) потеряется на пути файл -> /api/puzzle-completed
                # -> клиент и пазл «воскреснет».
                'is_deleted': puzzle.get('is_deleted', 0),
                'change': puzzle.get('change', 0)
            })
        else:
            enriched.append(puzzle)
    return enriched

def check_is_favorited(user_id, post_id, api_key=None, use_cache=True):
    pid_str = str(post_id)
    cache_key = f"{user_id}:{pid_str}"
    now = time.time()
    if use_cache:
        with CACHE_LOCK:
            if cache_key in favorite_cache:
                is_fav, ts = favorite_cache[cache_key]
                if now - ts < FAVORITE_CACHE_TTL:
                    return is_fav

    if not api_key:
        _, api_key = get_saved_api_key()

    try:
        fav_url = f"https://rule34.xxx/index.php?page=favorites&s=view&id={user_id}"
        cookie_val = f'user_id={user_id}; pass_hash={api_key}; api_key={api_key}' if api_key else f'user_id={user_id}'
        headers = {'User-Agent': REAL_USER_AGENT, 'Cookie': cookie_val}
        resp = session.get(fav_url, headers=headers, timeout=10)
        if resp.status_code == 200:
            html = resp.text
            if (f'id="p{pid_str}"' in html or f'id=p{pid_str}' in html 
                or f'page=post&s=view&id={pid_str}' in html 
                or f'page=post&amp;s=view&amp;id={pid_str}' in html):
                set_favorite_cache(cache_key, True)
                return True
    except Exception as e:
        print('Error in check_is_favorited HTML:', e)

    try:
        url = f"https://api.rule34.xxx/index.php?page=dapi&s=post&q=index&tags=fav:{user_id}&json=1&limit=1000"
        if user_id:
            url += f"&user_id={user_id}"
        if api_key:
            url += f"&api_key={api_key}"
        headers = {'User-Agent': REAL_USER_AGENT}
        resp = session.get(url, headers=headers, timeout=10)
        if resp.status_code == 200:
            text = resp.text
            if text and text.strip().startswith('['):
                posts = json.loads(text)
                if isinstance(posts, list) and any(str(p.get('id')) == pid_str for p in posts):
                    set_favorite_cache(cache_key, True)
                    return True
    except Exception as e:
        print('Error in check_is_favorited DAPI:', e)

    set_favorite_cache(cache_key, False)
    return False

def get_turso_settings():
    return turso_handler.get_turso_settings(load_settings, load_turso_config)

def execute_turso_query(sql, params=None):
    return turso_handler.execute_turso_query(sql, params, session, load_settings, load_turso_config)

def initialize_turso_tables():
    return turso_handler.initialize_turso_tables(session, load_settings, load_turso_config)

def get_turso_favorites():
    return turso_handler.get_turso_favorites(session, load_settings, load_turso_config, purge_days=FAVORITES_PURGE_DAYS)

def save_turso_favorites(favorites):
    return turso_handler.save_turso_favorites(favorites, session, load_settings, load_turso_config)

def get_turso_puzzles():
    return turso_handler.get_turso_puzzles(session, load_settings, load_turso_config, purge_days=PUZZLES_PURGE_DAYS)

def save_turso_puzzles(puzzles):
    return turso_handler.save_turso_puzzles(puzzles, session, load_settings, load_turso_config)

