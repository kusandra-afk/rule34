import os
import json
import time
from core.crypto import aes_encrypt, aes_decrypt
from core.cache import CACHE_LOCK, VALIDATION_CACHE_TTL, validated_keys_cache, set_validated_key, invalidate_caches
from core.storage import API_KEY_FILE, with_file_lock, get_encryption_key


def get_saved_api_key():
    if os.path.exists(API_KEY_FILE):
        try:
            with open(API_KEY_FILE, 'r', encoding='utf-8') as f:
                content = f.read().strip()
            if not content:
                return None, None

            try:
                creds_data = json.loads(content)
                if isinstance(creds_data, dict) and 'user_id' in creds_data and 'encrypted_api_key' in creds_data:
                    user_id = creds_data['user_id']
                    encrypted_api_key = creds_data['encrypted_api_key']
                    key = get_encryption_key()
                    api_key = aes_decrypt(key, encrypted_api_key)
                    return user_id, api_key
            except json.JSONDecodeError:
                try:
                    key = get_encryption_key()
                    payload = aes_decrypt(key, content)
                    parts = payload.split(':', 1)
                    if len(parts) >= 2:
                        return parts[0], parts[1]
                except Exception:
                    parts = content.split(':')
                    if len(parts) >= 2:
                        return parts[0], ':'.join(parts[1:])
        except Exception as e:
            print('Error reading API key file:', e)
    return None, None

def save_api_creds(user_id, api_key):
    """Сохраняет креды, зашифровав api_key.

    Пишем через временный файл и os.replace: если процесс упадёт или питание
    пропадёт посреди записи, на диске останется либо старый полный файл, либо
    новый полный — но не обрезанный JSON, из которого креды уже не прочитать.

    Раньше здесь после ошибки записи шёл ВТОРОЙ такой же блок записи (просто
    продублированный), а за ним второй `except` — синтаксически недостижимый.
    Повторять ровно ту же операцию, которая только что упала, смысла нет:
    если диск недоступен или нет прав, второй заход упадёт так же. Поэтому
    ошибка теперь просто логируется и возвращается False — вызывающий код
    (auth_routes) по False поймёт, что креды не сохранены.
    """
    tmp_path = API_KEY_FILE + '.tmp'
    try:
        os.makedirs(os.path.dirname(API_KEY_FILE), exist_ok=True)
        key = get_encryption_key()
        creds_data = {
            'user_id': user_id,
            'encrypted_api_key': aes_encrypt(key, api_key)
        }
        with open(tmp_path, 'w', encoding='utf-8') as f:
            json.dump(creds_data, f, ensure_ascii=False, indent=2)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp_path, API_KEY_FILE)
        try:
            os.chmod(API_KEY_FILE, 0o600)
        except Exception:
            # На Windows chmod меняет только read-only-флаг, реальных прав
            # файл этим не получает. Не критично: креды и так зашифрованы.
            pass
        return True
    except Exception as e:
        print('Error saving API creds:', e)
        try:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)
        except Exception:
            pass
        return False

def clear_creds():
    with CACHE_LOCK:
        validated_keys_cache.clear()
    invalidate_caches()
    if os.path.exists(API_KEY_FILE):
        try:
            os.remove(API_KEY_FILE)
        except Exception as e:
            print('Error clearing creds:', e)

def api_key_status(user_id, api_key):
    """Проверяет ключи и отвечает одним из трёх слов.

    'valid' — ключи рабочие; 'invalid' — сервер rule34 их отверг; 'unknown' —
    проверить не удалось (нет сети, таймаут, ответ не разобрать).

    Третье состояние нужно, чтобы отличать «ключ неверный» от «сети нет».
    Без него любой сбой связи выглядел как неверный ключ, и сохранённые
    ключи стирались: вход слетал при каждом запуске без интернета.
    """
    if not user_id or not api_key:
        return 'invalid'

    if not user_id.isdigit():
        return 'invalid'

    cache_key = f"{user_id}:{api_key}"
    now = time.time()
    with CACHE_LOCK:
        if cache_key in validated_keys_cache:
            is_valid, ts = validated_keys_cache[cache_key]
            if now - ts < VALIDATION_CACHE_TTL:
                return 'valid' if is_valid else 'invalid'

    url = 'https://api.rule34.xxx/index.php'
    from services.rule34_api import REAL_USER_AGENT, session

    params = {
        'page': 'dapi',
        's': 'post',
        'q': 'index',
        'user_id': user_id,
        'api_key': api_key,
        'limit': '1',
        'json': '1'
    }
    headers = {'User-Agent': REAL_USER_AGENT}
    try:
        resp = session.get(url, params=params, headers=headers, timeout=10)

        if resp.status_code in (401, 403):
            set_validated_key(cache_key, False)
            return 'invalid'

        text = resp.text or ""
        if "Missing authentication" in text or "Unauthorized" in text:
            set_validated_key(cache_key, False)
            return 'invalid'

        if resp.status_code == 200:
            stripped = text.strip()
            if stripped.startswith('[') or stripped.startswith('<'):
                set_validated_key(cache_key, True)
                return 'valid'

        print(f"Validation failed for {user_id} with status {resp.status_code}")
        set_validated_key(cache_key, False)
        return 'invalid'
    except Exception as e:
        # Сеть недоступна или ответ не пришёл: это не повод стирать ключи.
        print('API key check error:', e)
        return 'unknown'

def check_api_key_valid(user_id, api_key):
    """Короткий ответ на вопрос «ключи рабочие?» для остального кода."""
    return api_key_status(user_id, api_key) == 'valid'
