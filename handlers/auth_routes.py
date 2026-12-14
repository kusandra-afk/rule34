import os
import secrets
from flask import Blueprint, request, send_file, redirect, jsonify
from handlers.core_utils import (
    BASE_DIR, get_saved_api_key, api_key_status, check_api_key_valid,
    clear_creds, save_api_creds
)

# Cookie-метка «этот браузер уже прошёл вход». Всё, что связано с ней, живёт
# здесь, потому что именно auth_routes выдаёт главную страницу и обрабатывает
# вход/выход.
#
# Смысл: запрос к /api/* без этой метки получает 401. Чужое устройство в той же
# локальной сети больше не может прочитать настройки, избранное и конфиг Turso.
#
# Значение случайное и хранится в R34/.secrets/session_token. Раньше там было
# слово «ok», и любая программа на том же телефоне могла подставить эту cookie
# и прочитать настройки с 127.0.0.1. Файл лежит в личной папке приложения,
# другие программы его не видят.
#
# Ограничение: это НЕ проверка личности, а только метка входа. Кто узнал
# значение, тот сможет повторить запрос с ним.
SESSION_COOKIE = 'r34_session'
SESSION_TOKEN_FILE = os.path.join(BASE_DIR, 'R34', '.secrets', 'session_token')
_session_token = None


def session_value():
    """Случайный ключ сессии. Создаётся один раз и живёт между запусками."""
    global _session_token
    if _session_token:
        return _session_token

    token = ''
    try:
        with open(SESSION_TOKEN_FILE, 'r', encoding='utf-8') as handle:
            token = handle.read().strip()
    except Exception:
        token = ''

    if len(token) < 32:
        token = secrets.token_urlsafe(32)
        try:
            os.makedirs(os.path.dirname(SESSION_TOKEN_FILE), exist_ok=True)
            with open(SESSION_TOKEN_FILE, 'w', encoding='utf-8') as handle:
                handle.write(token)
            try:
                os.chmod(SESSION_TOKEN_FILE, 0o600)
            except Exception:
                pass
        except Exception:
            pass

    _session_token = token
    return token


def session_ok():
    return request.cookies.get(SESSION_COOKIE) == session_value()


def _is_https_request():
    if request.is_secure:
        return True
    xfp = (request.headers.get('X-Forwarded-Proto') or '').split(',')[0].strip().lower()
    if xfp == 'https':
        return True
    origin = (request.headers.get('Origin') or '').lower()
    if origin.startswith('https://'):
        return True
    referer = (request.headers.get('Referer') or '').lower()
    if referer.startswith('https://'):
        return True
    host = (request.host or '').split(':')[0].lower()
    if host.endswith('.run.app'):
        return True
    return False


def _append_partitioned_cookie(response):
    cookies = response.headers.getlist('Set-Cookie')
    if not cookies:
        return
    updated = []
    for c in cookies:
        if c.startswith(f'{SESSION_COOKIE}=') and 'Partitioned' not in c:
            c = f'{c}; Partitioned'
        updated.append(c)
    response.headers.setlist('Set-Cookie', updated)


def mark_session(response):
    if _is_https_request():
        response.set_cookie(
            SESSION_COOKIE, session_value(),
            httponly=True, samesite='None', secure=True, path='/'
        )
        _append_partitioned_cookie(response)
    else:
        response.set_cookie(
            SESSION_COOKIE, session_value(),
            httponly=True, samesite='Lax', path='/'
        )
    return response


def unmark_session(response):
    if _is_https_request():
        response.delete_cookie(
            SESSION_COOKIE, path='/', samesite='None', secure=True
        )
        _append_partitioned_cookie(response)
    else:
        response.delete_cookie(SESSION_COOKIE, path='/')
    return response


auth_bp = Blueprint('auth_bp', __name__)

@auth_bp.route('/')
def index():
    user_id, api_key = get_saved_api_key()
    if user_id and api_key:
        state = api_key_status(user_id, api_key)
        if state == 'invalid':
            # Сервер rule34 прямо сказал, что ключи не годятся: тогда вход
            # заново — единственный выход.
            print(f"Сохраненные ключи для пользователя {user_id} недействительны. Автоматический сброс...")
            clear_creds()
            return unmark_session(send_file(os.path.join(BASE_DIR, 'R34', 'login.html')))
        # 'valid' и 'unknown': пускаем в галерею. При 'unknown' (нет сети,
        # таймаут) ключи НЕ стираем — иначе вход слетал бы при каждом
        # запуске без интернета. Cookie обновляем заодно: если браузер её
        # потерял, а ключи на диске целы, вход восстанавливается сам.
        return mark_session(send_file(os.path.join(BASE_DIR, 'R34', 'index.html')))
    return unmark_session(send_file(os.path.join(BASE_DIR, 'R34', 'login.html')))

@auth_bp.route('/login')
@auth_bp.route('/login.html')
def login_page():
    return send_file(os.path.join(BASE_DIR, 'R34', 'login.html'))

@auth_bp.route('/api_key_login_ajax', methods=['POST', 'OPTIONS'])
def api_key_login():
    if request.method == 'OPTIONS':
        return jsonify({'ok': True})
    data = request.json or {}
    user_id = str(data.get('user_id', '')).strip()
    api_key = str(data.get('api_key', '')).strip()
    
    if not user_id or not api_key:
        return jsonify({'ok': False, 'error': 'Введите оба поля!'}), 400
        
    if not user_id.isdigit():
        clear_creds()
        return jsonify({'ok': False, 'error': 'User ID должен состоять только из цифр!'}), 400

    if check_api_key_valid(user_id, api_key):
        if not save_api_creds(user_id, api_key):
            clear_creds()
            return jsonify({'ok': False, 'error': 'Не удалось сохранить ключи на диск. Проверьте права записи в папку R34/.secrets.'}), 500
        return mark_session(jsonify({'ok': True}))
    else:
        clear_creds()
        return jsonify({'ok': False, 'error': 'Ошибка! Неверный user_id или api_key. Проверьте данные и повторите попытку.'}), 401

@auth_bp.route('/logout')
def logout():
    clear_creds()
    return unmark_session(redirect('/'))
