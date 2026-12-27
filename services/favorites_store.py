import os
import json
import time
from core.cache import CACHE_LOCK, FAVORITE_CACHE_TTL, favorite_cache, set_favorite_cache
from core.storage import MY_FAVORITES_FILE, with_file_lock
from services.rule34_api import API_POSTS_PAGE_LIMIT, REAL_USER_AGENT, fetch_posts_data_parallel, session
from services.credentials import get_saved_api_key


FAVORITES_PURGE_DAYS = 20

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

FAVORITES_MAX_PAGES = 10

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
