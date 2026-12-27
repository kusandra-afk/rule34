"""Provider-agnostic external database sync transport.

Supported providers:
  - 'libsql'      : any libSQL / sqld HTTP endpoint (legacy /statements or Hrana /v2/pipeline),
                    self-hosted or cloud; auth token is optional.
  - 'custom_rest' : user-supplied JSON REST API (GET returns {favorites, puzzles},
                    POST accepts {type: 'favorites'|'puzzles', ...}); auth token is optional.
"""

from core.storage import load_sync_config, load_settings
from services.puzzle_store import PUZZLES_PURGE_DAYS
from services.favorites_store import FAVORITES_PURGE_DAYS
from services.rule34_api import session

import ipaddress
import json
import time
from urllib.parse import urlparse

from core import console as ui

SUPPORTED_PROVIDERS = ('libsql', 'custom_rest')
_BLOCKED_METADATA_HOSTS = {
    'metadata.google.internal',
    'metadata.goog',
    '0.0.0.0',
}


def normalize_provider(value):
    provider = str(value or '').strip().lower()
    return provider if provider in SUPPORTED_PROVIDERS else 'libsql'


def normalize_sync_url(raw_url):
    """Validate and normalize a user-configured DB sync URL.

    Allows self-hosted LAN/localhost machines and public HTTPS/HTTP/libsql
    endpoints, while rejecting unsafe schemes and cloud metadata addresses.
    Returns (normalized_url, error_code).
    """
    url = str(raw_url or '').strip()
    if not url:
        return '', 'empty_url'

    if url.startswith('libsql://'):
        url = 'https://' + url[len('libsql://'):]
    elif '://' not in url:
        url = 'https://' + url

    try:
        parsed = urlparse(url)
    except Exception:
        return '', 'invalid_url'

    if parsed.scheme not in ('http', 'https'):
        return '', 'invalid_scheme'

    host = (parsed.hostname or '').strip().lower()
    if not host:
        return '', 'invalid_host'

    if host in _BLOCKED_METADATA_HOSTS:
        return '', 'blocked_host'

    try:
        addr = ipaddress.ip_address(host)
        if addr.is_link_local or addr.is_unspecified:
            return '', 'blocked_host'
    except ValueError:
        pass

    return url, ''


def _build_auth_headers(token):
    headers = {'Content-Type': 'application/json'}
    clean_token = str(token or '').strip()
    if clean_token:
        headers['Authorization'] = f'Bearer {clean_token}'
    return headers


def _is_hrana_pipeline_url(url):
    try:
        path = (urlparse(url).path or '').rstrip('/').lower()
        return path.endswith('/v2/pipeline')
    except Exception:
        return False


def _to_hrana_arg(value):
    if value is None:
        return {'type': 'null'}
    if isinstance(value, bool):
        return {'type': 'integer', 'value': '1' if value else '0'}
    if isinstance(value, int):
        return {'type': 'integer', 'value': str(value)}
    if isinstance(value, float):
        return {'type': 'float', 'value': value}
    return {'type': 'text', 'value': str(value)}


def _from_hrana_cell(cell):
    if not isinstance(cell, dict):
        return cell
    cell_type = cell.get('type')
    if cell_type == 'null':
        return None
    if cell_type == 'integer':
        try:
            return int(cell.get('value', 0))
        except Exception:
            return 0
    if cell_type == 'float':
        try:
            return float(cell.get('value', 0.0))
        except Exception:
            return 0.0
    if cell_type == 'text':
        return cell.get('value', '')
    return cell.get('value')


def _normalize_hrana_response(payload):
    """Convert Hrana /v2/pipeline JSON response to [{ results: { rows } }] shape."""
    if not isinstance(payload, dict) or 'results' not in payload:
        return payload
    results = payload.get('results')
    if not isinstance(results, list):
        return payload
    normalized = []
    for item in results:
        if not isinstance(item, dict):
            continue
        if item.get('type') == 'error':
            err = item.get('error') or {}
            msg = err.get('message') if isinstance(err, dict) else str(err)
            normalized.append({'error': msg or 'hrana_error'})
            continue
        resp = item.get('response') or {}
        if resp.get('type') != 'execute':
            continue
        result_obj = resp.get('result') or {}
        raw_rows = result_obj.get('rows') or []
        rows = [[_from_hrana_cell(cell) for cell in row] for row in raw_rows if isinstance(row, list)]
        normalized.append({'results': {'rows': rows}})
    return normalized


def _post_sql_statements(url, token, statements, session, timeout=10):
    """Send SQL statements to libSQL HTTP API or Hrana /v2/pipeline."""
    norm_url, err = normalize_sync_url(url)
    if err:
        return None, err

    headers = _build_auth_headers(token)
    if _is_hrana_pipeline_url(norm_url):
        requests_list = []
        for stmt in statements:
            requests_list.append({
                'type': 'execute',
                'stmt': {
                    'sql': stmt.get('q', ''),
                    'args': [_to_hrana_arg(p) for p in (stmt.get('params') or [])],
                },
            })
        requests_list.append({'type': 'close'})
        response = session.post(norm_url, headers=headers, json={'requests': requests_list}, timeout=timeout)
        if response.status_code != 200:
            return None, f'http_{response.status_code}'
        try:
            data = response.json()
        except ValueError:
            return None, 'invalid_json'
        return _normalize_hrana_response(data), ''

    response = session.post(norm_url, headers=headers, json={'statements': statements}, timeout=timeout)
    if response.status_code != 200:
        return None, f'http_{response.status_code}'
    try:
        return response.json(), ''
    except ValueError:
        return None, 'invalid_json'


def _get_sync_settings_with_config(load_settings_func=None, load_sync_config_func=None):
    """Load DB sync settings: returns (url, token, enabled, provider)."""
    try:
        url = ''
        token = ''
        enabled = False
        provider = 'libsql'
        config_provider = ''

        config_enabled = None
        if load_sync_config_func:
            config = load_sync_config_func() or {}
            url = str(config.get('url') or config.get('turso_url') or '').strip()
            token = str(config.get('token') or config.get('turso_token') or '').strip()
            config_provider = str(config.get('provider') or '').strip()
            if config_provider:
                provider = normalize_provider(config_provider)
            if isinstance(config.get('enabled'), bool):
                config_enabled = config.get('enabled')
                enabled = config_enabled

        if load_settings_func:
            settings = load_settings_func() or {}
            if config_enabled is None:
                enabled_setting = (
                    settings.get('r34_db_sync_enabled')
                    if 'r34_db_sync_enabled' in settings
                    else (settings.get('r34_turso_sync_enabled', False) or settings.get('turso_sync_enabled', False))
                )
                if isinstance(enabled_setting, str):
                    enabled = enabled_setting.lower() == 'true'
                else:
                    enabled = bool(enabled_setting)
            if not url:
                url = str(
                    settings.get('r34_db_url')
                    or settings.get('r34_turso_url')
                    or settings.get('turso_url')
                    or ''
                ).strip()
            if not token:
                token = str(
                    settings.get('r34_db_token')
                    or settings.get('r34_turso_token')
                    or settings.get('turso_token')
                    or ''
                ).strip()
            if not config_provider:
                settings_provider = settings.get('r34_db_provider', '')
                if settings_provider:
                    provider = normalize_provider(settings_provider)

        return url, token, enabled, provider
    except Exception as e:
        ui.error(f'DB Sync: не удалось прочитать настройки: {e}')
        return '', '', False, 'libsql'


def test_sync_connection(url, token='', provider='libsql', session=None):
    """Test connectivity to a libSQL/sqld or custom REST sync server."""
    norm_url, err = normalize_sync_url(url)
    if err:
        if err == 'empty_url':
            return {'ok': False, 'error': 'Укажите URL сервера синхронизации'}
        if err == 'blocked_host':
            return {'ok': False, 'error': 'Этот адрес запрещён для запросов с сервера'}
        return {'ok': False, 'error': 'Неверный формат URL (нужен http://, https:// или libsql://)'}

    if session is None:
        import requests
        session = requests.Session()

    norm_provider = normalize_provider(provider)
    headers = _build_auth_headers(token)

    try:
        if norm_provider == 'custom_rest':
            response = session.get(norm_url, headers=headers, timeout=10)
            if 200 <= response.status_code < 300:
                try:
                    data = response.json()
                    if isinstance(data, dict):
                        favs = len(data['favorites']) if isinstance(data.get('favorites'), list) else None
                        puzs = len(data['puzzles']) if isinstance(data.get('puzzles'), list) else None
                        if favs is not None or puzs is not None:
                            return {
                                'ok': True,
                                'message': f'В БД: {favs if favs is not None else 0} избранных, {puzs if puzs is not None else 0} пазлов',
                                'counts': {'favorites': favs, 'puzzles': puzs},
                            }
                except Exception:
                    return {'ok': False, 'error': 'Сервер ответил не в формате JSON'}
                return {'ok': True, 'message': 'Успешный ответ от REST-сервера!'}
            if response.status_code in (401, 403):
                return {'ok': False, 'error': 'Ошибка авторизации (401/403): проверьте токен'}
            return {'ok': False, 'error': f'Код ответа {response.status_code}'}

        payload, sql_err = _post_sql_statements(
            norm_url, token, [{'q': 'SELECT 1;', 'params': []}], session=session, timeout=10
        )
        if sql_err in ('http_401', 'http_403'):
            return {'ok': False, 'error': 'Ошибка авторизации (401/403): проверьте токен'}
        if sql_err == 'invalid_json':
            return {
                'ok': False,
                'error': 'Сервер вернул не JSON (похоже на обычную веб-страницу, а не на libSQL API)',
            }
        if sql_err:
            return {'ok': False, 'error': f'Ошибка ответа сервера ({sql_err})'}
        stmt_errors = _statement_errors(payload)
        if stmt_errors:
            return {'ok': False, 'error': f'Ошибка SQL: {stmt_errors[0]}'}
        counts = _fetch_libsql_counts(norm_url, token, session)
        if counts is not None:
            return {
                'ok': True,
                'message': f"В БД: {counts['favorites']} избранных, {counts['puzzles']} пазлов",
                'counts': counts,
            }
        return {'ok': True, 'message': 'Соединение есть (таблицы ещё не созданы)'}
    except Exception as e:
        return {'ok': False, 'error': f'Сеть: {e}'}


def _fetch_libsql_counts(url, token, session):
    """Best-effort row count check for favorites and puzzles tables."""
    try:
        payload, err = _post_sql_statements(
            url,
            token,
            [
                {'q': 'SELECT COUNT(*) FROM favorites', 'params': []},
                {'q': 'SELECT COUNT(*) FROM puzzles', 'params': []},
            ],
            session=session,
            timeout=10,
        )
        if err or not isinstance(payload, list) or len(payload) < 2:
            return None
        if _statement_errors(payload):
            return None
        fav_rows = _extract_rows([payload[0]])
        puz_rows = _extract_rows([payload[1]])
        if not fav_rows or not puz_rows:
            return None
        return {
            'favorites': int(fav_rows[0][0] or 0),
            'puzzles': int(puz_rows[0][0] or 0),
        }
    except Exception:
        return None


def _rest_fetch_all(url, token, session):
    norm_url, err = normalize_sync_url(url)
    if err or session is None:
        return None
    try:
        response = session.get(norm_url, headers=_build_auth_headers(token), timeout=15)
        if 200 <= response.status_code < 300:
            data = response.json()
            if isinstance(data, dict):
                return data
    except Exception as e:
        ui.debug(f'DB Sync (REST): ошибка чтения: {e}')
    return None


def _rest_push(url, token, payload, session):
    norm_url, err = normalize_sync_url(url)
    if err or session is None:
        return False
    try:
        response = session.post(norm_url, headers=_build_auth_headers(token), json=payload, timeout=20)
        if 200 <= response.status_code < 300:
            return True
        ui.warn(f'DB Sync (REST): сервер вернул статус {response.status_code}, данные сохранены локально')
        return False
    except Exception as e:
        ui.warn(f'DB Sync (REST): сервер недоступен, данные сохранены локально: {e}')
        return False


def _execute_sync_query_with_config(sql, params=None, session=None, load_settings_func=None, load_sync_config_func=None):
    """Execute a SQL query on the configured libSQL/sqld endpoint."""
    url, token, enabled, provider = _get_sync_settings_with_config(load_settings_func, load_sync_config_func)
    if not enabled or not url or provider != 'libsql':
        return None

    try:
        payload, err = _post_sql_statements(
            url,
            token,
            [{'q': sql, 'params': params or []}],
            session=session,
            timeout=10,
        )
        if err:
            return None
        return payload
    except Exception:
        return None


def _initialize_sync_tables_with_config(session=None, load_settings_func=None, load_sync_config_func=None):
    """Initialize tables for libSQL/sqld, or verify reachability for custom REST."""
    url, token, enabled, provider = _get_sync_settings_with_config(load_settings_func, load_sync_config_func)
    if not enabled or not url:
        return False

    if provider == 'custom_rest':
        return _rest_fetch_all(url, token, session) is not None

    fav_res = _execute_sync_query_with_config('''
        CREATE TABLE IF NOT EXISTS favorites (
            id TEXT PRIMARY KEY,
            change INTEGER NOT NULL DEFAULT 0,
            updated_at INTEGER NOT NULL,
            is_deleted INTEGER NOT NULL DEFAULT 0
        )
    ''', session=session, load_settings_func=load_settings_func, load_sync_config_func=load_sync_config_func)
    if fav_res is None or _statement_errors(fav_res):
        return False

    try:
        _execute_sync_query_with_config(
            'ALTER TABLE favorites ADD COLUMN is_deleted INTEGER NOT NULL DEFAULT 0',
            session=session, load_settings_func=load_settings_func, load_sync_config_func=load_sync_config_func
        )
    except Exception:
        pass

    puz_res = _execute_sync_query_with_config('''
        CREATE TABLE IF NOT EXISTS puzzles (
            id TEXT PRIMARY KEY,
            data TEXT NOT NULL,
            updated_at INTEGER NOT NULL,
            is_deleted INTEGER NOT NULL DEFAULT 0
        )
    ''', session=session, load_settings_func=load_settings_func, load_sync_config_func=load_sync_config_func)
    if puz_res is None or _statement_errors(puz_res):
        return False

    try:
        _execute_sync_query_with_config(
            'ALTER TABLE puzzles ADD COLUMN is_deleted INTEGER NOT NULL DEFAULT 0',
            session=session, load_settings_func=load_settings_func, load_sync_config_func=load_sync_config_func
        )
    except Exception:
        pass

    try:
        _execute_sync_query_with_config(
            "UPDATE puzzles SET is_deleted = COALESCE(json_extract(data, '$.is_deleted'), 0) "
            "WHERE COALESCE(is_deleted, 0) <> COALESCE(json_extract(data, '$.is_deleted'), 0)",
            session=session, load_settings_func=load_settings_func, load_sync_config_func=load_sync_config_func
        )
    except Exception:
        pass

    return True


def _extract_rows(result):
    if isinstance(result, dict):
        if isinstance(result.get('results'), dict) and 'rows' in result['results']:
            return result['results']['rows']
    elif isinstance(result, list) and len(result) > 0:
        if isinstance(result[0], dict) and 'results' in result[0]:
            res_obj = result[0]['results']
            if isinstance(res_obj, dict) and 'rows' in res_obj:
                return res_obj['rows']
    return None


def _statement_errors(payload):
    """Collect errors for individual SQL statements from HTTP API response."""
    errors = []

    def walk(node):
        if isinstance(node, dict):
            if node.get('error'):
                err = node['error']
                message = err.get('message') if isinstance(err, dict) else err
                errors.append(str(message))
                return
            for value in node.values():
                walk(value)
        elif isinstance(node, list):
            for item in node:
                walk(item)

    walk(payload)
    return errors


def _get_remote_favorites_with_config(session=None, load_settings_func=None, load_sync_config_func=None, purge_days=None):
    """Get favorites from the configured sync backend (libSQL/sqld or custom REST)."""
    url, token, enabled, provider = _get_sync_settings_with_config(load_settings_func, load_sync_config_func)
    if not enabled or not url:
        return None

    if provider == 'custom_rest':
        data = _rest_fetch_all(url, token, session)
        if not data:
            return None
        favs = data.get('favorites')
        if not isinstance(favs, list):
            return None
        out = []
        for item in favs:
            if isinstance(item, dict) and item.get('id') is not None:
                out.append({
                    'id': item.get('id'),
                    'change': item.get('change', 0),
                    'is_deleted': item.get('is_deleted', 0),
                })
        return out

    if purge_days:
        try:
            cutoff = int(time.time() * 1000) - purge_days * 24 * 60 * 60 * 1000
            _execute_sync_query_with_config(
                'DELETE FROM favorites WHERE is_deleted = 1 AND change < ?',
                params=[cutoff],
                session=session, load_settings_func=load_settings_func, load_sync_config_func=load_sync_config_func
            )
        except Exception as e:
            ui.debug(f'DB Sync: purge старых томбстонов избранного не удался: {e}')

    result = _execute_sync_query_with_config(
        'SELECT id, change, is_deleted FROM favorites ORDER BY updated_at DESC',
        session=session, load_settings_func=load_settings_func, load_sync_config_func=load_sync_config_func
    )

    has_column_error = False
    err_msg = ''
    if isinstance(result, list) and len(result) > 0 and isinstance(result[0], dict) and 'error' in result[0]:
        has_column_error = True
        err_msg = str(result[0]['error'])
    elif isinstance(result, dict) and 'error' in result:
        has_column_error = True
        err_msg = str(result['error'])

    if has_column_error and 'is_deleted' in err_msg:
        ui.debug('DB Sync: нет колонки is_deleted, добавляю через ALTER TABLE')
        try:
            _execute_sync_query_with_config(
                'ALTER TABLE favorites ADD COLUMN is_deleted INTEGER NOT NULL DEFAULT 0',
                session=session, load_settings_func=load_settings_func, load_sync_config_func=load_sync_config_func
            )
        except Exception as alter_err:
            ui.debug(f'DB Sync: ALTER TABLE не удался: {alter_err}')

        result = _execute_sync_query_with_config(
            'SELECT id, change, is_deleted FROM favorites ORDER BY updated_at DESC',
            session=session, load_settings_func=load_settings_func, load_sync_config_func=load_sync_config_func
        )

    if result:
        try:
            rows = _extract_rows(result)
            if rows is None:
                ui.debug(f'DB Sync: запрос вернул пусто или ошибку: {result}')
                result_fallback = _execute_sync_query_with_config(
                    'SELECT id, change FROM favorites ORDER BY updated_at DESC',
                    session=session, load_settings_func=load_settings_func, load_sync_config_func=load_sync_config_func
                )
                rows = _extract_rows(result_fallback)
                if rows is None:
                    return None

            favorites = []
            for row in rows:
                try:
                    fav_id = row[0]
                    change = row[1] if len(row) > 1 else 0
                    is_deleted = row[2] if len(row) > 2 else 0
                    favorites.append({
                        'id': fav_id,
                        'change': change,
                        'is_deleted': is_deleted
                    })
                except Exception:
                    pass
            return favorites
        except Exception as e:
            ui.debug(f'DB Sync: не удалось разобрать ответ: {e}')
            return None
    else:
        ui.debug('DB Sync: execute_sync_query вернул None')
    return None


def _save_remote_favorites_with_config(favorites, session=None, load_settings_func=None, load_sync_config_func=None):
    """Save favorites to the configured sync backend (libSQL/sqld or custom REST)."""
    url, token, enabled, provider = _get_sync_settings_with_config(load_settings_func, load_sync_config_func)
    if not enabled or not url:
        ui.debug('DB Sync: внешний сервер не настроен, избранное остаётся локальным')
        return False

    if provider == 'custom_rest':
        cleaned = [
            {
                'id': str(fav.get('id', '')).strip(),
                'change': fav.get('change', 0),
                'is_deleted': fav.get('is_deleted', 0),
            }
            for fav in favorites
            if isinstance(fav, dict) and str(fav.get('id', '')).strip()
        ]
        return _rest_push(url, token, {'type': 'favorites', 'favorites': cleaned}, session)

    try:
        statements = []
        now = int(time.time() * 1000)
        for fav in favorites:
            if not isinstance(fav, dict):
                continue
            fav_id = str(fav.get('id', '')).strip()
            if not fav_id:
                continue
            change = int(fav.get('change') or 0)
            is_deleted = int(fav.get('is_deleted') or 0)
            statements.append({
                'q': '''INSERT INTO favorites (id, change, updated_at, is_deleted)
                        VALUES (?, ?, ?, ?)
                        ON CONFLICT(id) DO UPDATE SET
                            change = excluded.change,
                            updated_at = excluded.updated_at,
                            is_deleted = excluded.is_deleted
                        WHERE excluded.change >= favorites.change''',
                'params': [fav_id, change, now, is_deleted]
            })

        if not statements:
            return True

        batch_size = 200
        all_success = True
        for i in range(0, len(statements), batch_size):
            chunk = statements[i:i + batch_size]
            payload, err = _post_sql_statements(url, token, chunk, session=session, timeout=20)
            if err:
                ui.warn(f'DB Sync: сервер не принял пакет избранного ({err}), данные сохранены локально')
                all_success = False
                continue
            errors = _statement_errors(payload)
            if errors:
                ui.warn(f'DB Sync: сервер отклонил часть избранного: {errors[0]}')
                all_success = False

        if all_success:
            ui.debug(f'DB Sync: отправлено {len(favorites)} избранных (safe upsert)')
        return all_success
    except Exception as e:
        ui.warn(f'DB Sync: сервер не принял избранное, данные сохранены локально: {e}')
        return False


def _get_remote_puzzles_with_config(session=None, load_settings_func=None, load_sync_config_func=None, purge_days=None):
    """Get puzzles from the configured sync backend (libSQL/sqld or custom REST)."""
    url, token, enabled, provider = _get_sync_settings_with_config(load_settings_func, load_sync_config_func)
    if not enabled or not url:
        return None

    if provider == 'custom_rest':
        data = _rest_fetch_all(url, token, session)
        if not data:
            return None
        puzzles = data.get('puzzles')
        if not isinstance(puzzles, list):
            return None
        return [p for p in puzzles if isinstance(p, dict)]

    if purge_days:
        try:
            cutoff = int(time.time() * 1000) - purge_days * 24 * 60 * 60 * 1000
            _execute_sync_query_with_config(
                "DELETE FROM puzzles "
                "WHERE MAX(COALESCE(is_deleted, 0), COALESCE(json_extract(data, '$.is_deleted'), 0)) = 1 "
                "AND COALESCE(json_extract(data, '$.change'), 0) < ?",
                params=[cutoff],
                session=session, load_settings_func=load_settings_func, load_sync_config_func=load_sync_config_func
            )
        except Exception as e:
            ui.debug(f'DB Sync: purge старых томбстонов пазлов не удался: {e}')

    result = _execute_sync_query_with_config(
        'SELECT data FROM puzzles ORDER BY updated_at DESC',
        session=session, load_settings_func=load_settings_func, load_sync_config_func=load_sync_config_func
    )
    if result is not None:
        try:
            rows = _extract_rows(result)
            if rows is None:
                return None

            puzzles = []
            for row in rows:
                try:
                    data = json.loads(row[0])
                    puzzles.append(data)
                except Exception:
                    pass
            return puzzles
        except Exception:
            return None
    return None


def _save_remote_puzzles_with_config(puzzles, session=None, load_settings_func=None, load_sync_config_func=None):
    """Save puzzles to the configured sync backend (libSQL/sqld or custom REST)."""
    url, token, enabled, provider = _get_sync_settings_with_config(load_settings_func, load_sync_config_func)
    if not enabled or not url:
        ui.debug('DB Sync: внешний сервер не настроен, пазлы остаются локальными')
        return False

    if provider == 'custom_rest':
        cleaned = [p for p in puzzles if isinstance(p, dict)]
        return _rest_push(url, token, {'type': 'puzzles', 'puzzles': cleaned}, session)

    try:
        statements = []
        now = int(time.time() * 1000)
        for puzzle in puzzles:
            if not isinstance(puzzle, dict):
                continue
            post_obj = puzzle.get('post')
            puzzle_id = str((post_obj if isinstance(post_obj, dict) else {}).get('id', puzzle.get('id', puzzle.get('postId', '')))).strip()
            if not puzzle_id:
                continue
            data = json.dumps(puzzle, ensure_ascii=False)
            is_deleted = 1 if puzzle.get('is_deleted') else 0
            statements.append({
                'q': '''INSERT INTO puzzles (id, data, updated_at, is_deleted) VALUES (?, ?, ?, ?)
                        ON CONFLICT(id) DO UPDATE SET
                            data = excluded.data,
                            updated_at = excluded.updated_at,
                            is_deleted = excluded.is_deleted
                        WHERE COALESCE(json_extract(excluded.data, '$.change'), 0)
                              >= COALESCE(json_extract(puzzles.data, '$.change'), 0)''',
                'params': [puzzle_id, data, now, is_deleted]
            })

        if not statements:
            return True

        batch_size = 100
        all_success = True
        for i in range(0, len(statements), batch_size):
            chunk = statements[i:i + batch_size]
            payload, err = _post_sql_statements(url, token, chunk, session=session, timeout=20)
            if err:
                ui.warn(f'DB Sync: сервер не принял пакет пазлов ({err}), данные сохранены локально')
                all_success = False
                continue
            errors = _statement_errors(payload)
            if errors:
                ui.warn(f'DB Sync: сервер отклонил часть пазлов: {errors[0]}')
                all_success = False

        if all_success:
            ui.debug(f'DB Sync: отправлено {len(puzzles)} пазлов (safe upsert)')
        return all_success
    except Exception as e:
        ui.warn(f'DB Sync: сервер не принял пазлы, данные сохранены локально: {e}')
        return False


def get_sync_settings():
    return _get_sync_settings_with_config(load_settings, load_sync_config)

def execute_sync_query(sql, params=None):
    return _execute_sync_query_with_config(sql, params, session, load_settings, load_sync_config)

def initialize_sync_tables():
    return _initialize_sync_tables_with_config(session, load_settings, load_sync_config)

def get_remote_favorites():
    return _get_remote_favorites_with_config(session, load_settings, load_sync_config, purge_days=FAVORITES_PURGE_DAYS)

def save_remote_favorites(favorites):
    return _save_remote_favorites_with_config(favorites, session, load_settings, load_sync_config)

def get_remote_puzzles():
    return _get_remote_puzzles_with_config(session, load_settings, load_sync_config, purge_days=PUZZLES_PURGE_DAYS)

def save_remote_puzzles(puzzles):
    return _save_remote_puzzles_with_config(puzzles, session, load_settings, load_sync_config)
