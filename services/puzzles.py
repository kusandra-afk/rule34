"""Библиотека собранных пазлов: слияние копий, удаление и восстановление."""
import time

from core import console as ui
from services.puzzle_store import (
    enrich_puzzles_with_post_data,
    load_puzzle_completed,
    merge_puzzle_lists,
    optimize_puzzles,
    save_puzzle_completed_optimized,
)
from services.sync.remote import get_remote_puzzles, save_remote_puzzles
from services.errors import ApiError


def active_only(puzzles):
    """Только активные записи: томбстоны is_deleted=1 — это корзина."""
    return [p for p in (puzzles or []) if not p.get('is_deleted')]


def _save_local(puzzles):
    if not save_puzzle_completed_optimized(puzzles):
        raise ApiError('puzzles_not_saved', 500)


def _save_remote(puzzles):
    """Облако необязательно: локально уже сохранено, сбой пишем в консоль."""
    try:
        save_remote_puzzles(puzzles)
    except Exception as exc:                        # noqa: BLE001
        ui.warn(f'puzzles: remote sync save failed: {exc}')


def _puzzle_key(puzzle):
    return str(puzzle.get('postId', puzzle.get('id', '')))


def _are_puzzles_equal(list_a, list_b):
    if len(list_a or []) != len(list_b or []):
        return False
    map_a = {_puzzle_key(p): p for p in (list_a or []) if isinstance(p, dict)}
    map_b = {_puzzle_key(p): p for p in (list_b or []) if isinstance(p, dict)}
    if map_a.keys() != map_b.keys():
        return False
    for key, pa in map_a.items():
        pb = map_b[key]
        if (
            pa.get('lastUpdated', '') != pb.get('lastUpdated', '')
            or int(pa.get('change', 0) or 0) != int(pb.get('change', 0) or 0)
            or int(pa.get('is_deleted', 0) or 0) != int(pb.get('is_deleted', 0) or 0)
            or pa.get('variants') != pb.get('variants')
        ):
            return False
    return True


def get_puzzles(include_deleted=False):
    """Сливает локальную и удалённую библиотеку, возвращает записи с постами."""
    remote = get_remote_puzzles()
    local = load_puzzle_completed()
    if remote is not None:
        optimized = optimize_puzzles(merge_puzzle_lists(remote, local))
        if not _are_puzzles_equal(optimized, local):
            _save_local(optimized)
        if not _are_puzzles_equal(optimized, remote):
            _save_remote(optimized)
    else:
        optimized = optimize_puzzles(local)
    enriched = enrich_puzzles_with_post_data(optimized)
    return enriched if include_deleted else active_only(enriched)


def set_puzzle_flag(action, post_id):
    """Помечает запись удалённой или возвращает её из корзины.

    Физически запись не стирается: томбстон живёт PURGE дней, чтобы удаление
    доехало до других устройств через синхронизацию. Ключ записи — postId.
    """
    pid = str(post_id or '').strip()
    if not pid:
        raise ApiError('postId is required', 400)

    now_ms = int(time.time() * 1000)
    local = load_puzzle_completed()
    found = False
    for puzzle in local:
        if isinstance(puzzle, dict) and str(puzzle.get('postId', puzzle.get('id', ''))) == pid:
            found = True
            puzzle['is_deleted'] = 0 if action == 'restore' else 1
            puzzle['change'] = now_ms
            # Восстановление не меняет lastUpdated: позиция в сортировке
            # «сначала новые» остаётся прежней.
            if action == 'restore':
                puzzle.pop('deleted_at', None)

    if not found:
        raise ApiError('puzzle_not_found', 404)

    _save_local(local)
    _save_remote(optimize_puzzles(local))
    return {'remaining': len(active_only(local)), 'action': action}


def save_puzzles(puzzles):
    if not isinstance(puzzles, list):
        raise ApiError('Invalid puzzles format', 400)
    optimized = optimize_puzzles(puzzles)
    _save_local(optimized)
    _save_remote(optimized)
