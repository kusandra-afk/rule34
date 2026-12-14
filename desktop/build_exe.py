"""Сборка одного файла R34 Gallery.exe для Windows.

Запуск из корня проекта:

    python desktop/build_exe.py

Готовый файл появляется в dist/. Внутрь попадают сервер, страницы и статика.
При первом запуске exe копирует их в %LOCALAPPDATA%\\R34 Gallery\\app и
работает уже оттуда: так обновление приложения не стирает ключи и избранное.
"""

import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DIST = os.path.join(ROOT, 'dist')
WORK = os.path.join(ROOT, 'build', 'pyinstaller')

# Пакеты, которые exe импортирует только во время работы: без этого списка
# PyInstaller их не находит и приложение падает на старте.
HIDDEN_IMPORTS = (
    'flask', 'flask.cli', 'jinja2', 'werkzeug', 'werkzeug.serving',
    'requests', 'urllib3', 'Crypto', 'cryptography',
)

# Что положить внутрь exe: имя в проекте -> имя внутри сборки.
DATA_ITEMS = ('server.py', 'handlers', 'R34', 'game_data', 'safe_screen')


def stage_app():
    """Складывает нужные файлы в одну папку build/app.

    Одна папка вместо списка файлов: PyInstaller с одним и тем же именем
    источника и приёмника путал файл server.py с папкой.
    """
    stage = os.path.join(ROOT, 'build', 'app')
    if os.path.isdir(stage):
        shutil.rmtree(stage)
    os.makedirs(stage)
    ignore = shutil.ignore_patterns('__pycache__', '*.pyc', '.secrets')
    for item in DATA_ITEMS:
        source = os.path.join(ROOT, item)
        if not os.path.exists(source):
            continue
        if os.path.isdir(source):
            shutil.copytree(source, os.path.join(stage, item), ignore=ignore)
        else:
            shutil.copy2(source, os.path.join(stage, item))
    os.makedirs(os.path.join(stage, 'R34', '.secrets'), exist_ok=True)
    return stage


def main():
    if sys.platform != 'win32':
        print('Этот скрипт собирает exe для Windows.')
        return 1

    command = [
        sys.executable, '-m', 'PyInstaller',
        '--noconfirm', '--clean', '--onefile', '--windowed',
        '--name', 'R34 Gallery',
        '--distpath', DIST,
        '--workpath', WORK,
        '--specpath', WORK,
    ]
    for module in HIDDEN_IMPORTS:
        command += ['--hidden-import', module]
    command += ['--add-data', f'{stage_app()}{os.pathsep}app']
    command.append(os.path.join(HERE, 'r34_app.py'))

    print('Сборка / building:', ' '.join(command))
    result = subprocess.run(command)
    if result.returncode != 0:
        print('Сборка не удалась / build failed')
        return result.returncode

    exe = os.path.join(DIST, 'R34 Gallery.exe')
    print()
    print('Готово / done:', exe)
    if os.path.isfile(exe):
        print('Размер / size:', round(os.path.getsize(exe) / 1024 / 1024, 1), 'МБ')
    return 0


if __name__ == '__main__':
    sys.exit(main())
