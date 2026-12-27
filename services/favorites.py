"""Избранное: слияние локальной и облачной копий и отметка на rule34."""
import json
import time

from core.cache import invalidate_caches
from services.credentials import get_saved_api_key
from services.favorites_store import (
    are_favorites_equal,
    check_is_favorited,
    load_my_favorites,
    save_my_favorites_optimized,
)
from services.rule34_api import REAL_USER_AGENT, session
from services.sync.remote import get_remote_favorites, save_remote_favorites
from services.errors import ApiError


def active_only(favorites):
    """Только активные записи: томбстоны is_deleted=1 не показываем."""
    return [f for f in (favorites or []) if f.get('is_deleted', 0) == 0]


def merge_favorites(local, remote):
    """Сливает облачную и локальную копии по id.

    Берём облачный порядок и облачные записи; локальная запись с более свежим
    change побеждает. Записи, которых нет в облаке, добавляются в конец.
    """
    if remote is None:
        return list(local or [])
    merged = list(remote)
    remote_changes = {str(f.get('id')): int(f.get('change') or 0) for f in remote}
    for local_fav in local or []:
        fid = str(local_fav.get('id'))
        if fid not in remote_changes:
            merged.append(local_fav)
        elif int(local_fav.get('change') or 0) > remote_changes[fid]:
            merged = [f for f in merged if str(f.get('id')) != fid]
            merged.append(local_fav)
    return merged


def load_local():
    """Локальная копия без обращения к облаку."""
    return load_my_favorites()


def load_favorites():
    """Активные избранные; при расхождении с облаком обе копии обновляются."""
    local = load_my_favorites()
    remote = get_remote_favorites()
    if remote is None:
        return active_only(local)
    merged = merge_favorites(local, remote)
    if not are_favorites_equal(merged, local):
        if not save_my_favorites_optimized(merged):
            raise ApiError('favorites_not_saved', 500)
    if not are_favorites_equal(merged, remote):
        save_remote_favorites(merged)
    return active_only(merged)


def apply_action(favorites, post_id, action, now_ms):
    """Новая копия списка после add/delete для post_id."""
    result = [dict(f) for f in (favorites or [])]
    pid = str(post_id)
    index = next((i for i, f in enumerate(result) if str(f.get('id')) == pid), None)
    if action == 'add':
        if index is not None:
            result[index]['is_deleted'] = 0
            result[index]['change'] = now_ms
        else:
            result.insert(0, {'id': pid, 'change': now_ms, 'is_deleted': 0})
    elif action == 'delete':
        if index is not None:
            result[index]['is_deleted'] = 1
            result[index]['change'] = now_ms
        else:
            result.insert(0, {'id': pid, 'change': now_ms, 'is_deleted': 1})
    return result


def set_favorite(post_id, action):
    """Меняет локальную отметку и возвращает число активных избранных."""
    if not post_id or not action:
        raise ApiError('Missing postId or action', 400)
    favorites = apply_action(load_my_favorites(), post_id, action, int(time.time() * 1000))
    if not save_my_favorites_optimized(favorites):
        raise ApiError('favorites_not_saved', 500)
    save_remote_favorites(favorites)
    return len(active_only(favorites))


def remote_candidates(action, post_id, user_id, api_key):
    """Адреса rule34, которыми пробуем поставить или снять избранное."""
    pid = str(post_id)
    if action == 'add':
        return [
            f'https://rule34.xxx/index.php?page=favorites&s=save&id={pid}&user_id={user_id}&api_key={api_key}',
            f'https://api.rule34.xxx/index.php?page=dapi&s=favorite&q=add&id={pid}&user_id={user_id}&api_key={api_key}',
            f'https://rule34.xxx/index.php?page=favorites&s=add&id={pid}&user_id={user_id}&api_key={api_key}',
        ]
    return [
        f'https://rule34.xxx/index.php?page=favorites&s=delete&id={pid}&user_id={user_id}&api_key={api_key}',
        f'https://api.rule34.xxx/index.php?page=dapi&s=favorite&q=delete&id={pid}&user_id={user_id}&api_key={api_key}',
    ]


def remote_headers(post_id, user_id, api_key):
    return {
        'User-Agent': REAL_USER_AGENT,
        'Referer': f'https://rule34.xxx/index.php?page=post&s=view&id={post_id}',
        'Cookie': f'user_id={user_id}; pass_hash={api_key}; api_key={api_key}',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    }


def toggle_remote_favorite(post_id, action):
    """Подтверждает отметку на rule34; без подтверждения поднимает 502."""
    user_id, api_key = get_saved_api_key()
    if not user_id or not api_key:
        raise ApiError('Необходима авторизация!', 401)

    pid = str(post_id)
    is_fav_initially = check_is_favorited(user_id, pid, api_key=api_key)
    if action == 'add' and is_fav_initially:
        invalidate_caches()
        return {'ok': True, 'verified': True, 'message': 'Уже в фаворитах'}
    if action == 'delete' and not is_fav_initially:
        invalidate_caches()
        return {'ok': True, 'verified': True, 'message': 'Уже не в фаворитах'}

    headers = remote_headers(pid, user_id, api_key)
    verified = False
    attempts = 0
    for url in remote_candidates(action, pid, user_id, api_key):
        attempts += 1
        try:
            session.get(url, headers=headers, timeout=10)
        except Exception:                           # noqa: BLE001
            continue
        is_fav_now = check_is_favorited(user_id, pid, api_key=api_key, use_cache=False)
        if (action == 'add' and is_fav_now) or (action == 'delete' and not is_fav_now):
            verified = True
            break

    invalidate_caches()
    if not verified:
        # Ни один способ не сработал: rule34 не принял изменение. Раньше это
        # уходило как 200 с ok:true и verified:false — ошибка выглядела
        # успехом. Теперь это честная ошибка шлюза. Локальная отметка уже
        # сохранена отдельным запросом /api/my-favorites.
        raise ApiError(
            'rule34 не подтвердил изменение — в галерее отметка сохранена локально',
            502,
        )
    return {'ok': True, 'verified': True}


def remote_favorites(user_id, api_key):
    """Список избранных с rule34 или None, если облако не ответило."""
    url = (f'https://api.rule34.xxx/index.php?page=dapi&s=post&q=index'
           f'&tags=fav:{user_id}&user_id={user_id}&api_key={api_key}'
           f'&json=1&limit=1000&fields=tag_info')
    try:
        resp = session.get(url, headers={'User-Agent': REAL_USER_AGENT}, timeout=15)
        if resp.status_code != 200:
            return None
        text = resp.text
        if not (text and text.strip().startswith('[')):
            return None
        data = json.loads(text)
        return data if isinstance(data, list) else None
    except (OSError, ValueError):
        return None
