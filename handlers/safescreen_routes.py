"""Маршруты Safe Screen: загрузка, список и удаление файлов.

Работу с папкой и проверки выполняет services/safe_screen.py; ошибки
поднимаются как ApiError и превращаются в JSON обработчиком из server.py.
"""
from flask import Blueprint, request, jsonify, send_from_directory

from handlers.core_utils import SAFE_SCREEN_DIR
from services import safe_screen as safe_screen_service
from services.errors import ApiError

safescreen_bp = Blueprint('safescreen_bp', __name__)


@safescreen_bp.route('/safe_screen/<path:filename>')
def serve_safe_screen_file(filename):
    return send_from_directory(SAFE_SCREEN_DIR, filename)


@safescreen_bp.route('/api/safe-screen/files', methods=['GET', 'OPTIONS'])
def api_safe_screen_files():
    if request.method == 'OPTIONS':
        return jsonify({'ok': True})
    files = safe_screen_service.list_files()
    return jsonify({'ok': True, 'files': files, 'count': len(files)})


@safescreen_bp.route('/api/safe-screen/upload', methods=['POST', 'OPTIONS'])
def api_safe_screen_upload():
    if request.method == 'OPTIONS':
        return jsonify({'ok': True})
    if 'file' not in request.files:
        raise ApiError('Файл не выбран', 400)
    saved = safe_screen_service.save_upload(request.files['file'])
    return jsonify({'ok': True, 'file': saved})


@safescreen_bp.route('/api/safe-screen/delete', methods=['POST', 'DELETE', 'OPTIONS'])
def api_safe_screen_delete():
    if request.method == 'OPTIONS':
        return jsonify({'ok': True})
    data = request.get_json(silent=True) or {}
    filename = data.get('filename') or request.args.get('filename')
    clean_name = safe_screen_service.delete_file(filename)
    return jsonify({'ok': True, 'filename': clean_name})
