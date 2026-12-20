"""Запуск сервера Rule34 Gallery внутри Android-приложения.

Java-оболочка копирует файлы проекта в личную папку приложения, затем
вызывает start(). Сервер работает на 127.0.0.1, а WebView показывает
страницу с этого адреса.
"""

import json
import os
import runpy
import sys
import traceback


def _language_file(project_dir):
    return os.path.join(project_dir, 'R34', '.secrets', 'language.json')


def _saved_language(project_dir, fallback):
    """Язык из настроек приложения; при первом запуске — язык телефона."""
    try:
        with open(_language_file(project_dir), 'r', encoding='utf-8') as handle:
            lang = str(json.load(handle).get('lang', '')).strip().lower()
        if lang in ('ru', 'en'):
            return lang
    except Exception:                               # noqa: BLE001
        pass

    fallback = fallback if fallback in ('ru', 'en') else 'en'
    try:
        path = _language_file(project_dir)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'w', encoding='utf-8') as handle:
            json.dump({'lang': fallback}, handle)
    except Exception:                               # noqa: BLE001
        pass
    return fallback


def start(project_dir, port, lang):
    """Готовит папку и запускает server.py. Блокируется до остановки."""
    project_dir = str(project_dir)
    os.chdir(project_dir)
    if project_dir not in sys.path:
        sys.path.insert(0, project_dir)

    language = _saved_language(project_dir, lang)
    # --no-static-cache: HTML и нехэшированные скрипты перепроверяются при каждом
    # обновлении APK; хэшированные бандлы /static/assets/* остаются в immutable-кэше.
    sys.argv = ['server.py', '--mode', 'local', '--port', str(int(port)),
                '--lang', language, '--no-static-cache']

    try:
        runpy.run_path(os.path.join(project_dir, 'server.py'),
                       run_name='__main__')
    except SystemExit:
        pass
    except BaseException:                           # noqa: BLE001
        traceback.print_exc()
        raise
