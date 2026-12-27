from flask import Blueprint, jsonify, request

from services.guess import classifier


game_bp = Blueprint('game_bp', __name__)


@game_bp.route('/api/game/classify', methods=['POST', 'OPTIONS'])
def api_game_classify():
    if request.method == 'OPTIONS':
        return jsonify({'ok': True})
    try:
        data = request.get_json(silent=True) or {}
        character_tag, copyright_tags = classifier._read_request_entry(data)

        if not character_tag and not copyright_tags:
            return jsonify({'ok': False, 'error': 'characterTag or copyrightTags required'}), 400

        cache_key = classifier._cache_key_for(character_tag, copyright_tags)

        future, _, cached = classifier._submit_classification(cache_key, character_tag, copyright_tags)
        result = cached if cached is not None else future.result()

        out = dict(result)
        out['cached'] = cached is not None
        return jsonify({'ok': True, 'result': out})
    except Exception as e:
        return jsonify({'ok': False, 'error': str(e)}), 500


@game_bp.route('/api/game/prefetch', methods=['POST', 'OPTIONS'])
def api_game_prefetch():
    """Фоновый прогрев кэша. Игра шлёт сюда персонажей, которых собирается
    показать в следующих раундах, и сразу получает ответ — классификация уходит
    в фоновый пул. Пока игрок смотрит текущий раунд, ответы успевают лечь в кэш,
    и к моменту показа франшиза отдаётся мгновенно вместо секунд ожидания.
    Уже закэшированное и уже считающееся в этот момент пропускаем."""
    if request.method == 'OPTIONS':
        return jsonify({'ok': True})
    try:
        data = request.get_json(silent=True) or {}
        items = data.get('items') or []
        if not isinstance(items, list):
            return jsonify({'ok': False, 'error': 'items must be a list'}), 400

        queued = 0
        for item in items[:classifier.MAX_PREFETCH_ITEMS]:
            if not isinstance(item, dict):
                continue
            character_tag, copyright_tags = classifier._read_request_entry(item)
            if not character_tag and not copyright_tags:
                continue
            cache_key = classifier._cache_key_for(character_tag, copyright_tags)

            _, submitted, cached = classifier._submit_classification(cache_key, character_tag, copyright_tags)
            if cached is not None:
                continue
            if submitted:
                queued += 1

        return jsonify({'ok': True, 'queued': queued})
    except Exception as e:
        return jsonify({'ok': False, 'error': str(e)}), 500
