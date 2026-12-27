"""Первичная синхронизация локальных данных с внешней БД при старте сервера.

Вызывается из server.py (а также может вызываться из gunicorn-хука или ручного
скрипта). Работает с любым настроенным провайдером синхронизации (libSQL/sqld
или собственный REST-сервер).
"""

from core import console as ui
from services.favorites_store import (
    are_favorites_equal,
    load_my_favorites,
    enrich_favorites_with_post_data,
    save_my_favorites_optimized,
)
from services.sync.remote import (
    get_sync_settings,
    initialize_sync_tables,
    get_remote_favorites,
    save_remote_favorites,
    get_remote_puzzles,
    save_remote_puzzles,
)
from services.puzzle_store import (
    load_puzzle_completed,
    optimize_puzzles,
    save_puzzle_completed_optimized,
    merge_puzzle_lists,
)


def _merge_favorites(remote_favorites, local_favorites):
    """Объединяет избранное с удалённого сервера и с диска.

    Побеждает запись с более свежим `change`, чтобы удаления (is_deleted=1)
    перекрывали более старые активные записи с других устройств.
    """
    merged = {str(f.get('id')): f for f in remote_favorites}
    for fid, local_fav in {str(f.get('id')): f for f in local_favorites}.items():
        if fid not in merged:
            merged[fid] = local_fav
        elif int(local_fav.get('change') or 0) > int(merged[fid].get('change') or 0):
            merged[fid] = local_fav
    return list(merged.values())


def _merge_puzzles(remote_puzzles, local_puzzles):
    """Сливает пазлы по ключу записи (свежесть — lastUpdated и change)."""
    return merge_puzzle_lists(remote_puzzles, local_puzzles)


def _puzzles_changed(remote_puzzles, merged_puzzles):
    """Отличается ли слитый список от того, что уже лежит на сервере синхронизации."""
    remote_map = {str(p.get('postId', p.get('id', ''))): p for p in remote_puzzles}
    for puzzle in merged_puzzles:
        pid = str(puzzle.get('postId', puzzle.get('id', '')))
        old = remote_map.get(pid)
        if old is None:
            return True
        if (
            puzzle.get('lastUpdated', '') != old.get('lastUpdated', '')
            or int(puzzle.get('change', 0) or 0) != int(old.get('change', 0) or 0)
            or int(puzzle.get('is_deleted', 0) or 0) != int(old.get('is_deleted', 0) or 0)
            or puzzle.get('variants') != old.get('variants')
        ):
            return True
    return False


def sync_favorites_on_startup(lang='en'):
    """Сливает избранное. Возвращает (было_изменение, счётчик)."""
    remote_favorites = get_remote_favorites()
    local_favorites = load_my_favorites()

    if remote_favorites is None:
        if local_favorites:
            ui.info(ui.t(lang, 'sync_upload_fav', count=len(local_favorites)))
            if not save_remote_favorites(enrich_favorites_with_post_data(local_favorites)):
                ui.warn(ui.t(lang, 'sync_save_failed'))
            return True, len(local_favorites)
        return False, 0

    merged = _merge_favorites(remote_favorites, local_favorites)
    local_changed = not are_favorites_equal(merged, local_favorites)
    remote_changed = not are_favorites_equal(merged, remote_favorites)

    if local_changed:
        save_my_favorites_optimized(merged)
    if remote_changed:
        ui.info(ui.t(lang, 'sync_merge_fav', remote=len(remote_favorites),
                       local=len(local_favorites), merged=len(merged)))
        if not save_remote_favorites(enrich_favorites_with_post_data(merged)):
            ui.warn(ui.t(lang, 'sync_save_failed'))
    if local_changed or remote_changed:
        return True, len(merged)
    return False, len(remote_favorites)


def sync_puzzles_on_startup(lang='en'):
    """Сливает пазлы. Возвращает (было_изменение, счётчик)."""
    remote_puzzles = get_remote_puzzles()
    local_puzzles = load_puzzle_completed()

    if remote_puzzles and local_puzzles:
        merged = _merge_puzzles(remote_puzzles, local_puzzles)
        optimized = optimize_puzzles(merged)
        if len(optimized) > len(remote_puzzles) or _puzzles_changed(remote_puzzles, optimized):
            ui.info(ui.t(lang, 'sync_merge_puz', remote=len(remote_puzzles),
                           local=len(local_puzzles), merged=len(optimized)))
            if not save_remote_puzzles(optimized):
                ui.warn(ui.t(lang, 'sync_save_failed'))
            save_puzzle_completed_optimized(optimized)
            return True, len(optimized)
        return False, len(remote_puzzles)

    if not remote_puzzles and local_puzzles:
        ui.info(ui.t(lang, 'sync_upload_puz', count=len(local_puzzles)))
        optimized = optimize_puzzles(local_puzzles)
        if not save_remote_puzzles(optimized):
            ui.warn(ui.t(lang, 'sync_save_failed'))
        return True, len(optimized)

    return False, len(remote_puzzles or [])


def run_startup_sync(lang='en'):
    """Точка входа: готовит хранилище и сливает данные, если синхронизация включена.

    Все ошибки ловятся внутри: недоступный внешний сервер не мешает работе
    на локальных данных.
    """
    try:
        url, _token, enabled, _provider = get_sync_settings()
    except Exception as e:
        ui.warn(ui.t(lang, 'sync_settings_failed', error=e))
        return False

    if not enabled or not url:
        return False

    try:
        if not initialize_sync_tables():
            ui.error(ui.t(lang, 'sync_tables_failed'))
            return False
    except Exception as e:
        ui.error(ui.t(lang, 'sync_tables_failed') + ': ' + str(e))
        return False

    ui.good(ui.t(lang, 'sync_tables_ok'))

    try:
        sync_favorites_on_startup(lang)
    except Exception as e:
        ui.warn(ui.t(lang, 'sync_fav_failed', error=e))

    try:
        sync_puzzles_on_startup(lang)
    except Exception as e:
        ui.warn(ui.t(lang, 'sync_puz_failed', error=e))

    return True
