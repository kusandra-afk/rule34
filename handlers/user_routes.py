"""Маршруты данных пользователя: избранное, теги, настройки, синхронизация БД, пазлы.

Здесь только разбор HTTP-запроса и ответ JSON. Правила и работу с хранилищем
выполняют services/favorites.py и services/puzzles.py; ошибки домена
поднимаются как ApiError и превращаются в JSON обработчиком из server.py.
"""
from flask import Blueprint, request, jsonify

from core.storage import (
    load_excluded_tags,
    load_settings,
    load_sync_config,
    sanitize_settings,
    save_excluded_tags,
    save_settings,
    save_sync_config,
)
from services.credentials import get_saved_api_key
from services.favorites_store import enrich_favorites_with_post_data
from services.rule34_api import session as http_session
from services.sync import remote as sync_handler
from services import favorites as favorites_service
from services import puzzles as puzzles_service
from services.errors import ApiError

user_bp = Blueprint('user_bp', __name__)


@user_bp.route('/api/my-favorites', methods=['GET', 'POST', 'OPTIONS'])
def api_my_favorites_handler():
    if request.method == 'OPTIONS':
        return jsonify({'ok': True})
    if request.method == 'GET':
        return jsonify({'ok': True, 'favorites': favorites_service.load_favorites()})

    data = request.json or {}
    count = favorites_service.set_favorite(data.get('postId'), data.get('action'))
    return jsonify({'ok': True, 'favoritesCount': count})


@user_bp.route('/api/excluded-tags', methods=['GET', 'POST', 'OPTIONS'])
def api_excluded_tags_handler():
    if request.method == 'OPTIONS':
        return jsonify({'ok': True})
    if request.method == 'GET':
        return jsonify({'ok': True, 'tags': load_excluded_tags()})

    data = request.json or {}
    tags = data.get('tags')
    if not isinstance(tags, list):
        return jsonify({'ok': False, 'error': 'Invalid tags format'}), 400
    if not save_excluded_tags(tags):
        return jsonify({'ok': False, 'error': 'excluded_tags_not_saved'}), 500
    return jsonify({'ok': True, 'tags': tags})


@user_bp.route('/api/sync-config', methods=['GET', 'POST', 'OPTIONS'])
def api_sync_config_handler():
    if request.method == 'OPTIONS':
        return jsonify({'ok': True})
    if request.method == 'GET':
        return jsonify({'ok': True, 'config': load_sync_config()})

    data = request.json or {}
    existing = load_sync_config() or {}
    if isinstance(data.get('enabled'), bool):
        enabled = data.get('enabled')
    elif isinstance(existing.get('enabled'), bool):
        enabled = existing.get('enabled')
    else:
        enabled = None
    config = {
        'provider': sync_handler.normalize_provider(data.get('provider')),
        'url': str(data.get('url') or data.get('turso_url') or '').strip(),
        'token': str(data.get('token') or data.get('turso_token') or '').strip(),
        'enabled': enabled,
    }
    if not save_sync_config(config):
        return jsonify({'ok': False, 'error': 'sync_config_not_saved'}), 500
    return jsonify({'ok': True, 'config': config})


@user_bp.route('/api/sync-test', methods=['POST', 'OPTIONS'])
def api_sync_test_handler():
    if request.method == 'OPTIONS':
        return jsonify({'ok': True})
    data = request.json or {}
    url = str(data.get('url') or data.get('turso_url') or '').strip()
    token = str(data.get('token') or data.get('turso_token') or '').strip()
    provider = sync_handler.normalize_provider(data.get('provider'))
    result = sync_handler.test_sync_connection(url, token, provider=provider, session=http_session)
    status = 200 if result.get('ok') else 400
    return jsonify(result), status


@user_bp.route('/api/settings', methods=['GET', 'POST', 'OPTIONS'])
def api_settings_handler():
    if request.method == 'OPTIONS':
        return jsonify({'ok': True})
    if request.method == 'GET':
        return jsonify({'ok': True, 'settings': load_settings()})

    data = request.json or {}
    settings = data.get('settings')
    if not isinstance(settings, dict):
        return jsonify({'ok': False, 'error': 'Invalid settings format'}), 400
    sanitized = sanitize_settings(settings)
    if not save_settings(sanitized):
        return jsonify({'ok': False, 'error': 'settings_not_saved'}), 500
    return jsonify({'ok': True, 'settings': sanitized})


@user_bp.route('/api/favorite', methods=['POST', 'OPTIONS'])
def api_favorite():
    if request.method == 'OPTIONS':
        return jsonify({'ok': True})
    data = request.json or {}
    post_id = data.get('postId')
    action = data.get('action')
    if not post_id or not action:
        return jsonify({'ok': False, 'error': 'Missing postId or action'}), 400
    return jsonify(favorites_service.toggle_remote_favorite(post_id, action))


@user_bp.route('/api/favorites', methods=['GET', 'OPTIONS'])
def api_get_favorites():
    if request.method == 'OPTIONS':
        return jsonify({'ok': True})
    user_id, api_key = get_saved_api_key()
    if not user_id or not api_key:
        return jsonify({'ok': False, 'error': 'Unauthorized'}), 401

    remote = favorites_service.remote_favorites(user_id, api_key)
    if remote is not None:
        return jsonify(remote)
    return jsonify(favorites_service.active_only(favorites_service.load_local()))


@user_bp.route('/api/enrich-favorites', methods=['POST', 'OPTIONS'])
def api_enrich_favorites():
    if request.method == 'OPTIONS':
        return jsonify({'ok': True})
    data = request.json or {}
    ids = data.get('ids', [])
    if not isinstance(ids, list):
        return jsonify({'ok': False, 'error': 'Invalid IDs list'}), 400
    enriched = enrich_favorites_with_post_data([{'id': fid} for fid in ids])
    return jsonify({'ok': True, 'posts': enriched})


@user_bp.route('/api/puzzle-completed', methods=['GET', 'POST', 'OPTIONS'])
def api_puzzle_completed():
    if request.method == 'OPTIONS':
        return jsonify({'ok': True})
    if request.method == 'GET':
        include_deleted = request.args.get('includeDeleted', '').lower() in ('1', 'true', 'yes')
        return jsonify({'ok': True, 'puzzles': puzzles_service.get_puzzles(include_deleted)})

    data = request.json or {}
    # Удаление: { action: 'delete', postId } — корзина.
    # Восстановление: { action: 'restore', postId } — вернуть из корзины.
    if data.get('action') in ('delete', 'restore'):
        pid = data.get('postId') or data.get('id')
        result = puzzles_service.set_puzzle_flag(data.get('action'), pid)
        return jsonify({'ok': True, **result})

    puzzles_service.save_puzzles(data.get('puzzles'))
    return jsonify({'ok': True})
