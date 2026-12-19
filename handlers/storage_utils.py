import os
import json
import threading
import functools

from handlers.crypto_utils import aes_encrypt, aes_decrypt, get_secure_random_bytes

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

API_KEY_FILE = os.path.join(BASE_DIR, 'R34', '.secrets', 'api_credentials.json')
API_KEY_ENCRYPTION_FILE = os.path.join(BASE_DIR, 'R34', '.secrets', '.api_key.key')
MY_FAVORITES_FILE = os.path.join(BASE_DIR, 'R34', '.secrets', 'my_favorites.json')
EXCLUDED_TAGS_FILE = os.path.join(BASE_DIR, 'R34', '.secrets', 'excluded_tags.json')
SETTINGS_FILE = os.path.join(BASE_DIR, 'R34', '.secrets', 'settings.json')
PUZZLE_COMPLETED_FILE = os.path.join(BASE_DIR, 'R34', '.secrets', 'puzzle_completed.json')
TURSO_CONFIG_FILE = os.path.join(BASE_DIR, 'R34', '.secrets', 'turso_config.json')
SESSION_TOKEN_FILE = os.path.join(BASE_DIR, 'R34', '.secrets', 'session_token')

SAFE_SCREEN_DIR = os.path.join(BASE_DIR, 'safe_screen')
GAME_DATA_DIR = os.path.join(BASE_DIR, 'game_data')
CHARACTER_FRANCHISE_CACHE_FILE = os.path.join(GAME_DATA_DIR, 'character_franchise_cache.json')

os.makedirs(SAFE_SCREEN_DIR, exist_ok=True)
os.makedirs(GAME_DATA_DIR, exist_ok=True)

FILE_LOCK = threading.RLock()


def with_file_lock(func):
    @functools.wraps(func)
    def wrapper(*args, **kwargs):
        with FILE_LOCK:
            return func(*args, **kwargs)
    return wrapper


def _atomic_write_text(path, content):
    """Запись через временный файл: обрыв питания/процесса не оставит обрезок."""
    temp_file = path + '.tmp'
    try:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(temp_file, 'w', encoding='utf-8') as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temp_file, path)
    except Exception:
        try:
            if os.path.exists(temp_file):
                os.remove(temp_file)
        except Exception:
            pass
        raise


def _atomic_write_bytes(path, content):
    temp_file = path + '.tmp'
    try:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(temp_file, 'wb') as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temp_file, path)
    except Exception:
        try:
            if os.path.exists(temp_file):
                os.remove(temp_file)
        except Exception:
            pass
        raise


def get_encryption_key():
    if not os.path.exists(API_KEY_ENCRYPTION_FILE):
        key = get_secure_random_bytes(32)
        _atomic_write_bytes(API_KEY_ENCRYPTION_FILE, key)
        try:
            os.chmod(API_KEY_ENCRYPTION_FILE, 0o600)
        except Exception:
            pass
    with open(API_KEY_ENCRYPTION_FILE, 'rb') as handle:
        return handle.read()


@with_file_lock
def load_session_token():
    """Случайный ключ сессии из личной папки; пустая строка, если файла нет."""
    try:
        with open(SESSION_TOKEN_FILE, 'r', encoding='utf-8') as handle:
            return handle.read().strip()
    except Exception:
        return ''


@with_file_lock
def save_session_token(token):
    """Сохраняет ключ сессии с правами только для владельца."""
    try:
        _atomic_write_text(SESSION_TOKEN_FILE, token)
        try:
            os.chmod(SESSION_TOKEN_FILE, 0o600)
        except Exception:
            pass
        return True
    except Exception:
        return False


@with_file_lock
def load_excluded_tags():
    try:
        if os.path.exists(EXCLUDED_TAGS_FILE):
            with open(EXCLUDED_TAGS_FILE, 'r', encoding='utf-8') as handle:
                content = handle.read().strip()
                if content:
                    data = json.loads(content)
                    if isinstance(data, list):
                        return data
    except Exception as error:
        print('Error loading excluded_tags.json:', error)
    return []


@with_file_lock
def save_excluded_tags(tags):
    try:
        _atomic_write_text(
            EXCLUDED_TAGS_FILE, json.dumps(tags, ensure_ascii=False, indent=2))
        return True
    except Exception as error:
        print('Error saving excluded_tags.json:', error)
        return False


@with_file_lock
def load_turso_config():
    try:
        if os.path.exists(TURSO_CONFIG_FILE):
            with open(TURSO_CONFIG_FILE, 'r', encoding='utf-8') as handle:
                content = handle.read().strip()
                if content:
                    data = json.loads(content)
                    if data.get('encrypted_turso_token'):
                        try:
                            key = get_encryption_key()
                            data['turso_token'] = aes_decrypt(key, data['encrypted_turso_token'])
                        except Exception as error:
                            print('Error decrypting turso token:', error)
                            return {'turso_url': '', 'turso_token': ''}
                    return data
    except Exception as error:
        print('Error loading turso_config.json:', error)
    return {'turso_url': '', 'turso_token': ''}


@with_file_lock
def save_turso_config(config):
    try:
        os.makedirs(os.path.dirname(TURSO_CONFIG_FILE), exist_ok=True)
        if config.get('turso_token'):
            key = get_encryption_key()
            config_to_save = {
                'turso_url': config.get('turso_url', ''),
                'encrypted_turso_token': aes_encrypt(key, config['turso_token'])
            }
        else:
            config_to_save = {
                'turso_url': config.get('turso_url', ''),
                'encrypted_turso_token': ''
            }

        _atomic_write_text(
            TURSO_CONFIG_FILE, json.dumps(config_to_save, ensure_ascii=False, indent=2))
        return True
    except Exception as error:
        print('Error saving turso_config.json:', error)
        return False


def is_valid_settings_key(key):
    if not isinstance(key, str) or not key.startswith('r34_'):
        return False
    excluded_prefixes = (
        'r34_duration_',
        'r34_tagtype_',
        'r34_puzzle_',
        'r34_solved_',
        'r34_tagcnt_',
        # Мёртвые ключи прошлых версий и служебный флаг синхронизации:
        # r34_style_before раздувал settings.json на 1,4 МБ.
        'r34_r34_',
        'r34_style_before',
        'r34_settings_dirty'
    )
    excluded_keys = {'r34_active_tags', 'r34_excluded_tags_set'}
    return key not in excluded_keys and not any(
        key.startswith(prefix) for prefix in excluded_prefixes
    )


def sanitize_settings(settings):
    if not isinstance(settings, dict):
        return {}
    return {
        key: value
        for key, value in settings.items()
        if is_valid_settings_key(key)
    }


@with_file_lock
def load_settings():
    try:
        if os.path.exists(SETTINGS_FILE):
            with open(SETTINGS_FILE, 'r', encoding='utf-8') as handle:
                content = handle.read().strip()
                if content:
                    data = json.loads(content)
                    if isinstance(data, dict):
                        sanitized = sanitize_settings(data)
                        if sanitized != data:
                            save_settings(sanitized)
                        return sanitized
    except Exception as error:
        print('Error loading settings.json:', error)
    return {}


@with_file_lock
def save_settings(settings):
    try:
        # Атомарная запись: сначала во временный файл, потом замена.
        # Иначе чтение во время записи видит обрезанный JSON и теряет
        # все настройки.
        _atomic_write_text(
            SETTINGS_FILE,
            json.dumps(sanitize_settings(settings), ensure_ascii=False, indent=2))
        return True
    except Exception as error:
        print('Error saving settings.json:', error)
        return False


@with_file_lock
def load_character_franchise_cache():
    try:
        if os.path.exists(CHARACTER_FRANCHISE_CACHE_FILE):
            with open(CHARACTER_FRANCHISE_CACHE_FILE, 'r', encoding='utf-8') as handle:
                content = handle.read().strip()
                if content:
                    data = json.loads(content)
                    if isinstance(data, dict):
                        return data
    except Exception as error:
        print('Error loading character_franchise_cache.json:', error)
    return {}


@with_file_lock
def save_character_franchise_cache(cache):
    try:
        _atomic_write_text(
            CHARACTER_FRANCHISE_CACHE_FILE,
            json.dumps(cache, ensure_ascii=False, indent=2, sort_keys=True))
    except Exception as error:
        print('Error saving character_franchise_cache.json:', error)
