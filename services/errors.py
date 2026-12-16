"""Единая ошибка API и её центральная обработка.

Маршрут не собирает ответ ошибки вручную и не глотает исключение: он
поднимает ApiError(message, status), а обработчик из register_error_handlers
отдаёт браузеру стабильный JSON `{'ok': False, 'error': ...}` с нужным кодом.
Непредвиденное исключение в /api/* тоже становится JSON 500 без текста
внутренней ошибки.
"""
import traceback

from flask import jsonify, request
from werkzeug.exceptions import HTTPException


class ApiError(Exception):
    """Ожидаемая ошибка домена: сообщение и HTTP-статус."""

    def __init__(self, message, status=500):
        super().__init__(message)
        self.message = str(message)
        self.status = int(status)


def error_response(message, status=500):
    """Единый формат ошибки API."""
    return jsonify({'ok': False, 'error': message}), status


def register_error_handlers(app):
    """Подключает обработчики ошибок к приложению Flask."""
    @app.errorhandler(ApiError)
    def handle_api_error(exc):
        return error_response(exc.message, exc.status)

    @app.errorhandler(Exception)
    def handle_unexpected(exc):
        # 404/405 и прочие HTTP-ошибки обрабатываются своими обработчиками.
        if isinstance(exc, HTTPException):
            return exc
        traceback.print_exc()
        if request.path.startswith('/api/'):
            return error_response('internal_error', 500)
        return 'Внутренняя ошибка сервера', 500

    return app
