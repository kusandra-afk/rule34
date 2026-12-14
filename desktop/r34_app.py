"""R34 Gallery для ПК: приложение в своём окне, без вкладки браузера.

Скрипт делает всё сам:
1. готовит папку с сервером (для exe — копирует встроенную версию в профиль);
2. поднимает локальный сервер на 127.0.0.1;
3. открывает галерею в отдельном окне (pywebview, иначе Edge или Chrome).

Данные (ключи, избранное, настройки) лежат в R34/.secrets рядом с сервером,
поэтому после обновления приложения вход и избранное остаются на месте.
"""

import argparse
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request

APP_NAME = 'R34 Gallery'
VERSION = '1.0'
DEFAULT_PORT = 3000
PORT_TRIES = 10
START_TIMEOUT = 60.0

# Что переносим из собранного exe: код сервера, страницы, статику, кэш игр.
BUNDLE_ITEMS = ('server.py', 'handlers', 'R34', 'game_data', 'safe_screen')


def is_frozen():
    """True, если код запущен из собранного exe (PyInstaller)."""
    return bool(getattr(sys, 'frozen', False))


def project_root():
    """Папка проекта при запуске из исходников."""
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def bundled_root():
    """Папка с файлами, вшитыми в exe (у обычного запуска её нет)."""
    return os.path.join(getattr(sys, '_MEIPASS', ''), 'app')



def app_dir():
    """Папка, из которой запускается сервер.

    У exe это профиль пользователя: там сервер может писать файлы, и они
    остаются после закрытия. У запуска из исходников — сам проект.
    """
    if not is_frozen():
        return project_root()
    base = os.environ.get('LOCALAPPDATA') or os.path.expanduser('~')
    return os.path.join(base, APP_NAME, 'app')


def install_bundle(target):
    """Копирует вшитые файлы в папку профиля, если версия другая.

    Копирование идёт один раз на версию: метка `.bundle-version` хранит
    номер. Секреты (R34/.secrets) не копируются и не удаляются никогда —
    иначе обновление стёрло бы вход и избранное.
    """
    if not getattr(sys, '_MEIPASS', ''):
        return
    source = bundled_root()
    marker = os.path.join(target, '.bundle-version')
    try:
        with open(marker, 'r', encoding='utf-8') as f:
            installed = f.read().strip()
    except OSError:
        installed = ''
    if installed == VERSION and os.path.isfile(os.path.join(target, 'server.py')):
        return

    for item in BUNDLE_ITEMS:
        src = os.path.join(source, item)
        dst = os.path.join(target, item)
        if not os.path.exists(src):
            continue
        if os.path.isdir(src):
            shutil.copytree(
                src, dst, dirs_exist_ok=True,
                ignore=shutil.ignore_patterns('__pycache__', '*.pyc', '.secrets'))
        else:
            shutil.copy2(src, dst)

    os.makedirs(os.path.join(target, 'R34', '.secrets'), exist_ok=True)
    with open(marker, 'w', encoding='utf-8') as f:
        f.write(VERSION)


def saved_language(root):
    """Язык из прошлого запуска сервера (по умолчанию английский)."""
    path = os.path.join(root, 'R34', '.secrets', 'language.json')
    try:
        with open(path, 'r', encoding='utf-8') as f:
            lang = str(json.load(f).get('lang', '')).strip().lower()
        return lang if lang in ('ru', 'en') else 'en'
    except (OSError, ValueError, AttributeError):
        return 'en'


def port_is_free(port):
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        sock.bind(('127.0.0.1', port))
        return True
    except OSError:
        return False
    finally:
        sock.close()


def pick_port(preferred):
    """Первый свободный порт: занятый 3000 не должен ронять запуск."""
    for port in range(preferred, preferred + PORT_TRIES):
        if port_is_free(port):
            return port
    raise RuntimeError(f'Нет свободного порта в диапазоне {preferred}-{preferred + PORT_TRIES - 1}')


def run_script(path):
    """Читает файл и выполняет его как __main__.

    runpy в собранном exe не работает: PyInstaller подменяет поиск модулей,
    и run_path ищет пакет вместо файла. Прямое исполнение кода обходит это.
    """
    with open(path, 'r', encoding='utf-8') as f:
        source = f.read()
    namespace = {
        '__name__': '__main__',
        '__file__': path,
        '__builtins__': __builtins__,
    }
    exec(compile(source, path, 'exec'), namespace)


def start_server(root, port, lang):
    """Запускает server.py в фоновом потоке с готовыми флагами.

    Флаги важны: с ними сервер не спрашивает язык и режим сети, а сразу
    слушает 127.0.0.1. Поток помечен daemon — когда окно закрывается,
    процесс завершается вместе с сервером.
    """
    sys.path.insert(0, root)
    os.chdir(root)
    sys.argv = [
        os.path.join(root, 'server.py'),
        '--mode', 'local',
        '--port', str(port),
        '--lang', lang,
    ]
    thread = threading.Thread(target=run_script, args=(os.path.join(root, 'server.py'),),
                              daemon=True)
    thread.start()
    return thread


def wait_for_server(url, timeout=START_TIMEOUT):
    """Ждёт, пока сервер начнёт отвечать. Возвращает True при успехе."""
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url + '/api/app-language', timeout=1) as response:
                if response.status < 500:
                    return True
        except (urllib.error.URLError, OSError):
            time.sleep(0.25)
    return False


def open_window(url, title):
    """Окно приложения. Порядок: pywebview, затем Edge или Chrome, затем браузер."""
    try:
        import webview
    except ImportError:
        webview = None
    if webview is not None:
        try:
            webview.create_window(title, url, width=1280, height=860, min_size=(720, 560))
            webview.start(private_mode=False)
            return
        except Exception as error:  # нет WebView2 или окно не создалось
            print('pywebview:', error)
    if not open_app_window(url):
        import webbrowser
        webbrowser.open(url)
        message = 'Галерея открыта в браузере. Закройте это окно, чтобы остановить сервер.'
        wait_for_exit(message)


def browser_candidates():
    """Пути к Edge и Chrome: они умеют окно без адресной строки (--app)."""
    if os.name != 'nt':
        return [('google-chrome',), ('chromium',), ('microsoft-edge',)]
    roots = [os.environ.get('ProgramFiles', r'C:\Program Files'),
             os.environ.get('ProgramFiles(x86)', r'C:\Program Files (x86)'),
             os.environ.get('LOCALAPPDATA', '')]
    relative = [
        r'Microsoft\Edge\Application\msedge.exe',
        r'Google\Chrome\Application\chrome.exe',
    ]
    found = []
    for root in roots:
        if not root:
            continue
        for name in relative:
            path = os.path.join(root, name)
            if os.path.isfile(path):
                found.append((path,))
    return found


def open_app_window(url):
    """Окно Edge или Chrome в режиме приложения. True — окно было и закрылось."""
    # Свой профиль браузера: чужой занят запущенным Edge или Chrome, и окно
    # тогда не открывается, а просто будит уже открытую вкладку.
    profile = os.path.join(tempfile.gettempdir(), 'R34Gallery', 'browser')
    os.makedirs(profile, exist_ok=True)
    for candidate in browser_candidates():
        if os.name == 'nt' and not os.path.isfile(candidate[0]):
            continue
        try:
            process = subprocess.Popen(
                list(candidate) + [f'--app={url}', f'--user-data-dir={profile}',
                                   '--window-size=1280,860', '--no-first-run'])
        except OSError:
            continue
        process.wait()
        return True
    return False


def wait_for_exit(message):
    """Держит процесс живым, пока пользователь не закроет окно или консоль."""
    print(message)
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        print('Остановлено.')


def show_error(text):
    """Сообщение об ошибке без консоли: у exe её нет."""
    print(text)
    try:
        import tkinter
        from tkinter import messagebox
        root = tkinter.Tk()
        root.withdraw()
        messagebox.showerror(APP_NAME, text)
        root.destroy()
    except Exception:
        pass


def main():
    parser = argparse.ArgumentParser(description=f'{APP_NAME} — приложение для ПК')
    parser.add_argument('--port', '-p', type=int, default=DEFAULT_PORT)
    parser.add_argument('--no-window', action='store_true',
                        help='Только сервер, без окна (для проверки)')
    args = parser.parse_args()

    root = app_dir()
    try:
        install_bundle(root)
    except Exception as error:
        show_error(f'Не удалось подготовить файлы приложения:\n{error}')
        return 1

    lang = saved_language(root)
    try:
        port = pick_port(args.port)
    except RuntimeError as error:
        show_error(str(error))
        return 1

    url = f'http://127.0.0.1:{port}'
    start_server(root, port, lang)
    if not wait_for_server(url):
        show_error('Сервер не запустился за минуту. Подробности — в консоли.')
        return 1
    print(f'{APP_NAME} {VERSION}: {url}')

    if args.no_window:
        wait_for_exit('Сервер работает. Ctrl+C — остановить.')
        return 0

    open_window(url, APP_NAME)
    return 0


if __name__ == '__main__':
    sys.exit(main())
