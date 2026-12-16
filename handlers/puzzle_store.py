import os
import json
import time

from handlers.storage_utils import PUZZLE_COMPLETED_FILE, with_file_lock

PUZZLES_PURGE_DAYS = 20

def load_puzzle_completed():
    try:
        if os.path.exists(PUZZLE_COMPLETED_FILE):
            with open(PUZZLE_COMPLETED_FILE, 'r', encoding='utf-8') as f:
                content = f.read().strip()
                if content:
                    data = json.loads(content)
                    if isinstance(data, list):
                        if not data:
                            return []
                        if isinstance(data[0], dict) and 'postId' in data[0]:
                            # Оптимизированный формат. Заодно подчищаем
                            # томбстоны, которым уже пора уйти насовсем.
                            purged, changed = purge_old_deleted_puzzles(data)
                            if changed:
                                print(f'[Puzzles Purge] Removed {len(data) - len(purged)} tombstoned puzzle(s) older than {PUZZLES_PURGE_DAYS} days (local)')
                                save_puzzle_completed_optimized(purged)
                            return purged
                        print('Converting old puzzle format to new optimized format...')
                        return convert_puzzles_to_optimized(data)
        else:
            os.makedirs(os.path.dirname(PUZZLE_COMPLETED_FILE), exist_ok=True)
            with open(PUZZLE_COMPLETED_FILE, 'w', encoding='utf-8') as f:
                json.dump([], f, ensure_ascii=False, indent=2)
    except Exception as e:
        print('Error loading puzzle_completed.json:', e)
    return []

def optimize_puzzles(puzzles):
    optimized = []
    for puzzle in puzzles:
        if isinstance(puzzle, dict):
            post_id = puzzle.get('postId') or puzzle.get('id') or (puzzle.get('post', {}).get('id') if isinstance(puzzle.get('post'), dict) else None)
            if post_id:
                image_url = puzzle.get('imageUrl') or puzzle.get('thumbnail')
                post_obj = puzzle.get('post') or {}
                if not image_url and isinstance(post_obj, dict):
                    image_url = post_obj.get('sample_url') or post_obj.get('file_url') or post_obj.get('preview_url')
                
                width = puzzle.get('width') or (post_obj.get('width') if isinstance(post_obj, dict) else None) or 1000
                height = puzzle.get('height') or (post_obj.get('height') if isinstance(post_obj, dict) else None) or 1000
                
                optimized.append({
                    'postId': str(post_id),
                    'imageUrl': image_url or '',
                    'width': int(width) if str(width).isdigit() else 1000,
                    'height': int(height) if str(height).isdigit() else 1000,
                    'variants': puzzle.get('variants', []),
                    'lastUpdated': puzzle.get('lastUpdated', ''),
                    # Томбстоун удаления: is_deleted=1 помечает пазл как удалённый,
                    # change — когда это случилось (мс). См. пояснение к
                    # FAVORITES_PURGE_DAYS: запись живёт ещё PUZZLES_PURGE_DAYS
                    # дней, чтобы удаление доехало до других устройств, а потом
                    # вычищается физически (purge_old_deleted_puzzles).
                    'is_deleted': puzzle.get('is_deleted', 0),
                    'change': puzzle.get('change', 0)
                })
    return optimized

@with_file_lock
def convert_puzzles_to_optimized(old_puzzles):
    optimized = optimize_puzzles(old_puzzles)
    save_puzzle_completed_optimized(optimized)
    return optimized


def purge_old_deleted_puzzles(puzzles, days=PUZZLES_PURGE_DAYS):
    """Физически выбрасывает томбстон-пазлы (is_deleted=1), чей change старше
    `days` дней. Это финальный шаг жизненного цикла удаления — ровно как
    purge_old_deleted_favorites для избранного.

    Трогает только записи, уже помеченные is_deleted=1; живой пазл тут не
    удалится, сколько бы он ни лежал. Возвращает (оставшееся, было_изменение).
    """
    if not puzzles:
        return puzzles, False
    cutoff = int(time.time() * 1000) - days * 24 * 60 * 60 * 1000
    kept = [
        p for p in puzzles
        if not (isinstance(p, dict) and p.get('is_deleted', 0) == 1 and p.get('change', 0) < cutoff)
    ]
    return kept, len(kept) != len(puzzles)


def _puzzle_key(puzzle):
    """Ключ записи пазла во всех исторических форматах: postId / id / post.id."""
    if not isinstance(puzzle, dict):
        return ''
    post = puzzle.get('post')
    return str(
        puzzle.get('postId')
        or puzzle.get('id')
        or (post.get('id') if isinstance(post, dict) else '')
        or ''
    )


def _puzzle_touch_ms(puzzle):
    """Когда запись последний раз менялась — в миллисекундах.

    У живой записи это lastUpdated (ISO-строка, ставится при сборке), у
    томбстона — change (мс, ставится при удалении/восстановлении). Берём
    максимум: удаление, случившееся ПОСЛЕ последней сборки, должно побеждать
    старую живую копию, иначе удалённый пазл «воскресал» из другой копии.
    """
    try:
        change = int(puzzle.get('change') or 0)
    except (TypeError, ValueError):
        change = 0

    updated = 0
    raw = puzzle.get('lastUpdated')
    if raw:
        try:
            from datetime import datetime
            updated = int(datetime.fromisoformat(
                str(raw).replace('Z', '+00:00')).timestamp() * 1000)
        except Exception:
            updated = 0

    return max(change, updated)


def merge_puzzle_lists(turso_puzzles, local_puzzles):
    """Сливает списки пазлов по ключу записи, оставляя более свежую версию.

    Раньше это сравнение было скопировано в startup_sync и в GET
    /api/puzzle-completed и смотрело только на lastUpdated. Томбстон
    (is_deleted=1) lastUpdated не меняет — по этой логике он проигрывал живой
    копии, и удаление не доезжало до других устройств.
    """
    merged = {}
    for puzzle in (turso_puzzles or []):
        key = _puzzle_key(puzzle)
        if key:
            merged[key] = puzzle

    for puzzle in (local_puzzles or []):
        key = _puzzle_key(puzzle)
        if not key:
            continue
        current = merged.get(key)
        if current is None or _puzzle_touch_ms(puzzle) > _puzzle_touch_ms(current):
            merged[key] = puzzle

    return list(merged.values())


@with_file_lock
def save_puzzle_completed_optimized(puzzles):
    try:
        optimized = optimize_puzzles(puzzles)
        os.makedirs(os.path.dirname(PUZZLE_COMPLETED_FILE), exist_ok=True)
        with open(PUZZLE_COMPLETED_FILE, 'w', encoding='utf-8') as f:
            json.dump(optimized, f, ensure_ascii=False, indent=2)
        return True
    except Exception as e:
        print('Error saving puzzle_completed.json:', e)
        return False
