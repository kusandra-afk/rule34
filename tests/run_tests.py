#!/usr/bin/env python3
"""Проверки Rule34 Gallery.

    python tests/run_tests.py             # всё (~10 с)
    python tests/run_tests.py --fast      # без HTTP-прогона и tsc --noEmit
    python tests/run_tests.py --only js,live
    python tests/run_tests.py --list
    python tests/run_tests.py --strict    # пропуски = провал (для CI)
    python tests/run_tests.py -v          # время групп и подробности

Зависимостей Python нет: только стандартная библиотека. Для проверки TS/TSX
(`tsc --noEmit`), словарей переводов и `serverSync.ts` используются `node`,
`typescript` и `esbuild` из `frontend/node_modules`; без них эти проверки
помечаются пропущенными (с --strict это провал).

Каждая проверка возвращает список проблем вида «файл:строка — причина».
Пустой список — проверка прошла. Провал всегда показывает, где именно и что
не так, а не просто «не работает».

Что проверять — находится само: страницы, Python, TS/TSX/JS (из `frontend/src`),
CSS и JSON ищутся обходом проекта (кроме node_modules/vendor/__pycache__/
.pw-browsers/R34/static/assets), точки входа определяются по
`if __name__ == '__main__'` и лаунчерам. Новый файл или папка попадают
в проверки без правки теста.

GET / без сессионной cookie должен показывать форму входа и не проверять
сохранённые ключи. Этот сценарий проверяется изолированным Flask test client.
"""

import argparse
import ast
import html
import io
import json
import os
import posixpath
import re
import socket
import subprocess
import sys
import threading
import tempfile
import time
import traceback
import urllib.error
import urllib.request
from collections import Counter
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch

# __pycache__ не создаём: тесты не должны оставлять мусор в проекте.
sys.dont_write_bytecode = True

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

# Консоль Windows по умолчанию в cp866: без этого русский текст падает
# с UnicodeEncodeError ещё до первой проверки.
try:
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')
except Exception:                                   # noqa: BLE001
    pass

from core import console as ui                      # noqa: E402

# ---------------------------------------------------------------------------
# Что проверять: всё, что есть в проекте
# ---------------------------------------------------------------------------

# Чужие каталоги: не наш код, в проверки не попадают.
SKIP_DIRS = {'__pycache__', 'node_modules', 'vendor', '.git', '.freebuff',
             '.pw-browsers', 'dist', 'dist-web', 'build', 'venv', '.venv'}

# Копию проекта для APK делает сборка Android: это те же файлы, и проверять
# их второй раз не нужно (иначе «мёртвый код» находит дубликаты).
SKIP_PREFIX = ('android', 'app', 'src', 'main', 'assets')


def project_files(pattern):
    """Файлы проекта по маске — с любой глубины и в новых папках.

    Ничего не перечислено заранее: добавленный файл или каталог попадает
    в проверки сам, без правки теста.
    """
    def keep(path):
        parts = path.relative_to(ROOT).parts
        if SKIP_DIRS & set(parts):
            return False
        return tuple(parts[:len(SKIP_PREFIX)]) != SKIP_PREFIX

    return sorted(path for path in ROOT.rglob(pattern) if keep(path))


R34 = ROOT / 'R34'
FRONTEND_DIR = ROOT / 'frontend'
FRONTEND_SRC = FRONTEND_DIR / 'src'
STYLES_INDEX = FRONTEND_SRC / 'styles' / 'index.ts'
COMPILED_ASSETS_PREFIX = ('R34', 'static', 'assets')


def _is_compiled_asset(path):
    parts = path.relative_to(ROOT).parts
    return tuple(parts[:len(COMPILED_ASSETS_PREFIX)]) == COMPILED_ASSETS_PREFIX


PAGES = project_files('*.html')
FRONTEND_FILES = sorted(
    path for ext in ('*.ts', '*.tsx')
    for path in project_files(ext)
    if FRONTEND_SRC in path.parents
)
RUNTIME_TS_FILES = [path for path in FRONTEND_FILES if not path.name.endswith('.d.ts')]
SOURCE_JS_FILES = [
    path for path in project_files('*.js')
    if not _is_compiled_asset(path)
]
JS_FILES = sorted(set(RUNTIME_TS_FILES) | set(SOURCE_JS_FILES))
CSS_FILES = [
    path for path in project_files('*.css')
    if not _is_compiled_asset(path)
]

TITLE_WIDTH = 54
MAX_PROBLEMS = 6

# Язык вывода: 'ru' или 'en'. Берётся из настроек приложения (--lang важнее)
# ещё до разбора аргументов: от языка зависит текст --help.
LANG = 'ru'

# Перевод — таблица готовых фраз: печатается то же самое, что видно в консоли.
# Новая фраза без перевода остаётся по-русски, и это видно сразу.
TRANSLATIONS = [
    ('Проверки Rule34 Gallery.', 'Rule34 Gallery checks.'),
    ('проверки проекта', 'project checks'),
    ('язык вывода: ru или en (по умолчанию — из настроек)',
     'output language: ru or en (default: the app language)'),
    ('без HTTP-прогона и node --check', 'skip the HTTP run and node --check'),
    ('только эти группы, через запятую', 'only these groups, comma separated'),
    ('список групп', 'list groups'),
    ('пропуски считать провалом', 'count skips as failures'),
    ('время групп и все проблемы', 'per-group time and every problem'),
    ('ждать Enter в конце', 'wait for Enter at the end'),
    ('не ждать Enter', 'do not wait for Enter'),
    ('Неизвестные группы: ', 'Unknown groups: '),
    ('Есть: ', 'Available: '),
    ('Нажмите Enter, чтобы закрыть окно... ', 'Press Enter to close this window... '),
    ('Итог: ', 'Result: '),
    (' провалено', ' failed'),
    (' пропущено', ' skipped'),
    (' (провал)', ' (counted as a failure)'),
    ('Что не так:', 'What is wrong:'),
    ('Пропущено, а в режиме --strict это провал:',
     'Skipped, which --strict counts as a failure:'),
    ('Всё в порядке.', 'All good.'),
    ('… и ещё ', '… and '),
    ('проверка выполнилась', 'check ran'),

    # Группы
    ('СТАТИКА', 'ASSETS'),
    ('ПЕРЕВОДЫ', 'TRANSLATIONS'),
    ('КОНСОЛЬ', 'CONSOLE'),
    ('СЛУЖЕБНАЯ ПАНЕЛЬ', 'DEV PANEL'),
    ('МЁРТВЫЙ КОД', 'DEAD CODE'),
    ('ЛАУНЧЕРЫ', 'LAUNCHERS'),
    ('ЛОКАЛЬНЫЕ ДАННЫЕ', 'LOCAL DATA'),
    ('ЖИВОЙ СЕРВЕР', 'LIVE SERVER'),
    ('TS/JS: МОДУЛИ', 'TS/JS: MODULES'),
    ('JS: МОДУЛИ', 'JS: MODULES'),

    # Названия проверок
    (' файлов .py компилируются', ' .py files compile'),
    ('server импортируется', 'server imports'),
    (' ключевых маршрутов', ' key routes'),
    ('(всего ', '(total '),
    (' защищённых /api', ' protected /api prefixes'),
    (' обращений к /api из страниц и JS', ' /api calls from pages and JS'),
    (' ссылок на статику со страниц', ' static links across pages'),
    (' id уникальны на своих страницах', ' ids unique per page'),
    ('разметка ', 'markup of '),
    (' страниц сходится', ' pages is balanced'),
    ('скобки в ', 'braces in '),
    ('переменные CSS: ', 'CSS variables: '),
    (' использований', ' uses'),
    (' ссылок из CSS на файлы', ' CSS file references'),
    (' импортов разрешаются', ' imports resolve'),
    ('node --check: режим --fast', 'node --check: skipped by --fast'),
    ('node --check: node не найден в PATH', 'node --check: node not found in PATH'),
    ('tsc --noEmit: режим --fast', 'tsc --noEmit: skipped by --fast'),
    ('tsc --noEmit: node или typescript не найден в frontend/node_modules',
     'tsc --noEmit: node or typescript not found in frontend/node_modules'),
    (' модулей TS/TSX', ' TS/TSX modules'),
    (' модулей TS/JS подключены', ' TS/JS modules are connected'),
    (' модулей', ' modules'),
    ('словарь EN найден', 'EN dictionary found'),
    ('в проекте нет en.ts / en.js', 'no en.ts / en.js in the project'),
    ('в проекте нет en.js', 'no en.js in the project'),
    ('словари: node или esbuild не найден', 'dictionaries: node or esbuild not found'),
    ('словари: node не найден в PATH', 'dictionaries: node not found in PATH'),
    ('словари загружаются', 'dictionaries load'),
    (' пар «русский → english»', ' ru → en pairs'),
    (' ключей заполнены', ' keys filled'),
    (' переводов находят свой текст', ' translations find their text'),
    (' строк консоли в ru и en', ' console strings in ru and en'),
    (' использований строк консоли', ' console string usages'),
    ('длительность: 240ms / 1.5s', 'duration: 240ms / 1.5s'),
    ('фильтр лога', 'log filter'),
    ('стартовый отчёт', 'startup report'),
    ('файлы панели на месте', 'panel files present'),
    ('страница с id="r34-dev-panel"', 'page with id="r34-dev-panel"'),
    ('CSS с правилом .r34-dev-panel', 'CSS with the .r34-dev-panel rule'),
    ('модуль с class DevPanel', 'module with class DevPanel'),
    ('подключена на странице и импортом', 'wired on the page and by import'),
    ('не прячется в играх', 'stays visible in games'),
    ('перетаскивается и запоминает место', 'draggable and remembers its place'),
    ('стили и телефонный режим', 'styles and phone layout'),
    (' подписей переведены', ' labels translated'),
    (' модулей .py импортируются', ' .py modules are imported'),
    (' функций и классов используются', ' functions and classes are used'),
    (' экспортов JS используются', ' JS exports are used'),
    (' модулей JS подключены', ' JS modules are connected'),
    (' CSS подключены', ' CSS files are linked'),
    (' переменных CSS используются', ' CSS variables are used'),
    ('JSON-файлов в проекте нет', 'no JSON files in the project'),
    ('JSON в проекте (', 'JSON in project ('),
    (' файлов)', ' files)'),
    ('сервер поднимается', 'server starts'),
    ('/login отдаёт страницу', '/login serves the page'),
    ('CSS со страницы с Content-Type', 'CSS from the page has a Content-Type'),
    ('JS со страницы отдаётся как модуль', 'JS from the page is served as a module'),
    ('API без входа → 401', 'API without login → 401'),
    ('GET / без сессии → вход, API → 401',
     'GET / without a session → login, API → 401'),
    ('нет API → 404 JSON', 'missing API → 404 JSON'),
    ('нет модуля → 404 text/plain', 'missing module → 404 text/plain'),
    ('пустой вход → 400', 'empty login → 400'),
    ('неизвестная страница → редирект', 'unknown page → redirect'),
    ('секреты не отдаются по HTTP', 'secrets are not served over HTTP'),
    ('заголовки статики и API', 'static and API headers'),
    ('лог сервера чистый', 'server log is clean'),

    # Причины провала
    (' — файл целиком: модуль никто не импортирует '
     '(проверьте имя в импортах или удалите файл)',
     ' — whole file: nothing imports this module '
     '(check the import name or delete the file)'),
    (' — файл целиком: никто не импортирует и нет <script>',
     ' — whole file: nobody imports it and no <script>'),
    (' — файл целиком: нет <link> и не импортирован в TS/JS',
     ' — whole file: no <link> and not imported in TS/JS'),
    (' — файл целиком: нет <link> ни на одной странице',
     ' — whole file: no <link> on any page'),
    (' нигде не используется', ' is never used'),
    (' определена, но нигде не используется', ' is defined but never used'),
    (' нигде не определена и без запасного значения: свойство будет '
     'проигнорировано',
     ' is defined nowhere and has no fallback: the property is dropped'),
    (' не существует: файла нет ни рядом со страницей, ни в R34',
     ' does not exist: no such file next to the page or in R34'),
    (' — пара ', ' — pair '),
    (': нужны два непустых текста', ': needs two non-empty texts'),
    (' — пустое значение у "', ' — empty value for "'),
    (' — перевод «', ' — translation "'),
    ('»: такого текста нет ни в разметке, ни в JS',
     '": this text is not in the markup or JS'),
    ('" есть только в одном языке', '" exists in only one language'),
    (' — строки "', ' — string "'),
    ('" нет в console_ui.STRINGS', '" is missing from console_ui.STRINGS'),
    ('console_ui.t — неизвестный ключ не возвращается как есть',
     'console_ui.t — an unknown key is not returned as is'),
    ('получено ', 'got '),
    (' попадёт в лог', ' reaches the log'),
    ('/api/settings ошибочно считается шумом',
     '/api/settings is wrongly treated as noise'),
    ('запрос к /api не логируется по умолчанию',
     'API requests are not logged by default'),
    ('404 на статике не логируется', 'static 404s are not logged'),
    ('успешная статика логируется без --verbose',
     'successful static is logged without --verbose'),
    ('с --verbose статика не логируется', 'static is not logged with --verbose'),
    ('адрес сервера', 'server address'),
    ('блок проверок', 'checks block'),
    ('блок запуска', 'launch block'),
    ('в отчёте нет ', 'the report has no '),
    ('панели нет в этой версии (ни разметки, ни CSS, ни DevPanel)',
     'no panel in this build (no markup, CSS or DevPanel)'),
    (' — не найден в проекте', ' — not found in the project'),
    (' — никто не импортирует модуль панели', ' — nobody imports the panel module'),
    (' — панель не создаётся (нет new DevPanel)',
     ' — the panel is never created (no new DevPanel)'),
    (' — не подключены стили ', ' — styles are not linked: '),
    (' — в GAME_SELECTORS ', ' — in GAME_SELECTORS '),
    (' селектор(ов), оверлеи игр не распознать',
     ' selector(s): game overlays cannot be detected'),
    (' — нет MutationObserver: панель не заметит открытие игры',
     ' — no MutationObserver: the panel will not notice a game opening'),
    (' — нет правила .r34-dev-panel', ' — no .r34-dev-panel rule'),
    (' — нет @media: телефонный режим не оформлен',
     ' — no @media: phone layout is not styled'),
    (' — подписи "', ' — label "'),
    ('" нет в словарях', '" is missing from the dictionaries'),
    ('run_windows.bat — файла нет', 'run_windows.bat — file missing'),
    ('run_termux.sh — файла нет', 'run_termux.sh — file missing'),
    (' — не UTF-8 (байт ', ' — not UTF-8 (byte '),
    (' в позиции ', ' at position '),
    (' — нет «chcp 65001»: консоль покажет мусор',
     ' — no "chcp 65001": the console will show garbage'),
    (' — не запускает «server.py %*»', ' — does not run "server.py %*"'),
    (' — перевод строки LF вместо CRLF', ' — LF line endings instead of CRLF'),
    (' — не проверяет зависимости перед запуском',
     ' — does not check dependencies before start'),
    (' — не запускает server.py', ' — does not run server.py'),
    ('режим --fast', '--fast mode'),
    ('сервер упал: ', 'server crashed: '),
    ('Синхронизация БД ругается на пустой URL — включена без адреса',
     'DB sync complains about an empty URL: sync is on without an address'),
    ('в логе нет стартового отчёта', 'no startup report in the log'),
    ('не ответил за 30 с', 'no response in 30 s'),
    (' — не закрыт блок «{»', ' — unclosed block "{"'),
    (' — лишняя «}»', ' — extra "}"'),
    (' у пустого тега', ' on a void tag'),
    ('лог: ', 'log: '),
    ('(лог недоступен)', '(log unavailable)'),
    ('шум ', 'noise '),
    ('): файла нет', '): file missing'),
    (': файла нет', ': file missing'),
    ('" встречается ', '" appears '),
    (' раза (строки ', ' times (lines '),
    (' — нет <link> на CSS', ' — no <link> to CSS'),
    (' — нет <script> на JS', ' — no <script> for JS'),
    (' — нет X-Content-Type-Options: nosniff',
     ' — no X-Content-Type-Options: nosniff'),
    (' → 200: файл из .secrets отдаётся', ' → 200: a .secrets file is served'),
    (', ждали no-store', ', expected no-store'),
    (', ждали ', ', expected '),
    ('в теле нет ', 'the body has no '),
    ('пусто', 'empty'),
    ('HTML нет', 'no HTML'),
    ('такого маршрута нет в server.py', 'no such route in server.py'),
    (' — префикс ', ' — prefix '),
    (' не совпадает ни с одним маршрутом', ' matches no route'),
    (' не зарегистрирован ни одним blueprint', ' is not registered by any blueprint'),
    ('маршрут ', 'route '),
    ('без переменных', 'without variables'),
    ('» у пустого тега', '" on a void tag'),
    (' не закрыт: встретился </', ' is not closed: met </'),
    (' без открывающего', ' without an opening tag'),
    (' не закрыт до конца файла', ' is not closed at the end of the file'),
    ('СЕРВИСЫ', 'SERVICES'),
    ('INLINE-СТИЛИ', 'INLINE STYLES'),
    ('базовая линия inline-стилей есть', 'inline style baseline exists'),
    ('базовая линия inline-стилей отсутствует', 'inline style baseline is missing'),
    ('базовая линия inline-стилей читается', 'inline style baseline loads'),
    ('атрибут style в HTML', 'style attribute in HTML'),
    ('style в строках HTML из JS', 'style in HTML strings from JS'),
    ('присваивание .style.* в JS', '.style.* assignment in JS'),
    ('!important в CSS', '!important in CSS'),
    ('ловец inline-стилей (фикстура)', 'inline style checker (fixture)'),
    ('login.html: без inline-стилей, модификатор пароля сильнее базового',
     'login.html: no inline styles, password modifier beats the base rule'),
    (' не больше базовой линии', ' no more than baseline'),
    ('счётчик не видит', 'the counter misses'),
    ('счётчик ругается на class', 'the counter flags a class'),
    ('сервисы импортируются', 'services import cleanly'),
    ('ловец направления backend-зависимостей (фикстуры)',
     'backend dependency direction checker (fixture)'),
    ('core/services: направление зависимостей',
     'core/services dependency direction'),
    (' не трогают файлы напрямую', ' do not touch files directly'),
    ('работа с файлами должна быть в services/',
     'file work belongs in services/'),
    ('правила избранного (слияние и отметка)',
     'favorites rules (merge and flag)'),
    ('правила пазлов (корзина и ошибки)', 'puzzle rules (trash and errors)'),
    ('настройки: правки не теряются и ключи синхронизируются',
     'settings: edits are kept and keys are synced'),
    ('настройки: сервер хранит только нужные ключи',
     'settings: server keeps only needed keys'),
    ('настройки: новый браузер не затирает сервер, быстрая перезагрузка сохраняет',
     'settings: a new browser does not wipe the server, a fast reload keeps edits'),
    ('safe screen: расширения и тип', 'safe screen: extensions and type'),
    ('сбой хранилища → JSON-ошибка, а не HTML',
     'storage fault returns JSON error, not HTML'),
    ('Android host разделён (MainActivity только собирает части)',
     'Android host is split (MainActivity only assembles parts)'),
    ('сокращённые свойства без объявления',
     'shorthand properties without declaration'),
    ('имя не объявлено и не импортировано', 'name is not declared or imported'),
    ('ловец shorthand сам сломан: ждали ', 'shorthand checker is broken: expected '),
    ('ловец shorthand ругается на верный код: ',
     'shorthand checker flags valid code: '),
    ('ловец shorthand ловит ошибку (фикстура)',
     'shorthand checker catches the error (fixture)'),
    ('МЕНЮ ИГР', 'GAMES MENU'),
    ('триггеры меню игр подключены', 'games menu triggers are wired'),
    ('ленивые импорты игр сбрасываются при сбое',
     'lazy game imports reset on failure'),
    ('модалка выбора игры безопасна', 'game choice modal is resilient'),
    ('сборка R34: граф чанков и экспорты', 'R34 build: chunk graph and exports'),
    ('сборка R34: меню игр открывается в DOM', 'R34 build: games menu opens in DOM'),
    ('все чанки и gzip совпадают с диском', 'all chunks and gzip match disk'),
    (' — нет обработчика ошибки у dynamic import()',
     ' — missing error handler for dynamic import()'),
    (' — нет сброса кэшированного промиса при ошибке',
     ' — cached promise is not reset on failure'),
    (' — localStorage не защищён try/catch', ' — localStorage is not guarded by try/catch'),
    (' — неизвестная иконка ', ' — unknown icon '),
    ('цикл статических импортов: ', 'static import cycle: '),
    ('отсутствует файл чанка: ', 'missing chunk file: '),
    ('отсутствует экспорт: ', 'missing export: '),
    ('не удалось найти экспорт openGameChoiceModal в сборке',
     'could not find openGameChoiceModal export in bundle'),
    ('меню игр не смонтировалось в DOM', 'games menu did not mount in DOM'),
]

_EN = sorted(TRANSLATIONS, key=lambda pair: -len(pair[0]))


def _(text):
    """Строка вывода на выбранном языке.

    Хвост после « · » — строка исходника; её не переводим, иначе поедет код.
    Нет перевода — остаётся русский текст: это заметно и легко дописать.
    """
    if LANG == 'ru':
        return text
    head, separator, tail = text.partition(' · ')
    for source, target in _EN:
        if source in head:
            head = head.replace(source, target)
    return head + separator + tail


# ---------------------------------------------------------------------------
# Вывод
# ---------------------------------------------------------------------------

class Runner:
    def __init__(self, opts):
        self.opts = opts
        self.groups = []
        self.total = 0
        self.failed = 0
        self.skipped = 0

    def start(self, title):
        self.groups.append({'title': title, 'rows': [], 'skipped': False,
                            'started': time.time(), 'elapsed': 0.0})

    def finish(self):
        group = self.groups[-1]
        group['elapsed'] = time.time() - group['started']
        rows = group['rows']
        # Строка с problems=None — пропуск: она не прошла и не провалилась,
        # поэтому в числитель «passed» попадать не должна (иначе выходило
        # «2/1 · 1 пропущено»).
        passed = sum(1 for _, problems in rows
                     if problems is not None and not problems)
        skipped = sum(1 for _, problems in rows if problems is None)
        checks = len(rows) - skipped
        status = f'{passed}/{checks}' if checks else ''
        if skipped:
            status = (status + ' · ' if status else '') + f'{skipped} пропущено'
        if group['skipped']:
            color, mark = ui.GREY, ui._symbols()['dot']
        elif passed == checks:
            color, mark = ui.GREEN, ui._symbols()['ok']
        else:
            color, mark = ui.RED, ui._symbols()['bad']
        if self.opts.verbose:
            status += ' · ' + short_time(group['elapsed'])

        title = _(group['title'])
        ui._out()
        ui._out('  ' + ui.paint(title, ui.GREY, bold=True)
                + ' ' * max(2, TITLE_WIDTH - len(title))
                + ui.paint(mark + ' ' + status, color))
        for name, problems in rows:
            self._print_row(name, problems)

    def _print_row(self, name, problems):
        if problems is None:                        # пропуск
            ui._out('    ' + ui.paint(ui._symbols()['dot'], ui.GREY) + ' ' + _(name))
            return
        ok = not problems
        mark = ui.paint(ui._symbols()['ok' if ok else 'bad'],
                        ui.GREEN if ok else ui.RED, bold=not ok)
        ui._out('    ' + mark + ' ' + _(name))
        limit = len(problems) if self.opts.verbose else MAX_PROBLEMS
        for problem in problems[:limit]:
            ui._out('        ' + ui.paint(_(problem), ui.YELLOW))
        if len(problems) > limit:
            ui._out('        ' + ui.paint(
                    _('… и ещё ' + f'{len(problems) - limit}'), ui.GREY))

    # -- проверки ------------------------------------------------------------

    def check(self, name, problems=(), note=''):
        """problems: список «где и почему». Пустой список — проверка прошла."""
        if isinstance(problems, str):
            problems = [problems]
        problems = list(problems)
        self.total += 1
        if problems:
            self.failed += 1
        self.groups[-1]['rows'].append((name + (f'  {note}' if note else ''),
                                       problems))
        return not problems

    def skip(self, reason):
        self.total += 1
        self.skipped += 1
        self.groups[-1]['rows'].append((reason, None))

    def skip_group(self, reason):
        group = self.groups[-1]
        group['skipped'] = True
        self.total += 1
        self.skipped += 1
        group['rows'].append((reason, None))

    # -- итог ----------------------------------------------------------------

    def summary(self, elapsed):
        checks = self.total - self.skipped
        passed = checks - self.failed
        broken = self.opts.strict and self.skipped
        failed = self.failed + (self.skipped if broken else 0)
        color = ui.GREEN if failed == 0 else ui.RED

        parts = [f'{passed}/{checks}']
        if self.failed:
            parts.append(_(f'{self.failed} провалено'))
        if self.skipped:
            parts.append(_(f'{self.skipped} пропущено'
                           + (' (провал)' if broken else '')))
        parts.append(f'{elapsed:.1f} ' + ('s' if LANG == 'en' else 'с'))
        ui._out()
        ui._out('  ' + ui.paint(_('Итог: ') + ' · '.join(parts), color, bold=True))

        if self.failed:
            ui._out()
            ui._out('  ' + ui.paint(_('Что не так:'), ui.RED, bold=True))
            for group in self.groups:
                for name, problems in group['rows']:
                    if problems:
                        ui._out('    ' + ui.paint(_(group['title']), ui.RED,
                                                 bold=True)
                                + ' › ' + _(name))
                        for problem in problems:
                            ui._out('        ' + ui.paint(_(problem), ui.YELLOW))
        elif broken:
            ui._out()
            ui._out('  ' + ui.paint(_('Пропущено, а в режиме --strict это провал:'),
                                    ui.YELLOW))
            for group in self.groups:
                for name, problems in group['rows']:
                    if problems is None:
                        ui._out('    ' + _(group['title']) + ' › ' + _(name))
        else:
            ui._out('  ' + ui.paint(_('Всё в порядке.'), ui.GREEN))
        ui._out()
        return 1 if failed else 0


def short_time(seconds):
    ms, sec = ('ms', 's') if LANG == 'en' else ('мс', 'с')
    return f'{seconds * 1000:.0f} {ms}' if seconds < 0.1 else f'{seconds:.2f} {sec}'


# ---------------------------------------------------------------------------
# Помощники
# ---------------------------------------------------------------------------

def read(path):
    return Path(path).read_text(encoding='utf-8')


def rel(path):
    path = Path(path).resolve()
    try:
        return path.relative_to(ROOT).as_posix()
    except ValueError:
        return path.as_posix()


def where(path, lineno):
    return f'{rel(path)}:{lineno}'


def numbered(path):
    return enumerate(read(path).splitlines(), 1)


def snippet(path, lineno, limit=70):
    """Строка исходника без отступов.

    Имя функции или переменной само по себе мало говорит: в консоли должно
    быть видно, что именно не используется и где это лежит.
    """
    try:
        line = read(path).splitlines()[lineno - 1]
    except (IndexError, OSError):
        return ''
    text = ' '.join(line.split())
    return text if len(text) <= limit else text[:limit - 1] + '…'


def py_files():
    """Все .py проекта, включая сами тесты: они тоже должны компилироваться."""
    return project_files('*.py')


def read_text(path):
    """Текст файла; кривую кодировку не роняем — заменяем битые байты."""
    try:
        return read(path)
    except UnicodeDecodeError:
        return Path(path).read_bytes().decode('utf-8', 'replace')


def index_page():
    """Главная страница: index.html, а если её переименуют — первая страница."""
    if (R34 / 'index.html').is_file():
        return R34 / 'index.html'
    named = [p for p in PAGES if p.name == 'index.html']
    return (named or PAGES or [None])[0]


def resolve_ref(page, ref):
    """Куда указывает ссылка: рядом со страницей, в корне сайта, в корне проекта."""
    ref = strip_query(ref).lstrip('/')
    for base in (page.parent, R34, ROOT):
        candidate = (base / ref).resolve()
        if candidate.exists():
            return candidate
    return (page.parent / ref).resolve()


def strip_query(spec):
    return spec.split('?', 1)[0]


IMPORT_RE = re.compile(
    r"""(?:^|\n)[ \t]*(?:import|export)\s+(?:type\s+)?(?:[^'\";]*?from\s+)?['"]([^'"]+)['"]""")
NAMED_IMPORT_RE = re.compile(
    r"""import\s+(?!type\b)\{([^}]+)\}\s*from\s*['"]([^'"]+)['"]""")
EXPORT_NAME_RE = re.compile(
    r'^export\s+(?:async\s+)?(?:function|class|const|let|var|enum)\s+'
    r'([A-Za-z_$][\w$]*)',
    re.M)
EXPORT_BLOCK_RE = re.compile(r'^export\s*(?!type\b)\{([^}]+)\}', re.M)
REQUIRED_FEATURE_BINDINGS = {
    'frontend/src/app/galleryRuntime.ts': {
        'initGameTrigger',
        'openGameChoiceModal',
    },
}


def resolve_module_spec(source_path, spec):
    """Разрешает относительный импорт JS/TS/TSX/CSS (включая пути без расширения)."""
    raw = (source_path.parent / strip_query(spec)).resolve()
    candidates = [raw]
    if not raw.suffix:
        candidates += [
            raw.with_suffix('.ts'),
            raw.with_suffix('.tsx'),
            raw.with_suffix('.d.ts'),
            raw.with_suffix('.js'),
            raw.with_suffix('.mjs'),
            raw / 'index.ts',
            raw / 'index.tsx',
            raw / 'index.d.ts',
            raw / 'index.js',
        ]
    elif raw.suffix == '.js':
        candidates += [raw.with_suffix('.ts'), raw.with_suffix('.tsx'), raw.with_suffix('.d.ts')]
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    return raw


def line_of(text, offset):
    return text.count('\n', 0, offset) + 1


VAR_DEF_RE = re.compile(r'(--[a-z0-9-]+)\s*:')
VAR_USE_RE = re.compile(r'var\(\s*(--[a-z0-9-]+)\s*(,)?')
CSS_URL_RE = re.compile(r'url\(\s*([^)]+?)\s*\)')
CSS_IMPORT_RE = re.compile(r"@import\s+(?:url\()?\s*(['\"]?)([^'\");\s]+)\1")


def css_no_comments(text):
    # Только комментарии: содержимое url(...) в кавычках нужно сохранить.
    return re.sub(r'/\*.*?\*/',
                  lambda m: '\n' * m.group().count('\n'), text, flags=re.S)


def css_variables():
    """Определения и чтения CSS-переменных: имя -> место, плюс флаг fallback."""
    defined, reads = {}, []
    for path in CSS_FILES:
        text = css_no_comments(read(path))
        for match in VAR_DEF_RE.finditer(text):
            defined.setdefault(match.group(1), (path, line_of(text, match.start())))
        for match in VAR_USE_RE.finditer(text):
            reads.append((match.group(1), path, line_of(text, match.start()),
                          bool(match.group(2))))
    return defined, reads


def css_mentioned(names):
    """Какие из имён есть вне CSS: переменную может задавать или читать JS/HTML."""
    text = ''.join(read(path) for path in list(JS_FILES) + list(PAGES))
    return {name for name in names if name in text}


def css_ref_exists(path, ref):
    ref = strip_query(ref).lstrip('/')
    return any((base / ref).exists() for base in (path.parent, R34, ROOT))


def css_without_comments(text):
    # Комментарии заменяются переводами строк: номера строк должны совпадать.
    text = re.sub(r'/\*.*?\*/',
                  lambda m: '\n' * m.group().count('\n'), text, flags=re.S)
    return re.sub(r'"[^"\n]*"|\'[^\'\n]*\'', '', text)


def exception_place(exc):
    """Последний кадр трейсбека как «файл:строка — Тип: текст»."""
    frames = traceback.extract_tb(exc.__traceback__)
    if not frames:
        return f'{type(exc).__name__}: {exc}'
    frame = frames[-1]
    place = f'{rel(frame.filename)}:{frame.lineno}'
    if frame.line:
        place += f' [{frame.line.strip()}]'
    return f'{place} — {type(exc).__name__}: {exc}'


_NODE = False                                       # False — ещё не искали


def node():
    """Путь к node или None. Ищем один раз: запуск стоит ~0.1 с."""
    global _NODE
    if _NODE is not False:
        return _NODE
    _NODE = None
    for name in ('node', 'node.exe'):
        try:
            subprocess.run([name, '--version'], capture_output=True, check=True)
            _NODE = name
            break
        except Exception:                           # noqa: BLE001
            continue
    return _NODE


def esbuild_bin():
    """Путь к бинарнику esbuild из frontend/node_modules или None."""
    # В Windows файл `esbuild` без расширения — sh-скрипт, запускать нужно .cmd.
    names = ('esbuild.cmd', 'esbuild') if os.name == 'nt' else ('esbuild', 'esbuild.cmd')
    for name in names:
        candidate = FRONTEND_DIR / 'node_modules' / '.bin' / name
        if candidate.exists():
            return str(candidate)
    return None


def tsc_bin():
    """Путь к TypeScript compiler (tsc.js) из frontend/node_modules или None."""
    candidate = FRONTEND_DIR / 'node_modules' / 'typescript' / 'bin' / 'tsc'
    return str(candidate) if candidate.is_file() else None


def bundle_ts_to_mjs(entry_path, out_path, runtime='local', api_base=''):
    """Собирает TS/TSX-модуль в один .mjs через esbuild для запуска в Node."""
    exe = esbuild_bin()
    if not exe:
        return False, 'esbuild не найден в frontend/node_modules/.bin'
    try:
        result = subprocess.run(
            [exe, str(entry_path), '--bundle', '--format=esm', '--platform=node',
             f'--define:import.meta.env.VITE_RUNTIME="{runtime}"',
             f'--define:import.meta.env.VITE_API_BASE="{api_base}"',
             f'--outfile={out_path}', '--log-level=error'],
            capture_output=True, timeout=60,
        )
        if result.returncode != 0:
            return False, result.stderr.decode('utf-8', 'replace').strip()[:400]
        return True, ''
    except Exception as exc:                        # noqa: BLE001
        return False, exception_place(exc)


def node_script(script, *args):
    """Выполняет маленький ES-модуль и возвращает (данные, ошибка)."""
    tmpdir = Path(tempfile.mkdtemp(prefix='r34-node-'))
    path = tmpdir / 'check.mjs'
    path.write_text(script, encoding='utf-8')
    try:
        result = subprocess.run([node(), str(path), *map(str, args)],
                                capture_output=True, timeout=60)
        if result.returncode != 0:
            return None, result.stderr.decode('utf-8', 'replace').strip()[:300]
        return json.loads(result.stdout.decode('utf-8')), ''
    except Exception as exc:                        # noqa: BLE001
        return None, exception_place(exc)
    finally:
        for item in tmpdir.iterdir():
            item.unlink(missing_ok=True)
        tmpdir.rmdir()


def free_port():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(('127.0.0.1', 0))
        return sock.getsockname()[1]


# ---------------------------------------------------------------------------
# PYTHON
# ---------------------------------------------------------------------------

API_LITERAL_RE = re.compile(r"""['"`](/api/[^'"`\s]*)['"`]""")

VOID_TAGS = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
             'link', 'meta', 'param', 'source', 'track', 'wbr'}
OPTIONAL_CLOSE = {'li', 'p', 'td', 'th', 'tr', 'dt', 'dd', 'option',
                  'thead', 'tbody', 'tfoot', 'optgroup'}
TAG_RE = re.compile(r'<(/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|\'[^\']*\'|[^>"\'])*)>')


def api_pattern(path):
    """Путь без query и с подстановками вместо динамических частей."""
    path = path.split('?')[0].split('#')[0]
    path = re.sub(r'\$\{[^}]*\}', '*', path)
    path = re.sub(r'<[^>]*>', '*', path)
    return path.rstrip('/') or '/'


def worker_api_routes(source):
    """API paths routed by the Worker, split into exact paths and prefixes."""
    exact = set(re.findall(
        r"""url\.pathname\s*===\s*['"](/api/[^'"]+)['"]""", source))
    prefixes = set(re.findall(
        r"""url\.pathname\.startsWith\(\s*['"](/api/[^'"]+)['"]""", source))
    return exact, prefixes


def api_path_routed(path, flask_patterns, worker_exact, worker_prefixes):
    path = api_pattern(path)
    if path in flask_patterns or path in worker_exact:
        return True
    return any(path.startswith(prefix.rstrip('/') + '/')
               for prefix in worker_prefixes)


def api_literal_is_route_predicate(text, match):
    before = text[max(0, match.start() - 80):match.start()]
    return bool(re.search(
        r"""(?:url(?:\.pathname)?\.startsWith\(|url\.pathname\s*===)\s*$""",
        before,
    ))


def api_route_fixture_problems():
    exact, prefixes = worker_api_routes(
        """if (url.pathname === '/api/game/classify') return x;
        if (url.pathname.startsWith('/api/rooms/')) return y;"""
    )
    flask = {'/api/settings'}
    checks = (
        ('Flask route', '/api/settings', True),
        ('Worker exact route', '/api/game/classify', True),
        ('Worker prefix route', '/api/rooms/abc', True),
        ('unknown route', '/api/not-routed', False),
        ('unmatched Worker path', '/api/game/unknown', False),
    )
    return [
        f'{name} fixture misclassified'
        for name, path, expected in checks
        if api_path_routed(path, flask, exact, prefixes) is not expected
    ]


def html_markup(text):
    """Разметка без комментариев и тел script/style.

    В инлайн-скриптах встречаются строки вроде '<div class="x">'; это текст,
    а не теги, и в стек они попадать не должны.
    """
    text = re.sub(r'<!--.*?-->', lambda m: '\n' * m.group().count('\n'),
                  text, flags=re.S)
    return re.sub(r'<(script|style)\b[^>]*>.*?</\1\s*>',
                  lambda m: '\n' * m.group().count('\n'), text,
                  flags=re.S | re.I)


def html_tag_problems(path):
    """Незакрытые, лишние и перепутанные теги на странице."""
    text = html_markup(read(path))
    problems, stack = [], []
    for match in TAG_RE.finditer(text):
        closing, name, attrs = match.group(1), match.group(2).lower(), match.group(3)
        if attrs.rstrip().endswith('/'):            # <path />, <img /> и прочее
            continue
        line = line_of(text, match.start())
        if not closing:
            if name not in VOID_TAGS:
                stack.append((name, line))
            continue
        if name in VOID_TAGS:
            problems.append(f'{where(path, line)} — </{name}> у пустого тега')
            continue
        for index in range(len(stack) - 1, -1, -1):
            if stack[index][0] != name:
                continue
            for tag, opened in stack[index + 1:]:
                if tag not in OPTIONAL_CLOSE:
                    problems.append(f'{where(path, opened)} — <{tag}> не закрыт: '
                                    f'встретился </{name}>')
            del stack[index:]
            break
        else:
            problems.append(f'{where(path, line)} — </{name}> без открывающего')
    problems += [f'{where(path, opened)} — <{name}> не закрыт до конца файла'
                 for name, opened in stack if name not in OPTIONAL_CLOSE]
    return problems

def check_python(r):
    files = py_files()
    problems = []
    for path in files:
        source = read(path)
        try:
            compile(source, str(path), 'exec')
        except SyntaxError as exc:
            problems.append(f'{where(path, exc.lineno or 1)}:{exc.offset or 1} — '
                            f'{exc.msg}')
            if exc.text:
                problems.append(f'    {exc.text.strip()}')
    r.check(f'{len(files)} файлов .py компилируются', problems)

    try:
        import server
    except BaseException as exc:                    # noqa: BLE001
        r.check('server импортируется', [exception_place(exc)])
        return
    r.check('server импортируется', [])

    rules = {str(rule.rule) for rule in server.app.url_map.iter_rules()}
    required = ['/', '/login', '/logout', '/proxy', '/api/app-language',
                '/api/settings', '/api/favorites', '/api/my-favorites',
                '/api/puzzle-completed', '/api/game/classify']
    problems = [f'маршрут {path} не зарегистрирован ни одним blueprint'
                for path in required if path not in rules]
    r.check(f'{len(required)} ключевых маршрутов', problems,
            note=f'(всего {len(rules)})')

    from services.guess import classifier, sources
    problems = []
    same_franchise = (
        classifier._cache_key_for('character one', ['Example Series'])
        == classifier._cache_key_for('character two', ['example_series'])
    )
    if not same_franchise:
        problems.append('персонажи одной франшизы должны использовать общий ключ кэша')
    if classifier._cache_key_for('oc_name', ['original_character']) != 'v2:character:oc name':
        problems.append('служебный copyright original_character не должен становиться франшизой')
    r.check('ключ кэша игры нормализует франшизу', problems)

    def failed_wikidata(_name, errors):
        errors.append('wikidata')
        return None

    def exact_vndb(name, _errors):
        return {'type': 'visual_novel', 'title': name, 'source': 'vndb'}

    with patch.object(sources, '_wikidata_classify', failed_wikidata), \
            patch.object(sources, '_vndb_classify', exact_vndb):
        result = classifier._classify('test character', ['test franchise'])
    problems = []
    if result.get('source') != 'vndb' or result.get('degraded'):
        problems.append('точное совпадение VNDB не должно терять кэшируемость при сбое Wikidata')
    r.check('точный профильный результат сохраняется при сбое Wikidata', problems)

    test_suffix = str(time.time_ns())
    first_tag = f'test first {test_suffix}'
    second_tag = f'test second {test_suffix}'
    copyright_tags = [f'test franchise {test_suffix}']
    franchise_key = classifier._cache_key_for(first_tag, copyright_tags)
    first_character_key = classifier._character_cache_key_for(first_tag, copyright_tags)
    second_character_key = classifier._character_cache_key_for(second_tag, copyright_tags)
    started = threading.Event()
    release = threading.Event()
    calls = []

    def fake_classify(_character_tag, _copyright_tags):
        calls.append(True)
        started.set()
        if not release.wait(5):
            raise TimeoutError('test did not release in-flight classification')
        return {'type': 'unknown', 'title': None, 'source': 'test'}

    problems = []
    cache_key_problems = []
    try:
        with patch.object(classifier, '_classify_with_budget', fake_classify), \
                patch.object(classifier, '_schedule_cache_save', lambda: None):
            first, first_submitted, _ = classifier._submit_classification(
                franchise_key, first_tag, copyright_tags
            )
            if not started.wait(1):
                problems.append('первая классификация не стартовала')
            same_character, same_submitted, _ = classifier._submit_classification(
                franchise_key, first_tag, copyright_tags
            )
            other_character, other_submitted, _ = classifier._submit_classification(
                franchise_key, second_tag, copyright_tags
            )
            release.set()
            first.result(timeout=3)
            other_character.result(timeout=3)
            if (first is not same_character or first is other_character
                    or not first_submitted or same_submitted or not other_submitted
                    or len(calls) != 2):
                problems.append('объединяются только запросы одного персонажа')
            with classifier._cache_lock:
                if franchise_key in classifier._cache:
                    cache_key_problems.append('неизвестный результат записан в общий кэш франшизы')
                if (classifier._cache.get(first_character_key) or {}).get('type') != 'unknown':
                    cache_key_problems.append('неизвестный результат первого персонажа не сохранён отдельно')
                if (classifier._cache.get(second_character_key) or {}).get('type') != 'unknown':
                    cache_key_problems.append('неизвестный результат второго персонажа не сохранён отдельно')
    except Exception as exc:
        problems.append(f'проверка объединения запросов: {type(exc).__name__}: {exc}')
    finally:
        release.set()
        with classifier._cache_lock:
            classifier._cache.pop(franchise_key, None)
            classifier._cache.pop(first_character_key, None)
            classifier._cache.pop(second_character_key, None)
        with classifier._inflight_lock:
            classifier._inflight.pop(first_character_key, None)
            classifier._inflight.pop(second_character_key, None)
    r.check('игровые запросы объединяются без блокировки других персонажей', problems)
    r.check('неизвестный результат не блокирует поиск по франшизе', cache_key_problems)

    server_lines = read(Path(server.__file__)).splitlines()
    problems = []
    for prefix in server.PROTECTED_API_PREFIXES:
        covered = any(rule == prefix or rule.startswith(prefix + '/') for rule in rules)
        if not covered:
            line = next((n for n, text in enumerate(server_lines, 1)
                         if f"'{prefix}'" in text), 0)
            problems.append(f'{where(Path(server.__file__), line)} — префикс {prefix} '
                            'не совпадает ни с одним маршрутом')
    r.check(f'{len(server.PROTECTED_API_PREFIXES)} защищённых /api', problems)

    # Обратная сторона маршрутов: фронтенд не может звать то, чего нет.
    patterns = {api_pattern(rule) for rule in rules}
    worker_file = ROOT / 'worker' / 'src' / 'index.js'
    worker_exact, worker_prefixes = worker_api_routes(
        read(worker_file) if worker_file.is_file() else ''
    )
    problems, calls = api_route_fixture_problems(), 0
    for path in list(JS_FILES) + list(PAGES):
        if path.resolve() == worker_file.resolve():
            continue
        text = read(path)
        for match in API_LITERAL_RE.finditer(text):
            if api_literal_is_route_predicate(text, match):
                continue
            calls += 1
            if not api_path_routed(
                    match.group(1), patterns, worker_exact, worker_prefixes):
                problems.append(f'{where(path, line_of(text, match.start()))} — '
                                f'{match.group(1)}: такого маршрута нет в server.py')
    r.check(f'{calls} обращений к /api из страниц и JS', problems)

    from handlers import auth_routes
    original = {
        'get_saved_api_key': auth_routes.get_saved_api_key,
        'api_key_status': auth_routes.api_key_status,
        'check_api_key_valid': auth_routes.check_api_key_valid,
        'save_api_creds': auth_routes.save_api_creds,
        'session_value': auth_routes.session_value,
        'auth_session_ok': server.auth_session_ok,
    }
    saved_key_reads = []
    try:
        auth_routes.get_saved_api_key = lambda: (
            saved_key_reads.append(True) or ('12345', 'test-api-key')
        )
        auth_routes.api_key_status = lambda *_args: 'valid'
        auth_routes.check_api_key_valid = lambda *_args: True
        auth_routes.save_api_creds = lambda *_args: True
        auth_routes.session_value = lambda: 'test-session-token'
        server.auth_session_ok = auth_routes.session_ok

        with server.app.test_client() as client:
            response = client.get('/')
            problems = []
            # SPA-оболочка login.html рендерит #api-login-form через React,
            # поэтому проверяем, что отдаётся именно страница входа (login-body),
            # а не основное приложение.
            is_login_page = (
                b'api-login-form' in response.data
                or b'class="login-body"' in response.data
            )
            if response.status_code != 200 or not is_login_page:
                problems.append('GET / без сессии не показывает форму входа')
            if any('r34_session=test-session-token' in cookie
                   for cookie in response.headers.getlist('Set-Cookie')):
                problems.append('GET / без сессии выдал авторизационную cookie')
            if saved_key_reads:
                problems.append('GET / без сессии прочитал сохранённые ключи')

            response = client.get('/api/sync-config')
            if response.status_code != 401:
                problems.append(f'защищённый API без сессии вернул {response.status_code}')

            response = client.post('/api_key_login_ajax', json={
                'user_id': '12345', 'api_key': 'test-api-key'
            })
            if response.status_code != 200:
                problems.append(f'валидный вход вернул {response.status_code}')
            response = client.get('/')
            still_login = (
                b'api-login-form' in response.data
                or b'class="login-body"' in response.data
            )
            if response.status_code != 200 or still_login:
                problems.append('после входа главная страница не открылась')
            r.check('GET / без сессии → вход, API → 401',
                    problems)
    except Exception as exc:                       # noqa: BLE001
        r.check('GET / без сессии → вход, API → 401', [exception_place(exc)])
    finally:
        auth_routes.get_saved_api_key = original['get_saved_api_key']
        auth_routes.api_key_status = original['api_key_status']
        auth_routes.check_api_key_valid = original['check_api_key_valid']
        auth_routes.save_api_creds = original['save_api_creds']
        auth_routes.session_value = original['session_value']
        server.auth_session_ok = original['auth_session_ok']

# ---------------------------------------------------------------------------
# СТАТИКА
# ---------------------------------------------------------------------------

def check_settings_sync(r):
    """Настройки: новый браузер не затирает сервер, быстрая перезагрузка сохраняет правки."""
    script = r"""
import { pathToFileURL } from 'node:url';
const file = process.argv[2];
const store = new Map();
const calls = [];
globalThis.localStorage = {
    get length() { return store.size; },
    key(i) { return [...store.keys()][i] ?? null; },
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
    removeItem(k) { store.delete(k); }
};
globalThis.window = { addEventListener() {} };
globalThis.document = { addEventListener() {} };
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const server = { r34_theme_accent: 'pink', r34_gallery_cols: '4', r34_media_radius: '20' };
globalThis.fetch = async (url, opts = {}) => {
    const method = (opts.method || 'GET').toUpperCase();
    calls.push({ method, body: opts.body || '' });
    if (method === 'POST') {
        const body = JSON.parse(opts.body || '{}');
        return { ok: true, status: 200, json: async () => ({ ok: true, settings: body.settings || {} }) };
    }
    return { ok: true, status: 200, json: async () => ({ ok: true, settings: { ...server } }) };
};
const fresh = await import(pathToFileURL(file).href + '?fresh=' + Date.now());
fresh.initServerSync();
localStorage.setItem('r34_gallery_cols', '1');
localStorage.setItem('r34_theme_migrated_v2', 'true');
await fresh.loadSettingsFromServer();
await sleep(350);
const results = {
    freshAccent: localStorage.getItem('r34_theme_accent'),
    freshCols: localStorage.getItem('r34_gallery_cols'),
    freshDirty: localStorage.getItem('r34_settings_dirty'),
    freshPosts: calls.filter(c => c.method === 'POST').length
};
store.clear();
calls.length = 0;
store.set('r34_theme_accent', 'gold');
store.set('r34_settings_dirty', '1');
const dirty = await import(pathToFileURL(file).href + '?dirty=' + Date.now());
dirty.initServerSync();
await dirty.loadSettingsFromServer();
await sleep(300);
const post = calls.find(c => c.method === 'POST');
results.dirtyAccent = localStorage.getItem('r34_theme_accent');
results.dirtyFlag = localStorage.getItem('r34_settings_dirty');
results.dirtyPosted = post ? JSON.parse(post.body).settings.r34_theme_accent : null;
console.log(JSON.stringify(results));
"""
    if not node() or not esbuild_bin():
        r.skip('настройки: node или esbuild не найден для проверки serverSync.ts')
        return
    sync_entry = FRONTEND_SRC / 'shared' / 'services' / 'serverSync.ts'
    if not sync_entry.is_file():
        r.check('настройки: новый браузер не затирает сервер, быстрая перезагрузка сохраняет',
                [f'{rel(sync_entry)} — файла нет'])
        return
    tmpdir = Path(tempfile.mkdtemp(prefix='r34-sync-'))
    bundled = tmpdir / 'initServerSync.mjs'
    try:
        ok, build_err = bundle_ts_to_mjs(sync_entry, bundled)
        if not ok:
            r.check('настройки: новый браузер не затирает сервер, быстрая перезагрузка сохраняет',
                    [f'ошибка сборки serverSync.ts: {build_err}'])
            return
        data, error = node_script(script, bundled)
    finally:
        for item in tmpdir.iterdir():
            item.unlink(missing_ok=True)
        tmpdir.rmdir()
    problems = []
    if error:
        problems.append(f'проверка не запустилась: {error}')
    elif not data:
        problems.append('проверка не вернула результат')
    else:
        if data.get('freshAccent') != 'pink':
            problems.append(f'серверные настройки не применились: {data.get("freshAccent")}')
        if data.get('freshCols') != '4':
            problems.append(f'значение по умолчанию затерло серверное: {data.get("freshCols")}')
        if data.get('freshDirty') is not None:
            problems.append('после загрузки остался флаг несохранённых правок')
        if data.get('freshPosts') != 0:
            problems.append(f'новый браузер отправил на сервер {data.get("freshPosts")} POST')
        if data.get('dirtyAccent') != 'gold':
            problems.append(f'локальная правка откатилась: {data.get("dirtyAccent")}')
        if data.get('dirtyPosted') != 'gold':
            problems.append(f'локальная правка не ушла на сервер: {data.get("dirtyPosted")}')
        if data.get('dirtyFlag') is not None:
            problems.append('флаг правок не снят после сохранения')
    r.check('настройки: новый браузер не затирает сервер, быстрая перезагрузка сохраняет',
            problems)


def _dependency_direction_problems(files):
    problems = []
    for rel_path, source in files.items():
        parts = Path(rel_path).parts
        area = parts[0] if parts else ''
        try:
            tree = ast.parse(source, rel_path)
        except SyntaxError as exc:
            problems.append(f'{rel_path}:{exc.lineno} — {exc.msg}')
            continue

        for node in ast.walk(tree):
            modules = []
            if isinstance(node, ast.Import):
                modules = [alias.name for alias in node.names]
            elif isinstance(node, ast.ImportFrom):
                if node.level:
                    package = parts[:-1]
                    base = package[:max(0, len(package) - (node.level - 1))]
                    module_parts = base + (
                        tuple(node.module.split('.')) if node.module else ()
                    )
                    modules = (
                        ['.'.join(module_parts)] if node.module
                        else ['.'.join(base + (alias.name,)) for alias in node.names]
                    )
                else:
                    modules = [node.module] if node.module else [
                        alias.name for alias in node.names
                    ]

            for module in modules:
                target = module.split('.', 1)[0]
                forbidden = (
                    area == 'core' and target in {'services', 'handlers'}
                ) or (
                    area == 'services' and target == 'handlers'
                )
                if forbidden:
                    problems.append(
                        f'{rel_path}:{node.lineno} — {area}/ imports {module}'
                    )
    return problems


def check_backend_dependency_direction(r):
    good_fixture = {
        'core/storage.py': 'from core.crypto import encrypt\n',
        'services/credentials.py': 'from core.storage import KEY_PATH\n',
        'services/sync/startup.py': 'from ..favorites import merge_favorites\n',
        'handlers/user_routes.py': 'from services.credentials import get_key\n',
    }
    bad_fixture = {
        'core/bad_services.py': 'from services.credentials import get_key\n',
        'core/bad_handlers.py': 'from handlers.auth_routes import auth_bp\n',
        'services/bad.py': 'from handlers.user_routes import user_bp\n',
        'services/sync/bad.py': 'from ...handlers import user_bp\n',
    }
    good_problems = _dependency_direction_problems(good_fixture)
    bad_problems = _dependency_direction_problems(bad_fixture)
    fixture_problems = []
    if good_problems:
        fixture_problems.append(f'верный граф отклонён: {good_problems}')
    if len(bad_problems) != 4:
        fixture_problems.append(f'ошибочный граф дал {len(bad_problems)} нарушений: {bad_problems}')
    r.check('ловец направления backend-зависимостей (фикстуры)', fixture_problems)

    files = {
        path.relative_to(ROOT).as_posix(): read(path)
        for path in project_files('*.py')
        if path.relative_to(ROOT).parts[0] in {'core', 'services'}
    }
    r.check(
        'core/services: направление зависимостей',
        _dependency_direction_problems(files),
    )


def check_services(r):
    """CH-008: маршруты — только HTTP, правила и хранилище — в services/."""
    check_backend_dependency_direction(r)
    problems = []
    mutators = ('open(', 'json.dump', 'os.remove', 'os.listdir', 'os.makedirs',
                'file.save(', 'shutil.')
    routes = project_files('*_routes.py')
    for path in routes:
        text = read(path)
        for lineno, line in enumerate(text.splitlines(), 1):
            code = line.split('#', 1)[0]
            for token in mutators:
                if token in code:
                    problems.append(f'{where(path, lineno)} — {token}: '
                                    'работа с файлами должна быть в services/')
    r.check(f'маршруты ({len(routes)} файлов) не трогают файлы напрямую', problems)

    try:
        from services import favorites, puzzles, safe_screen
        from services.errors import ApiError
    except BaseException as exc:                    # noqa: BLE001
        r.check('сервисы импортируются', [exception_place(exc)])
        return
    r.check('сервисы импортируются', [])

    # Правила избранного без HTTP и диска.
    problems = []
    local = [{'id': '2', 'change': 9}, {'id': '3', 'change': 1}]
    remote = [{'id': '1', 'change': 5}, {'id': '2', 'change': 5}]
    merged = favorites.merge_favorites(local, remote)
    ids = sorted(str(item.get('id')) for item in merged)
    if ids != ['1', '2', '3']:
        problems.append(f'merge_favorites потерял записи: {ids}')
    winner = next((item for item in merged if str(item.get('id')) == '2'), {})
    if winner.get('change') != 9:
        problems.append('merge_favorites не взял локальную запись с более свежим change')
    if favorites.merge_favorites(local, None) != local:
        problems.append('merge_favorites без облака должен вернуть локальную копию')
    added = favorites.apply_action([], '7', 'add', 100)
    if added != [{'id': '7', 'change': 100, 'is_deleted': 0}]:
        problems.append(f'apply_action add из пустого списка: {added}')
    restored = favorites.apply_action(
        [{'id': '7', 'change': 1, 'is_deleted': 1}], '7', 'add', 100)
    if restored[0].get('is_deleted') != 0 or restored[0].get('change') != 100:
        problems.append(f'apply_action add для удалённой записи: {restored}')
    deleted = favorites.apply_action(
        [{'id': '7', 'change': 1, 'is_deleted': 0}], '9', 'delete', 100)
    expected_deleted = [
        {'id': '9', 'change': 100, 'is_deleted': 1},
        {'id': '7', 'change': 1, 'is_deleted': 0},
    ]
    if deleted != expected_deleted:
        problems.append(f'apply_action delete неизвестного id: {deleted}')
    r.check('правила избранного (слияние и отметка)', problems)

    # Правила пазлов: восстановление из корзины и ошибки.
    problems = []
    saved = {}
    source = [{'postId': '42', 'is_deleted': 1, 'change': 1, 'deleted_at': 5}]

    def keep_local(data):
        saved['local'] = data
        return True

    with patch.object(puzzles, 'load_puzzle_completed', lambda: [dict(source[0])]), \
            patch.object(puzzles, 'optimize_puzzles', lambda data: data), \
            patch.object(puzzles, 'save_puzzle_completed_optimized', keep_local), \
            patch.object(puzzles, 'save_remote_puzzles', lambda data: True):
        result = puzzles.set_puzzle_flag('restore', '42')
    restored_item = (saved.get('local') or [{}])[0]
    if restored_item.get('is_deleted') != 0 or 'deleted_at' in restored_item:
        problems.append(f'restore не вернул запись из корзины: {restored_item}')
    if result.get('remaining') != 1:
        problems.append(f'restore вернул remaining={result.get("remaining")}, ждали 1')
    try:
        with patch.object(puzzles, 'load_puzzle_completed', lambda: []):
            puzzles.set_puzzle_flag('delete', 'missing')
        problems.append('удаление неизвестного пазла не дало ошибку')
    except ApiError as exc:
        if exc.status != 404:
            problems.append(f'удаление неизвестного пазла: статус {exc.status}, ждали 404')
    r.check('правила пазлов (корзина и ошибки)', problems)

    # Safe Screen: запрет опасных расширений.
    problems = []
    from werkzeug.datastructures import FileStorage
    bad = FileStorage(stream=io.BytesIO(b'<script>'), filename='evil.html')
    try:
        safe_screen.save_upload(bad)
        problems.append('загрузка .html не отклонена')
    except ApiError as exc:
        if exc.status != 400:
            problems.append(f'загрузка .html: статус {exc.status}, ждали 400')
    if (safe_screen.file_type_for('clip.MP4') != 'video'
            or safe_screen.file_type_for('cat.png') != 'image'):
        problems.append('file_type_for неверно определяет тип')
    r.check('safe screen: расширения и тип', problems)

    # Инъекция сбоя: ошибки хранилища превращаются в JSON, а не в HTML.
    import server as server_module
    original = server_module.auth_session_ok
    problems = []

    def boom(_data):
        raise RuntimeError('disk full')

    try:
        server_module.auth_session_ok = lambda: True
        with server_module.app.test_client() as client, \
                patch('services.errors.traceback.print_exc', lambda: None):
            with patch.object(favorites, 'save_my_favorites_optimized',
                              lambda data: False), \
                    patch.object(favorites, 'save_remote_favorites', lambda data: True), \
                    patch.object(favorites, 'load_my_favorites', lambda: []):
                resp = client.post('/api/my-favorites',
                                   json={'postId': '1', 'action': 'add'})
                body = resp.get_json(silent=True) or {}
                if (resp.status_code != 500 or body.get('ok') is not False
                        or body.get('error') != 'favorites_not_saved'):
                    problems.append(f'сбой сохранения избранного: {resp.status_code} {body}')
            with patch.object(favorites, 'save_my_favorites_optimized', boom), \
                    patch.object(favorites, 'load_my_favorites', lambda: []):
                resp = client.post('/api/my-favorites',
                                   json={'postId': '1', 'action': 'add'})
                body = resp.get_json(silent=True) or {}
                if resp.status_code != 500 or body.get('error') != 'internal_error':
                    problems.append(f'непредвиденный сбой: {resp.status_code} {body}')
            with patch.object(puzzles, 'save_puzzle_completed_optimized',
                              lambda data: False), \
                    patch.object(puzzles, 'load_puzzle_completed', lambda: []), \
                    patch.object(puzzles, 'optimize_puzzles', lambda data: data), \
                    patch.object(puzzles, 'save_remote_puzzles', lambda data: True):
                resp = client.post('/api/puzzle-completed', json={'puzzles': []})
                body = resp.get_json(silent=True) or {}
                if (resp.status_code != 500 or body.get('ok') is not False
                        or body.get('error') != 'puzzles_not_saved'):
                    problems.append(f'сбой сохранения пазлов: {resp.status_code} {body}')
            resp = client.post('/api/my-favorites', json={})
            body = resp.get_json(silent=True) or {}
            if (resp.status_code != 400
                    or body.get('error') != 'Missing postId or action'):
                problems.append(f'запрос без postId: {resp.status_code} {body}')
    except Exception as exc:                        # noqa: BLE001
        problems.append(exception_place(exc))
    finally:
        server_module.auth_session_ok = original
    r.check('сбой хранилища → JSON-ошибка, а не HTML', problems)

    # Настройки не должны откатываться после перезагрузки страницы:
    # правки помечаются флагом, pagehide отправляет их на сервер, мёртвые
    # ключи не синхронизируются, а настройки игры живут под именами r34_.
    problems = []
    sync_path = FRONTEND_SRC / 'shared' / 'services' / 'serverSync.ts'
    sync_text = read(sync_path)
    for token, hint in (
            ("'pagehide'", 'нет отправки правок при закрытии страницы'),
            ('r34_settings_dirty', 'нет флага несохранённых правок'),
            ("'r34_style_before'", 'мёртвый ключ снова синхронизируется'),
            ("'r34_r34_'", 'двойные ключи снова синхронизируются'),
            ('SETTINGS_SAVE_DELAY = 250', 'задержка сохранения не короткая')):
        if token not in sync_text:
            problems.append(f'{rel(sync_path)} — {hint}')
    choice_path = FRONTEND_SRC / 'features' / 'games' / 'gameChoiceModal.ts'
    if "localStorage.setItem('r34_relay_key'" not in read(choice_path):
        problems.append(f'{rel(choice_path)} — ключ TURN-релея не в r34_relay_key')
    for path in JS_FILES:
        text = read(path)
        for key in ('gameMeteredKey', 'hlMeteredKey', 'puzzleTrayCols'):
            if f"localStorage.setItem('{key}'" in text:
                problems.append(f'{rel(path)} — запись в старый ключ {key}')
    puzzle_dom_path = FRONTEND_SRC / 'features' / 'games' / 'puzzle' / 'puzzleDom.ts'
    if "localStorage.setItem('r34_tray_cols'" not in read(puzzle_dom_path):
        problems.append(f'{rel(puzzle_dom_path)} — колонки лотка не в r34_tray_cols')
    lang_settings_path = FRONTEND_SRC / 'features' / 'settings' / 'languageSettings.ts'
    if "removeItem('r34_tags_only_on_hover')" in read(lang_settings_path):
        problems.append(f'{rel(lang_settings_path)} — настройка тегов при наведении '
                        'снова удаляется')
    sys_settings_path = FRONTEND_SRC / 'features' / 'settings' / 'systemSettings.ts'
    if "utils/toast'" not in read(sys_settings_path):
        problems.append(f'{rel(sys_settings_path)} — нет импорта showToast')
    storage_text = read(ROOT / 'core' / 'storage.py')
    if 'os.replace(' not in storage_text:
        problems.append('core/storage.py — запись settings.json не атомарна')
    r.check('настройки: правки не теряются и ключи синхронизируются', problems)

    problems = []
    try:
        from core import storage
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / 'settings.json'
            with patch.object(storage, 'SETTINGS_FILE', str(target)):
                written = storage.save_settings({
                    'r34_theme_accent': 'gold',
                    'r34_r34_tagcnt_x': '{"count": 1}',
                    'r34_style_before': '[]',
                    'r34_settings_dirty': '1',
                    'legacy_key': '1'
                })
                loaded = storage.load_settings()
                if not written:
                    problems.append('save_settings вернул False')
                if loaded != {'r34_theme_accent': 'gold'}:
                    problems.append(f'после записи и чтения: {loaded}')
                json.loads(target.read_text(encoding='utf-8'))
                if list(Path(tmp).glob('*.tmp')):
                    problems.append('остался временный файл .tmp')
    except Exception as exc:                        # noqa: BLE001
        problems.append(exception_place(exc))
    r.check('настройки: сервер хранит только нужные ключи', problems)

    check_settings_sync(r)

    # Android host разделён на компоненты; MainActivity только собирает их.
    problems = []
    java_dir = (ROOT / 'android' / 'app' / 'src' / 'main' / 'java'
                / 'ru' / 'rule34' / 'gallery')
    roles = ['MainActivity.java', 'AssetSync.java', 'AppServer.java',
             'LanguagePrompt.java', 'FullscreenController.java',
             'MediaDownloads.java', 'UpdateManager.java', 'WebViewHost.java',
             'ClipboardBridge.java']
    for name in roles:
        if not (java_dir / name).is_file():
            problems.append(f'{rel(java_dir / name)} — файла нет')
    activity = java_dir / 'MainActivity.java'
    if activity.is_file():
        owned_elsewhere = {
            'DownloadManager': 'скачивание — в MediaDownloads',
            'FileOutputStream': 'файлы — в AssetSync',
            'Python.getInstance': 'сервер — в AppServer',
            'WindowInsetsController': 'полный экран — в FullscreenController',
            'getPackageArchiveInfo': 'обновления — в UpdateManager',
            'WebChromeClient': 'WebView — в WebViewHost',
        }
        for lineno, line in enumerate(read(activity).splitlines(), 1):
            code = line.split('//', 1)[0]
            for token, hint in owned_elsewhere.items():
                if token in code:
                    problems.append(f'{where(activity, lineno)} — {token}: {hint}')
    r.check('Android host разделён (MainActivity только собирает части)', problems)


INLINE_BASELINE_FILE = ROOT / 'docs' / 'architecture' / 'INLINE_BASELINE.json'
INLINE_ATTR_RE = re.compile(r'''style\s*=\s*\\?["']''')
INLINE_ASSIGN_RE = re.compile(r'''\.style\.[A-Za-z]+\s*=\s*[^=]''')


def inline_counts():
    """Счётчики inline-стилей и !important по файлам проекта."""
    data = {'html_inline': {}, 'js_inline_attrs': {},
            'js_style_assign': {}, 'css_important': {}}
    for path in project_files('*.html'):
        n = len(INLINE_ATTR_RE.findall(read(path)))
        if n:
            data['html_inline'][path.relative_to(ROOT).as_posix()] = n
    for path in JS_FILES:
        text = read(path)
        n_attr = len(INLINE_ATTR_RE.findall(text))
        n_assign = len(INLINE_ASSIGN_RE.findall(text))
        if n_attr:
            data['js_inline_attrs'][path.relative_to(ROOT).as_posix()] = n_attr
        if n_assign:
            data['js_style_assign'][path.relative_to(ROOT).as_posix()] = n_assign
    for path in CSS_FILES:
        n = read(path).count('!important')
        if n:
            data['css_important'][path.relative_to(ROOT).as_posix()] = n
    return data


def check_inline(r):
    """CH-010: inline-стили и !important не растут (CHANGE_REGISTER)."""
    if not INLINE_BASELINE_FILE.is_file():
        r.skip(f'базовая линия inline-стилей отсутствует ({rel(INLINE_BASELINE_FILE)})')
    else:
        try:
            baseline = json.loads(read(INLINE_BASELINE_FILE))
        except Exception as exc:                    # noqa: BLE001
            r.check('базовая линия inline-стилей читается',
                    [f'{rel(INLINE_BASELINE_FILE)} — {exc}'])
            return
        r.check('базовая линия inline-стилей читается', [])

        current = inline_counts()
        labels = {
            'html_inline': 'атрибут style в HTML',
            'js_inline_attrs': 'style в строках HTML из JS',
            'js_style_assign': 'присваивание .style.* в JS',
            'css_important': '!important в CSS',
        }
        for key, label in labels.items():
            allowed = baseline.get(key, {})
            problems = []
            for path, count in sorted(current.get(key, {}).items()):
                limit = allowed.get(path, 0)
                if count > limit:
                    problems.append(f'{path}: {count}, было не больше {limit} — '
                                    f'новый {label}. Перенесите в CSS-класс')
            r.check(f'{label}: не больше базовой линии', problems)

    # Самопроверка счётчика: пример с inline-стилем и без него.
    sample = '<div style="color: red">x</div>'
    if len(INLINE_ATTR_RE.findall(sample)) != 1:
        r.check('ловец inline-стилей (фикстура)', ['счётчик не видит style="…"'])
    elif INLINE_ATTR_RE.findall('<div class="ok">x</div>'):
        r.check('ловец inline-стилей (фикстура)', ['счётчик ругается на class'])
    else:
        r.check('ловец inline-стилей (фикстура)', [])

    # Страница входа: без inline-стилей и модификатор поля пароля сильнее
    # базового правила (иначе padding-right снова станет 16px).
    login_html = ROOT / 'R34' / 'login.html'
    login_page = FRONTEND_SRC / 'pages' / 'LoginPage.tsx'
    login_css = FRONTEND_SRC / 'styles' / 'login.css'
    problems = []
    if login_html.is_file() and INLINE_ATTR_RE.findall(read(login_html)):
        problems.append(f'{rel(login_html)} — остались inline-стили')
    if login_page.is_file() and INLINE_ATTR_RE.findall(read(login_page)):
        problems.append(f'{rel(login_page)} — остались inline-стили')
    if login_css.is_file():
        if '.login-input.login-input--password' not in read(login_css):
            problems.append(f'{rel(login_css)} — нет правила '
                            '.login-input.login-input--password')
    r.check('login.html: без inline-стилей, модификатор пароля сильнее базового',
            problems)

    # Элемент с классом r34-hidden нельзя показать пустым inline-стилем:
    # style.display = '' только снимает inline-правило, класс остаётся.
    # Ловец проверяет прямые и переменные обращения getElementById(...).
    markup_sources = [R34 / 'index.html'] + [
        path for path in FRONTEND_FILES if path.suffix == '.tsx'
    ]
    hidden_ids = set()
    for src_path in markup_sources:
        if not src_path.is_file():
            continue
        for tag in re.findall(r'<[^>]*\b(?:class|className)="[^"]*\br34-hidden\b[^"]*"[^>]*>',
                              read(src_path)):
            idm = re.search(r'\bid="([^"]+)"', tag)
            if idm:
                hidden_ids.add(idm.group(1))
    if hidden_ids:
        problems = []
        for path in JS_FILES:
            text = read(path)
            for ident in sorted(hidden_ids):
                direct = re.search(
                    r"getElementById\(\s*['\"]" + re.escape(ident)
                    + r"['\"]\s*\)\s*\.style\.display\s*=\s*['\"]['\"]", text)
                if direct:
                    problems.append(
                        f'{rel(path)} — #{ident}: r34-hidden снимается '
                        'через classList.remove, а не style.display = \'\'')
                for var in re.findall(
                        r"(?:const|let|var)\s+(\w+)\s*=\s*document\.getElementById\(\s*['\"]"
                        + re.escape(ident) + r"['\"]\s*\)", text):
                    if re.search(rf'\b{re.escape(var)}\.style\.display\s*=\s*[\'"][\'"]',
                                 text):
                        problems.append(
                            f'{rel(path)} — #{ident} ({var}): r34-hidden снимается '
                            'через classList.remove, а не style.display = \'\'')
        r.check('r34-hidden: показать через classList, а не style.display',
                problems)

        def hidden_show(html_text, sources):
            ids = set()
            for tag in re.findall(r'<[^>]*\bclass="[^"]*\br34-hidden\b[^"]*"[^>]*>',
                                  html_text):
                idm = re.search(r'\bid="([^"]+)"', tag)
                if idm:
                    ids.add(idm.group(1))
            found = []
            for name, text in sources:
                for ident in sorted(ids):
                    if re.search(
                            r"getElementById\(\s*['\"]" + re.escape(ident)
                            + r"['\"]\s*\)\s*\.style\.display\s*=\s*['\"]['\"]",
                            text):
                        found.append(f'{name}:#{ident}')
                        continue
                    for var in re.findall(
                            r"(?:const|let|var)\s+(\w+)\s*=\s*document\.getElementById\(\s*['\"]"
                            + re.escape(ident) + r"['\"]\s*\)", text):
                        if re.search(rf'\b{re.escape(var)}\.style\.display\s*=\s*[\'"][\'"]',
                                     text):
                            found.append(f'{name}:#{ident}')
                            break
            return found

        bad_html = '<div id="row" class="settings-option r34-hidden"></div>'
        bad_js = ("const row = document.getElementById('row');\n"
                  "row.style.display = '';\n")
        good_js = ("const row = document.getElementById('row');\n"
                   "row.classList.remove('r34-hidden');\n")
        clean_js = ("const box = document.getElementById('box');\n"
                    "box.style.display = '';\n")
        if (hidden_show(bad_html, [('bad.js', bad_js)])
                != ['bad.js:#row']):
            r.check('ловец r34-hidden (фикстура)',
                    ['не видит показ через style.display'])
        elif hidden_show(bad_html, [('good.js', good_js)]):
            r.check('ловец r34-hidden (фикстура)',
                    ['ругается на classList.remove'])
        elif hidden_show('<div id="box"></div>', [('clean.js', clean_js)]):
            r.check('ловец r34-hidden (фикстура)',
                    ['ругается на элемент без r34-hidden'])
        else:
            r.check('ловец r34-hidden (фикстура)', [])

    # Кольцо скачивания живёт в body, поэтому состояния должны вешаться на
    # сам SVG (.r34-dl-ring.is-...), а не на кнопку через селектор-потомок.
    def ring_state_problems(css_text, js_text):
        found = []
        if re.search(r'\.r34-dl-btn\.is-[a-z-]+\s+\.r34-dl-ring-bar', css_text):
            found.append('CSS: состояние кольца привязано к .r34-dl-btn, '
                         'а SVG в body — селектор не сработает')
        if 'ring.svg.classList.add(state)' not in js_text:
            found.append('JS: классы состояния не переносятся на SVG кольца')
        return found

    dl_css = FRONTEND_SRC / 'styles' / 'features' / 'gallery' / 'downloadButton.css'
    dl_js = FRONTEND_SRC / 'shared' / 'utils' / 'mediaDownload.ts'
    if dl_css.is_file() and dl_js.is_file():
        r.check('кольцо скачивания: состояния на SVG (класс r34-dl-ring)',
                ring_state_problems(read(dl_css), read(dl_js)))

        bad_css = '.r34-dl-btn.is-preparing .r34-dl-ring-bar { animation: x; }'
        bad_js = "btn.classList.add('is-preparing');"
        good_css = '.r34-dl-ring.is-preparing .r34-dl-ring-bar { animation: x; }'
        good_js = 'ring.svg.classList.add(state);'
        fixture_problems = []
        if not ring_state_problems(bad_css, bad_js):
            fixture_problems.append('не видит селектор через .r34-dl-btn')
        if ring_state_problems(good_css, good_js):
            fixture_problems.append('ругается на верный код')
        r.check('ловец кольца скачивания (фикстура)', fixture_problems)


def check_assets(r):
    # Страниц может стать больше: проверяем каждую, а не только главную.
    problems, refs = [], 0
    for page in PAGES:
        for lineno, line in numbered(page):
            for ref in re.findall(r'(?:href|src)="([^"]+)"', line):
                if not ref.lstrip('/').startswith('static/') \
                        and '/static/' not in ref:
                    continue
                refs += 1
                if not resolve_ref(page, ref).exists():
                    problems.append(f'{where(page, lineno)} — {ref} не существует: '
                                    'файла нет ни рядом со страницей, ни в R34')
    r.check(f'{refs} ссылок на статику со страниц', problems)

    problems, total = [], 0
    for page in PAGES:
        ids = {}
        for lineno, line in numbered(page):
            for ident in re.findall(r'\bid="([^"]+)"', line):
                ids.setdefault(ident, []).append(lineno)
        total += len(ids)
        for ident, lines in ids.items():
            if len(lines) > 1:
                problems.append(f'{where(page, lines[0])} — id="{ident}" '
                                f'встречается {len(lines)} раза '
                                f'(строки {", ".join(map(str, lines))})')
    r.check(f'{total} id уникальны на своих страницах', problems)

    problems = []
    for page in PAGES:
        problems += html_tag_problems(page)
    r.check(f'разметка {len(PAGES)} страниц сходится', problems)

    styles = CSS_FILES
    problems = []
    for path in styles:
        stack = []
        # Комментарии снимаем целиком по файлу: блочный комментарий тянется
        # несколько строк и может содержать скобки (в fullscreen.css так
        # объясняется правило «[hidden] { display: none }»), а построчный
        # разбор такой комментарий не распознаёт.
        markup = css_without_comments(read(path))
        for lineno, line in enumerate(markup.splitlines(), 1):
            for char in line:
                if char == '{':
                    stack.append(lineno)
                elif char == '}':
                    if not stack:
                        problems.append(f'{where(path, lineno)} — лишняя «}}»')
                        break
                    stack.pop()
        if stack:
            problems.append(f'{where(path, stack[0])} — не закрыт блок «{{»')
    r.check(f'скобки в {len(styles)} CSS', problems)

    # Переменная без определения и без fallback молча игнорируется браузером.
    defined, reads = css_variables()
    outside = css_mentioned({name for name, *_ in reads})
    problems = [f'{where(path, lineno)} — var({name}) нигде не определена и без '
                'запасного значения: свойство будет проигнорировано'
                for name, path, lineno, fallback in reads
                if name not in defined and not fallback and name not in outside]
    r.check(f'переменные CSS: {len(reads)} использований', problems)

    problems, refs = [], 0
    for path in CSS_FILES:
        text = css_no_comments(read(path))
        for match in CSS_URL_RE.finditer(text):
            ref = match.group(1).strip().strip('\'"')
            if not ref or ref.startswith(('data:', 'http:', 'https:', '//', '#')):
                continue
            refs += 1
            if not css_ref_exists(path, ref):
                problems.append(f'{where(path, line_of(text, match.start()))} — '
                                f'url({ref}): файла нет')
        for match in CSS_IMPORT_RE.finditer(text):
            ref = match.group(2)
            refs += 1
            if not css_ref_exists(path, ref):
                problems.append(f'{where(path, line_of(text, match.start()))} — '
                                f'@import {ref}: файла нет')
    r.check(f'{refs} ссылок из CSS на файлы', problems)

    lobby = next((path for path in CSS_FILES if path.name == 'lobby.css'), None)
    problems = []
    if lobby:
        text = css_no_comments(read(lobby))
        for match in re.finditer(r'\.(?:guess(?:-[\w-]+)?)(?:\b|[.{:#])', text):
            problems.append(f'{where(lobby, line_of(text, match.start()))} — '
                            'Higher/Lower style остался в общем lobby.css')
    r.check('CSS-домены игр разделены', problems)

    puzzle_library = next((path for path in CSS_FILES
                           if path.name == 'puzzleLibrary.css'), None)
    ui = next((path for path in CSS_FILES if path.name == 'ui.css'), None)
    problems = []
    if puzzle_library is None:
        problems.append('нет R34/static/css/features/puzzle/puzzleLibrary.css')
    else:
        text = css_no_comments(read(puzzle_library))
        for prefix in ('puzzle-lib-', 'puzzle-stats-', 'puzzle-lightbox-',
                       'puzzle-loading-', 'puzzle-completed-'):
            if prefix not in text:
                problems.append(f'{where(puzzle_library, 1)} — нет стилей {prefix}')
    if ui:
        text = css_no_comments(read(ui))
        for match in re.finditer(
                r'\.(?:puzzle-lib|puzzle-stats|puzzle-lightbox|'
                r'puzzle-loading|puzzle-completed)-[\w-]*', text):
            problems.append(f'{where(ui, line_of(text, match.start()))} — '
                            'стили библиотеки пазлов должны жить в feature-модуле')
    r.check('CSS ownership: puzzle library feature', problems)

    game_choice = next((path for path in CSS_FILES
                        if path.name == 'gameChoice.css'), None)
    problems = []
    if game_choice is None:
        problems.append('нет R34/static/css/features/games/gameChoice.css')
    else:
        text = css_no_comments(read(game_choice))
        for required in ('.game-choice-modal-overlay', '.game-choice-btn',
                         '@keyframes r34-game-choice-slideUp'):
            if required not in text:
                problems.append(f'{where(game_choice, 1)} — нет {required}')
    if ui:
        text = css_no_comments(read(ui))
        for match in re.finditer(r'\.game-choice-[\w-]*', text):
            problems.append(f'{where(ui, line_of(text, match.start()))} — '
                            'стили выбора игры должны жить в feature-модуле')
    r.check('CSS ownership: game choice feature', problems)

    puzzle_css_files = {
        'games/shell': ('.game-card.gm-modal-shell', '.gm-modes', '.gm-nickbar',
                        '.gm-lobby', '.gm-player-count', '.gm-sync-title',
                        '.gm-rejoin', '.gm-modal-header', '@media (max-width: 720px)'),
        'puzzleSetup.css': ('.pz-disabled', '.pz-svg-defs', '.pz-mode-loading'),
        'puzzleLobby.css': ('.pz-preview', '.pz-id-pill', '.pz-tools'),
        'puzzleOnline.css': ('.pz-ready-btn.is-ready', '.pz-emotes', '.pz-hud', '.pz-resume'),
        'puzzle.css': ('.pz-preview', '.pz-tools', '.pz-id-pill'),
        'puzzleResults.css': ('.pz-over-title', '.pz-over-list'),
        'puzzleHud.css': ('.puzzle-loader-spinner', '.puzzle-tray',
                          '.puzzle-hud-id-badge',
                          '@keyframes puzzle-progress-shine'),
    }
    problems = []
    for filename, required in puzzle_css_files.items():
        if filename == 'games/shell':
            shell_dir = FRONTEND_SRC / 'styles' / 'features' / 'games' / 'shell'
            targets = [
                shell_dir / name for name in (
                    'shell-layout.css', 'mode-menu.css', 'room-setup.css',
                    'room-lobby.css', 'sync-and-rejoin.css', 'responsive.css',
                )
            ]
        else:
            target = next((path for path in CSS_FILES if path.name == filename), None)
            targets = [target] if target is not None else []
        missing = [path for path in targets if not path.is_file()]
        if not targets:
            problems.append(f'нет CSS-модуля {filename}')
            continue
        if missing:
            problems.append(f'нет CSS-модуля {rel(missing[0])}')
            continue
        target = targets[0]
        text = css_no_comments('\n'.join(read(path) for path in targets))
        for selector in required:
            if selector not in text:
                problems.append(f'{where(target, 1)} — нет {selector}')
    guess_styles_dir = FRONTEND_SRC / 'styles' / 'features' / 'guess'
    guess_styles = sorted(guess_styles_dir.glob('*.css'))
    if not guess_styles:
        problems.append(f'нет CSS-модулей {rel(guess_styles_dir)}')
    guess_shell_targets = [
        FRONTEND_SRC / 'features' / 'games' / 'guess' / 'guessUI.ts',
        FRONTEND_SRC / 'features' / 'games' / 'guess' / 'guessOnlineUI.ts',
        *guess_styles,
    ]
    for target in guess_shell_targets:
        if not target.is_file():
            continue
        text = read(target)
        for match in re.finditer(r'\bpz-[a-zA-Z0-9_-]+|\bpzShellFadeIn\b', text):
            problems.append(f'{where(target, line_of(text, match.start()))} — '
                            'Guess must use shared gm-* game shell instead of pz-*')
    if lobby:
        text = css_no_comments(read(lobby))
        for match in re.finditer(r'\.(?:gm|pz|puzzle)-[\w-]*', text):
            problems.append(f'{where(lobby, line_of(text, match.start()))} — '
                            'Game shell/Puzzle styles must live in their feature modules')
    if ui:
        text = css_no_comments(read(ui))
        for match in re.finditer(r'\.(?:gm|pz|puzzle)-[\w-]*', text):
            problems.append(f'{where(ui, line_of(text, match.start()))} — '
                            'Game shell/Puzzle styles must live in their feature modules')
    r.check('CSS ownership: Puzzle lobby features', problems)

    tutorial = next((path for path in CSS_FILES
                     if path.name == 'tutorial.css'), None)
    problems = []
    if tutorial is None:
        problems.append('нет R34/static/css/features/tutorial/tutorial.css')
    else:
        text = css_no_comments(read(tutorial))
        for required in ('.tutorial-badge-btn', '.tutorial-modal-card',
                         '.tutorial-ack-btn'):
            if required not in text:
                problems.append(f'{where(tutorial, 1)} — нет {required}')
    if ui:
        text = css_no_comments(read(ui))
        for match in re.finditer(r'\.tutorial-[\w-]*', text):
            problems.append(f'{where(ui, line_of(text, match.start()))} — '
                            'tutorial styles must live in their feature module')
    r.check('CSS ownership: tutorial feature', problems)

    settings_preview = next((path for path in CSS_FILES
                             if path.name == 'settingsPreview.css'), None)
    problems = []
    if settings_preview is None:
        problems.append('нет R34/static/css/features/settings/settingsPreview.css')
    else:
        text = css_no_comments(read(settings_preview))
        for required in ('.preview-wrapper', '.mock-browser-frame',
                         '.mobile-preview-toggle-btn', '#appearancePreviewCol'):
            if required not in text:
                problems.append(f'{where(settings_preview, 1)} — нет {required}')
    if ui:
        text = css_no_comments(read(ui))
        for match in re.finditer(r'\.(?:preview|mock|mobile-preview)-[\w-]*|'
                                 r'#appearancePreviewCol', text):
            problems.append(f'{where(ui, line_of(text, match.start()))} — '
                            'appearance preview styles must live in their feature module')
    r.check('CSS ownership: settings preview feature', problems)

    safe_screen = next((path for path in CSS_FILES
                        if path.name == 'safeScreen.css'), None)
    problems = []
    if safe_screen is None:
        problems.append('нет R34/static/css/features/safeScreen/safeScreen.css')
    else:
        text = css_no_comments(read(safe_screen))
        for required in ('.safe-screen-overlay', '.safe-screen-settings-wrapper',
                         '.safe-screen-file-list', '@keyframes safeScreenToastIn'):
            if required not in text:
                problems.append(f'{where(safe_screen, 1)} — нет {required}')
    if ui:
        text = css_no_comments(read(ui))
        for match in re.finditer(r'\.safe-screen-[\w-]*|#safeScreen\w*', text):
            problems.append(f'{where(ui, line_of(text, match.start()))} — '
                            'Safe Screen styles must live in their feature module')
    r.check('CSS ownership: Safe Screen feature', problems)

    modal_components = {
        'confirmModal.css': ('.confirm-modal.open', '.confirm-modal-confirm'),
        'instructionModal.css': ('.instr-modal-overlay', '.instr-modal-ok-btn'),
    }
    styles_index_text = read(STYLES_INDEX) if STYLES_INDEX.is_file() else ''
    problems = []
    for filename, required in modal_components.items():
        component = next((path for path in CSS_FILES if path.name == filename), None)
        if component is None:
            problems.append(f'нет frontend/src/styles/components/{filename}')
            continue
        text = css_no_comments(read(component))
        for selector in required:
            if selector not in text:
                problems.append(f'{where(component, 1)} — нет {selector}')
        if f'components/{filename}' not in styles_index_text:
            problems.append(f'{rel(STYLES_INDEX)} — не подключён {filename}')
    if ui:
        text = css_no_comments(read(ui))
        for match in re.finditer(r'\.(?:confirm-modal|instr-modal)[\w-]*', text):
            problems.append(f'{where(ui, line_of(text, match.start()))} — '
                            'modal component styles must live in css/components')
    r.check('CSS ownership: shared modal components', problems)

    media_metadata = next((path for path in CSS_FILES
                           if path.name == 'mediaMetadata.css'), None)
    gallery = next((path for path in CSS_FILES if path.name == 'gallery.css'), None)
    fullscreen = next((path for path in CSS_FILES if path.name == 'fullscreen.css'), None)
    problems = []
    if media_metadata is None:
        problems.append('нет R34/static/css/components/mediaMetadata.css')
    else:
        text = css_no_comments(read(media_metadata))
        for required in ('.media-meta', '.like-btn', '.media-id-badge',
                         '.fullscreen-info-body .media-meta',
                         '.r34-grid-inspector-body .media-meta',
                         '@keyframes likePulse', '@keyframes likeGlow'):
            if required not in text:
                problems.append(f'{where(media_metadata, 1)} — нет {required}')
        if 'components/mediaMetadata.css' not in styles_index_text:
            problems.append(f'{rel(STYLES_INDEX)} — не подключён mediaMetadata.css')
    for source in (gallery, fullscreen):
        if source is None:
            problems.append('не найден gallery.css или fullscreen.css')
            continue
        text = css_no_comments(read(source))
        pattern = (r'\.(?:media-meta|media-dimensions|media-likes|like-btn|'
                   r'like-count|media-id-badge|media-date-badge)[\w-]*')
        for match in re.finditer(pattern, text):
            problems.append(f'{where(source, line_of(text, match.start()))} — '
                            'media metadata styles must live in the component module')
    r.check('CSS ownership: shared media metadata component', problems)

    fullscreen_info = next((path for path in CSS_FILES
                            if path.name == 'fullscreenInfo.css'), None)
    problems = []
    if fullscreen_info is None:
        problems.append('нет R34/static/css/components/fullscreenInfo.css')
    else:
        text = css_no_comments(read(fullscreen_info))
        for required in ('.fullscreen-info-toggle-btn', '.fullscreen-info-drawer',
                         '.fullscreen-info-body', '.fullscreen-info-backdrop',
                         ':has(.fullscreen-info-drawer.open)'):
            if required not in text:
                problems.append(f'{where(fullscreen_info, 1)} — нет {required}')
        if 'components/fullscreenInfo.css' not in styles_index_text:
            problems.append(f'{rel(STYLES_INDEX)} — не подключён fullscreenInfo.css')
    if fullscreen:
        text = css_no_comments(read(fullscreen))
        for match in re.finditer(r'\.fullscreen-info-[\w-]*|'
                                 r':has\(\.fullscreen-info-drawer\.open\)', text):
            problems.append(f'{where(fullscreen, line_of(text, match.start()))} — '
                            'fullscreen info styles must live in its component module')
    r.check('CSS ownership: fullscreen info component', problems)

    media_details = next((path for path in CSS_FILES
                          if path.name == 'mediaDetails.css'), None)
    gallery = next((path for path in CSS_FILES if path.name == 'gallery.css'), None)
    problems = []
    if media_details is None:
        problems.append('нет R34/static/css/components/mediaDetails.css')
    else:
        text = css_no_comments(read(media_details))
        for required in ('.media-details-drawer {',
                         '.media-details-drawer[hidden]',
                         '.media-details-drawer-card',
                         '.media-extra-info'):
            if required not in text:
                problems.append(f'{where(media_details, 1)} — нет {required}')
        if 'components/mediaDetails.css' not in styles_index_text:
            problems.append(f'{rel(STYLES_INDEX)} — не подключён mediaDetails.css')
    if gallery:
        text = css_no_comments(read(gallery))
        for selector in ('.media-details-drawer {',
                         '.media-details-drawer[hidden]',
                         '.media-details-drawer.is-open',
                         '.media-details-drawer-card {'):
            if selector in text:
                problems.append(f'{where(gallery, line_of(text, text.index(selector)))} — '
                                'media details panel base styles must live in its component module')
    r.check('CSS ownership: media details panel', problems)

    gallery_inspector = next((path for path in CSS_FILES
                              if path.name == 'galleryInspector.css'), None)
    gallery = next((path for path in CSS_FILES if path.name == 'gallery.css'), None)
    problems = []
    if gallery_inspector is None:
        problems.append('нет R34/static/css/features/gallery/galleryInspector.css')
    else:
        text = css_no_comments(read(gallery_inspector))
        for required in ('.r34-grid-inspector-backdrop {',
                         '.r34-grid-inspector {',
                         '.r34-grid-inspector[hidden]',
                         '.r34-grid-inspector.is-open',
                         '.r34-grid-inspector-handle',
                         '.r34-grid-inspector-header',
                         '.r34-grid-inspector-body {'):
            if required not in text:
                problems.append(f'{where(gallery_inspector, 1)} — нет {required}')
        if 'features/gallery/galleryInspector.css' not in styles_index_text:
            problems.append(f'{rel(STYLES_INDEX)} — не подключён galleryInspector.css')
    if gallery:
        text = css_no_comments(read(gallery))
        for selector in ('.r34-grid-inspector-backdrop {',
                         '.r34-grid-inspector {',
                         '.r34-grid-inspector[hidden]',
                         '.r34-grid-inspector.is-open',
                         '.r34-grid-inspector-header {',
                         '.r34-grid-inspector-body {'):
            if selector in text:
                problems.append(f'{where(gallery, line_of(text, text.index(selector)))} — '
                                'gallery inspector shell styles must live in its feature module')
    r.check('CSS ownership: gallery inspector feature', problems)

    controls = next((path for path in CSS_FILES if path.name == 'controls.css'), None)
    gallery = next((path for path in CSS_FILES if path.name == 'gallery.css'), None)
    problems = []
    if controls is None:
        problems.append('нет R34/static/css/controls.css')
    else:
        text = css_no_comments(read(controls))
        for required in ('.sound-control-wrapper {',
                         '.sound-volume-slider-container {',
                         '.sound-volume-slider {',
                         '.sound-toggle-btn {'):
            if required not in text:
                problems.append(f'{where(controls, 1)} — нет {required}')
        if './controls.css' not in styles_index_text:
            problems.append(f'{rel(STYLES_INDEX)} — не подключён controls.css')
    if gallery:
        text = css_no_comments(read(gallery))
        pattern = (r'(?m)^\\.sound-control-wrapper\\s*\\{|'
                   r'^\\.sound-volume-slider-container\\s*\\{|'
                   r'^\\.sound-volume-slider\\s*\\{|'
                   r'^\\.sound-toggle-btn\\s*\\{')
        for match in re.finditer(pattern, text):
            problems.append(f'{where(gallery, line_of(text, match.start()))} — '
                            'base card sound-control styles must live in controls.css')
    r.check('CSS ownership: card sound controls', problems)

    media_source = next((path for path in CSS_FILES
                         if path.name == 'mediaSource.css'), None)
    gallery = next((path for path in CSS_FILES if path.name == 'gallery.css'), None)
    problems = []
    if media_source is None:
        problems.append('нет R34/static/css/components/mediaSource.css')
    else:
        text = css_no_comments(read(media_source))
        for required in ('.media-source-block {', '.r34-source-header {',
                         '.r34-source-link-btn {', '.r34-source-row {',
                         '.r34-source-icon-btn {', '@media (max-width: 520px)'):
            if required not in text:
                problems.append(f'{where(media_source, 1)} — нет {required}')
        if 'components/mediaSource.css' not in styles_index_text:
            problems.append(f'{rel(STYLES_INDEX)} — не подключён mediaSource.css')
    if gallery:
        text = css_no_comments(read(gallery))
        pattern = (r'(?m)^\\.media-source-block\\s*\\{|'
                   r'^\\.r34-source-header\\s*\\{|'
                   r'^\\.r34-source-link-btn\\s*\\{|'
                   r'^\\.r34-source-row\\s*\\{|'
                   r'^\\.r34-source-icon-btn\\s*\\{')
        for match in re.finditer(pattern, text):
            problems.append(f'{where(gallery, line_of(text, match.start()))} — '
                            'shared media source styles must live in mediaSource.css')
    r.check('CSS ownership: shared media source component', problems)

    gallery_card = next((path for path in CSS_FILES
                         if path.name == 'galleryCard.css'), None)
    gallery = next((path for path in CSS_FILES if path.name == 'gallery.css'), None)
    problems = []
    if gallery_card is None:
        problems.append('нет R34/static/css/features/gallery/galleryCard.css')
    else:
        text = css_no_comments(read(gallery_card))
        for required in ('.media-container {', '.media-container.media-unloaded',
                         '.media-placeholder-slot {', '.media-card-api-error {',
                         '.media-container.is-inspected {',
                         '.media-container.long-truncated {', '.gif-label {'):
            if required not in text:
                problems.append(f'{where(gallery_card, 1)} — нет {required}')
        if 'features/gallery/galleryCard.css' not in styles_index_text:
            problems.append(f'{rel(STYLES_INDEX)} — не подключён galleryCard.css')
    if gallery:
        text = css_no_comments(read(gallery))
        pattern = (r'(?m)^\\.media-container\\.media-unloaded\\s*\\{|'
                   r'^\\.media-placeholder-slot\\s*\\{|'
                   r'^\\.media-card-api-error\\s*\\{|'
                   r'^\\.media-container\\.is-inspected\\s*\\{|'
                   r'^\\.media-container\\.long-truncated\\s*\\{|'
                   r'^\\.gif-label\\s*\\{')
        for match in re.finditer(pattern, text):
            problems.append(f'{where(gallery, line_of(text, match.start()))} — '
                            'gallery card shell styles must live in galleryCard.css')
    r.check('CSS ownership: gallery card feature', problems)

    toast = next((path for path in CSS_FILES if path.name == 'toast.css'), None)
    ui = next((path for path in CSS_FILES if path.name == 'ui.css'), None)
    problems = []
    if toast is None:
        problems.append('нет R34/static/css/components/toast.css')
    else:
        text = css_no_comments(read(toast))
        for required in ('.r34-toast {', '.r34-toast.show', '.r34-toast-icon',
                         '.r34-toast-success', '.r34-toast-danger',
                         '.r34-toast-warning', '.r34-toast-info',
                         '@media (max-width: 600px)'):
            if required not in text:
                problems.append(f'{where(toast, 1)} — нет {required}')
        if 'components/toast.css' not in styles_index_text:
            problems.append(f'{rel(STYLES_INDEX)} — не подключён toast.css')
    if ui:
        text = css_no_comments(read(ui))
        for match in re.finditer(r'\.r34-toast(?:-[\w-]+)?(?:\.show)?', text):
            problems.append(f'{where(ui, line_of(text, match.start()))} — '
                            'shared toast styles must live in components/toast.css')
    r.check('CSS ownership: shared toast component', problems)

    settings_shell = next((path for path in CSS_FILES
                           if path.name == 'settingsShell.css'), None)
    ui = next((path for path in CSS_FILES if path.name == 'ui.css'), None)
    problems = []
    if settings_shell is None:
        problems.append('нет R34/static/css/features/settings/settingsShell.css')
    else:
        text = css_no_comments(read(settings_shell))
        for required in ('.settings-header-actions', '.settings-reset-btn',
                         '.settings-shell {', '.settings-tabs {',
                         '.settings-tab-btn', '.settings-tab-icon',
                         '.settings-tab-pane'):
            if required not in text:
                problems.append(f'{where(settings_shell, 1)} — нет {required}')
        if 'features/settings/settingsShell.css' not in styles_index_text:
            problems.append(f'{rel(STYLES_INDEX)} — не подключён settingsShell.css')
    if ui:
        text = css_no_comments(read(ui))
        for match in re.finditer(r'\.settings-(?:header-actions|reset-btn|shell|tabs|tab-btn|tab-icon|tab-pane)', text):
            problems.append(f'{where(ui, line_of(text, match.start()))} — '
                            'settings shell styles must live in settingsShell.css')
    r.check('CSS ownership: settings shell feature', problems)

    settings_rows = next((path for path in CSS_FILES
                          if path.name == 'settingsRows.css'), None)
    ui = next((path for path in CSS_FILES if path.name == 'ui.css'), None)
    problems = []
    if settings_rows is None:
        problems.append('нет R34/static/css/features/settings/settingsRows.css')
    else:
        text = css_no_comments(read(settings_rows))
        for required in ('.settings-section-title', '.settings-row',
                         '.settings-row-container', '.settings-status-msg',
                         '.settings-label-group', '.settings-value',
                         '.info-btn', '.info-help-box', '.settings-range',
                         '.input-mini-num'):
            if required not in text:
                problems.append(f'{where(settings_rows, 1)} — нет {required}')
        if 'features/settings/settingsRows.css' not in styles_index_text:
            problems.append(f'{rel(STYLES_INDEX)} — не подключён settingsRows.css')
    if ui:
        text = css_no_comments(read(ui))
        for match in re.finditer(r'(?m)^\.settings-(?:section-title|row|row-container|status-msg|label-group|value)\s*\{'
                                 r'|^\.info-(?:btn|help-box)\s*\{'
                                 r'|^\.settings-range\s*\{'
                                 r'|^\.input-mini-num\s*\{', text):
            problems.append(f'{where(ui, line_of(text, match.start()))} — '
                            'settings row/control styles must live in settingsRows.css')
    r.check('CSS ownership: settings rows feature', problems)

    settings_duration = next((path for path in CSS_FILES
                              if path.name == 'settingsDuration.css'), None)
    ui = next((path for path in CSS_FILES if path.name == 'ui.css'), None)
    problems = []
    if settings_duration is None:
        problems.append('нет R34/static/css/features/settings/settingsDuration.css')
    else:
        text = css_no_comments(read(settings_duration))
        for required in ('.settings-duration-container', '.duration-label-row',
                         '.duration-label-text', '.duration-preset-row',
                         '.duration-preset-btn', '.duration-preset-btn.active'):
            if required not in text:
                problems.append(f'{where(settings_duration, 1)} — нет {required}')
        if 'features/settings/settingsDuration.css' not in styles_index_text:
            problems.append(f'{rel(STYLES_INDEX)} — не подключён settingsDuration.css')
    if ui:
        text = css_no_comments(read(ui))
        for match in re.finditer(r'(?m)^\.settings-duration-container\s*\{'
                                 r'|^\.duration-(?:label-row|label-text|preset-row|preset-btn)', text):
            problems.append(f'{where(ui, line_of(text, match.start()))} — '
                            'settings duration styles must live in settingsDuration.css')
    r.check('CSS ownership: settings duration feature', problems)

    settings_optimization = next((path for path in CSS_FILES
                                  if path.name == 'settingsOptimization.css'), None)
    ui = next((path for path in CSS_FILES if path.name == 'ui.css'), None)
    problems = []
    if settings_optimization is None:
        problems.append('нет R34/static/css/features/settings/settingsOptimization.css')
    else:
        text = css_no_comments(read(settings_optimization))
        for required in ('.settings-col-header', '.cols-opt-badge',
                         '.settings-opt-note', '.warn-icon',
                         '.settings-logout-group', '.settings-logout-link'):
            if required not in text:
                problems.append(f'{where(settings_optimization, 1)} — нет {required}')
        if 'features/settings/settingsOptimization.css' not in styles_index_text:
            problems.append(f'{rel(STYLES_INDEX)} — не подключён settingsOptimization.css')
    if ui:
        text = css_no_comments(read(ui))
        for match in re.finditer(r'(?m)^\.settings-col-header\s*\{'
                                 r'|^\.cols-opt-badge\s*\{'
                                 r'|^\.settings-opt-note\s*\{'
                                 r'|^\.warn-icon\s*\{'
                                 r'|^\.settings-logout-(?:group|link)\s*\{', text):
            problems.append(f'{where(ui, line_of(text, match.start()))} — '
                            'settings optimization styles must live in settingsOptimization.css')
    r.check('CSS ownership: settings optimization feature', problems)

    settings_advanced = next((path for path in CSS_FILES
                              if path.name == 'settingsAdvanced.css'), None)
    ui = next((path for path in CSS_FILES if path.name == 'ui.css'), None)
    problems = []
    if settings_advanced is None:
        problems.append('нет R34/static/css/features/settings/settingsAdvanced.css')
    else:
        text = css_no_comments(read(settings_advanced))
        for required in ('.advanced-options-col', '.settings-option--divided',
                         '.settings-row--wrap', '.color-picker',
                         '.theme-color-dot', '.settings-perf-block',
                         '.info-btn--sync', '.sync-link'):
            if required not in text:
                problems.append(f'{where(settings_advanced, 1)} — нет {required}')
        if 'features/settings/settingsAdvanced.css' not in styles_index_text:
            problems.append(f'{rel(STYLES_INDEX)} — не подключён settingsAdvanced.css')
    if ui:
        text = css_no_comments(read(ui))
        for match in re.finditer(r'(?m)^\.advanced-options-col|'
                                 r'^\.settings-option--divided|'
                                 r'^\.settings-row--wrap|'
                                 r'^\.theme-color-dot|'
                                 r'^\.settings-perf-block|'
                                 r'^\.info-btn--(?:warn|sync)|'
                                 r'^\.sync-link', text):
            problems.append(f'{where(ui, line_of(text, match.start()))} — '
                            'settings advanced styles must live in settingsAdvanced.css')
    r.check('CSS ownership: settings advanced feature', problems)

    settings_expert_dir = FRONTEND_SRC / 'styles' / 'features' / 'settings' / 'expert'
    settings_expert_files = sorted(settings_expert_dir.glob('*.css'))
    ui = next((path for path in CSS_FILES if path.name == 'ui.css'), None)
    problems = []
    if not settings_expert_files:
        problems.append(f'нет CSS-модулей {rel(settings_expert_dir)}')
    else:
        text = css_no_comments('\n'.join(read(path) for path in settings_expert_files))
        for required in ('.expert-pane-header', '.expert-container',
                         '.expert-controls-bar', '.expert-presets-row',
                         '.expert-variables-grid', '.expert-card-row',
                         '.expert-hover-demo--scale'):
            if required not in text:
                problems.append(f'{rel(settings_expert_dir)} — нет {required}')
        for path in settings_expert_files:
            import_path = f'features/settings/expert/{path.name}'
            if import_path not in styles_index_text:
                problems.append(f'{rel(STYLES_INDEX)} — не подключён {path.name}')
    if ui:
        text = css_no_comments(read(ui))
        for match in re.finditer(r'(?m)^\.expert-(?:pane-header|container|controls-bar|presets-row|variables-grid|card-row)\b', text):
            problems.append(f'{where(ui, line_of(text, match.start()))} — '
                            'settings expert styles must live in features/settings/expert/')
    r.check('CSS ownership: settings expert feature', problems)

    favorites_toolbar = next((path for path in CSS_FILES
                              if path.name == 'favoritesToolbar.css'), None)
    ui = next((path for path in CSS_FILES if path.name == 'ui.css'), None)
    problems = []
    if favorites_toolbar is None:
        problems.append('нет R34/static/css/features/gallery/favoritesToolbar.css')
    else:
        text = css_no_comments(read(favorites_toolbar))
        for required in ('.fav-toolbar', '.fav-refresh-btn',
                         '.fav-cols-wrapper', '.fav-cols-label',
                         '.fav-columns-selector', '.fav-col-btn'):
            if required not in text:
                problems.append(f'{where(favorites_toolbar, 1)} — нет {required}')
        if 'features/gallery/favoritesToolbar.css' not in styles_index_text:
            problems.append(f'{rel(STYLES_INDEX)} — не подключён favoritesToolbar.css')
    if ui:
        text = css_no_comments(read(ui))
        for match in re.finditer(r'(?m)^\.fav-(?:toolbar|refresh-btn|cols-wrapper|cols-label)|'
                                 r'^#favColumnsGroup', text):
            problems.append(f'{where(ui, line_of(text, match.start()))} — '
                            'favorites toolbar styles must live in favoritesToolbar.css')
    r.check('CSS ownership: favorites toolbar feature', problems)

    pagination = next((path for path in CSS_FILES
                       if path.name == 'pagination.css'), None)
    settings_pc = next((path for path in CSS_FILES
                        if path.name == 'settingsPC.css'), None)
    ui = next((path for path in CSS_FILES if path.name == 'ui.css'), None)
    problems = []
    if pagination is None:
        problems.append('нет R34/static/css/pagination.css')
    else:
        text = css_no_comments(read(pagination))
        for required in ('.pagination-loader', '.r34-pagination',
                         '.r34-pagination-btn', '.r34-pagination-dots'):
            if required not in text:
                problems.append(f'{where(pagination, 1)} — нет {required}')
        if './features/gallery/pagination.css' not in styles_index_text:
            problems.append(f'{rel(STYLES_INDEX)} — не подключён pagination.css')
    if settings_pc is None:
        problems.append('нет R34/static/css/features/settings/settingsPC.css')
    else:
        text = css_no_comments(read(settings_pc))
        for required in ('.pc-only-badge', '.settings-option.pc-only-disabled',
                         'html.r34-apk'):
            if required not in text:
                problems.append(f'{where(settings_pc, 1)} — нет {required}')
        if 'features/settings/settingsPC.css' not in styles_index_text:
            problems.append(f'{rel(STYLES_INDEX)} — не подключён settingsPC.css')
    if ui:
        text = css_no_comments(read(ui))
        for match in re.finditer(r'(?m)^\.r34-pagination|'
                                 r'^\.pagination-loader|'
                                 r'^\.pc-only-badge|'
                                 r'^\.settings-option\.pc-only-disabled|'
                                 r'^html\.r34-apk', text):
            problems.append(f'{where(ui, line_of(text, match.start()))} — '
                            'pagination/PC-only styles must leave ui.css')
    r.check('CSS ownership: pagination and PC settings', problems)

    settings_modal = next((path for path in CSS_FILES
                           if path.name == 'settingsModal.css'), None)
    search = next((path for path in CSS_FILES if path.name == 'search.css'), None)
    problems = []
    if settings_modal is None:
        problems.append('нет R34/static/css/features/settings/settingsModal.css')
    else:
        text = css_no_comments(read(settings_modal))
        for required in ('html.modal-open', '.settings-modal-body',
                         '.settings-modal-card', '.settings-option'):
            if required not in text:
                problems.append(f'{where(settings_modal, 1)} — нет {required}')
        if 'features/settings/settingsModal.css' not in styles_index_text:
            problems.append(f'{rel(STYLES_INDEX)} — не подключён settingsModal.css')
    r.check('CSS ownership: settings modal from search', problems)

    search_effects = next((path for path in CSS_FILES
                           if path.name == 'searchEffects.css'), None)
    problems = []
    if search_effects is None:
        problems.append('нет R34/static/css/features/search/searchEffects.css')
    else:
        text = css_no_comments(read(search_effects))
        for required in ('@property --r34-ring',
                         '.r34-search-row:focus-within::after',
                         '.r34-search-row:focus-within .r34-search-arrow-btn'):
            if required not in text:
                problems.append(f'{where(search_effects, 1)} — нет {required}')
        if 'features/search/searchEffects.css' not in styles_index_text:
            problems.append(f'{rel(STYLES_INDEX)} — не подключён searchEffects.css')
    r.check('CSS ownership: search effects feature', problems)

    search_suggestions = next((path for path in CSS_FILES
                               if path.name == 'searchSuggestions.css'), None)
    problems = []
    if search_suggestions is None:
        problems.append('нет R34/static/css/features/search/searchSuggestions.css')
    else:
        text = css_no_comments(read(search_suggestions))
        for required in ('.suggestions-container', '.suggestion-item',
                         '.suggestion-item span'):
            if required not in text:
                problems.append(f'{where(search_suggestions, 1)} — нет {required}')
        if 'features/search/searchSuggestions.css' not in styles_index_text:
            problems.append(f'{rel(STYLES_INDEX)} — не подключён searchSuggestions.css')
    r.check('CSS ownership: search suggestions feature', problems)

    lobby_menu = next((path for path in CSS_FILES
                       if path.name == 'lobbyMenu.css'), None)
    problems = []
    if lobby_menu is None:
        problems.append('нет R34/static/css/features/lobby/lobbyMenu.css')
    else:
        text = css_no_comments(read(lobby_menu))
        for required in ('.game-badge-gradient-primary', '.game-logo-icon',
                         '.game-menu-title', '.game-modes-grid',
                         '.game-mode-card'):
            if required not in text:
                problems.append(f'{where(lobby_menu, 1)} — нет {required}')
        if 'features/lobby/lobbyMenu.css' not in styles_index_text:
            problems.append(f'{rel(STYLES_INDEX)} — не подключён lobbyMenu.css')
    r.check('CSS ownership: lobby menu feature', problems)

    lobby_controls = next((path for path in CSS_FILES
                           if path.name == 'lobbyControls.css'), None)
    problems = []
    if lobby_controls is None:
        problems.append('нет R34/static/css/features/lobby/lobbyControls.css')
    else:
        text = css_no_comments(read(lobby_controls))
        for required in ('.game-custom-dropdown', '.game-custom-dropdown-trigger',
                         '.game-custom-dropdown-panel', '.game-select'):
            if required not in text:
                problems.append(f'{where(lobby_controls, 1)} — нет {required}')
        if 'features/lobby/lobbyControls.css' not in styles_index_text:
            problems.append(f'{rel(STYLES_INDEX)} — не подключён lobbyControls.css')
    r.check('CSS ownership: lobby controls feature', problems)

    settings_search = next((path for path in CSS_FILES
                            if path.name == 'settingsSearch.css'), None)
    ui = next((path for path in CSS_FILES if path.name == 'ui.css'), None)
    problems = []
    if settings_search is None:
        problems.append('нет R34/static/css/features/settings/settingsSearch.css')
    else:
        text = css_no_comments(read(settings_search))
        for required in ('.settings-title-group', '.settings-search-bar',
                         '.settings-search-input', '.settings-search-clear',
                         '.settings-search-empty', '.settings-search-pane-title',
                         '.settings-modal .search-hidden',
                         '.settings-shell.is-searching'):
            if required not in text:
                problems.append(f'{where(settings_search, 1)} — нет {required}')
        if 'features/settings/settingsSearch.css' not in styles_index_text:
            problems.append(f'{rel(STYLES_INDEX)} — не подключён settingsSearch.css')
    if ui:
        text = css_no_comments(read(ui))
        for match in re.finditer(r'\.settings-title-group|'
                                 r'\.settings-search-[\w-]*|'
                                 r'\.settings-modal\s+\.search-hidden|'
                                 r'\.settings-shell\.is-searching', text):
            problems.append(f'{where(ui, line_of(text, match.start()))} — '
                            'settings search styles must live in settingsSearch.css')
    r.check('CSS ownership: settings search feature', problems)


# ---------------------------------------------------------------------------
# JS
# ---------------------------------------------------------------------------

# ---------------------------------------------------------------------------
# JS: имя в фигурных скобках без объявления (сокращённая запись объекта)
# ---------------------------------------------------------------------------
# Разбор регулярками ломается на строках и шаблонах, поэтому здесь маленький
# лексер: он отделяет комментарии, строки, шаблоны и regex от кода. Дальше
# собираются все объявленные и импортированные имена модуля, а затем ищутся
# сокращённые свойства вида `{ foo }` или `{ a, foo }`, которых среди них нет.
# Такая ссылка даёт ReferenceError при запуске страницы.

JS_KEYWORDS = set("""
break case catch class const continue debugger default delete do else export extends
finally for function if import in instanceof let new return super switch this throw
try typeof var void while with yield async await of static get set true false null
undefined
""".split())

JS_GLOBALS = set("""
window document console setTimeout setInterval clearTimeout clearInterval
requestAnimationFrame cancelAnimationFrame localStorage sessionStorage fetch alert
confirm prompt navigator location history performance URL URLSearchParams Notification
CustomEvent Event KeyboardEvent MouseEvent Image Audio FileReader File Blob FormData
AbortController Headers Request Response WebSocket crypto indexedDB caches screen
matchMedia getComputedStyle parseInt parseFloat isNaN Infinity NaN Math JSON Object
Array String Number Boolean Promise Map Set WeakMap WeakSet Symbol Date RegExp Error
TypeError BigInt Intl encodeURIComponent decodeURIComponent encodeURI decodeURI atob
btoa queueMicrotask structuredClone globalThis ResizeObserver IntersectionObserver
MutationObserver DOMParser XMLHttpRequest ClipboardItem CSS CSSStyleSheet HTMLElement
Node Element CustomElementRegistry EventTarget
""".split())

JS_REGEX_PREV = set("""
return typeof case in of new delete void instanceof yield await else do throw
""".split())


def js_tokens(text):
    """Токены (вид, значение, строка). Строки, шаблоны, regex и комментарии — без кода."""
    tokens = []
    i, n, line = 0, len(text), 1
    prev = None

    def add(kind, value, ln):
        nonlocal prev
        tokens.append((kind, value, ln))
        prev = tokens[-1]

    while i < n:
        c = text[i]
        if c == '\n':
            line += 1
            i += 1
            continue
        if c.isspace():
            i += 1
            continue
        if text.startswith('//', i):
            j = text.find('\n', i)
            i = n if j < 0 else j
            continue
        if text.startswith('/*', i):
            j = text.find('*/', i + 2)
            if j < 0:
                j = n
            line += text.count('\n', i, j)
            i = j + 2
            continue
        if c in '"\'':
            j = i + 1
            while j < n and text[j] != c and text[j] != '\n':
                if text[j] == '\\':
                    j += 1
                j += 1
            add('str', '', line)
            i = j + 1
            continue
        if c == '`':
            j, depth = i + 1, 0
            while j < n:
                if text[j] == '\\':
                    j += 2
                    continue
                if text[j] == '\n':
                    line += 1
                if text[j] == '$' and j + 1 < n and text[j + 1] == '{':
                    depth += 1
                    j += 2
                    continue
                if depth and text[j] == '}':
                    depth -= 1
                    j += 1
                    continue
                if text[j] == '`' and depth == 0:
                    j += 1
                    break
                j += 1
            add('str', '', line)
            i = j
            continue
        if c == '/':
            is_div = False
            if prev is not None:
                if prev[0] == 'punct':
                    is_div = prev[1] in ')]}'
                elif prev[0] == 'id':
                    is_div = prev[1] not in JS_REGEX_PREV
                elif prev[0] in ('num', 'str', 'regex'):
                    is_div = True
            if not is_div:
                j, in_class = i + 1, False
                while j < n and text[j] != '\n':
                    if text[j] == '\\':
                        j += 2
                        continue
                    if text[j] == '[':
                        in_class = True
                    elif text[j] == ']':
                        in_class = False
                    elif text[j] == '/' and not in_class:
                        j += 1
                        break
                    j += 1
                while j < n and text[j].isalpha():
                    j += 1
                add('regex', '', line)
                i = j
                continue
        if c.isalpha() or c in '_$':
            j = i + 1
            while j < n and (text[j].isalnum() or text[j] in '_$'):
                j += 1
            add('id', text[i:j], line)
            i = j
            continue
        if c.isdigit():
            j = i + 1
            while j < n and (text[j].isalnum() or text[j] in '._'):
                j += 1
            add('num', '', line)
            i = j
            continue
        if text.startswith('=>', i):
            add('punct', '=>', line)
            i += 2
            continue
        add('punct', c, line)
        i += 1
    return tokens


def _js_match(tokens, i):
    """Индекс парной закрывающей скобки для tokens[i]."""
    opener = tokens[i][1]
    closer = {'(': ')', '{': '}', '[': ']'}[opener]
    depth, j = 0, i
    while j < len(tokens):
        kind, val, _ = tokens[j]
        if kind == 'punct':
            if val == opener:
                depth += 1
            elif val == closer:
                depth -= 1
                if depth == 0:
                    return j
        j += 1
    return len(tokens) - 1


def _js_pattern(tokens, start, end, out):
    """Имена из шаблона привязки: x, {a, b: c = 1}, [x, y]."""
    i = start
    while i < end:
        kind, val, _ = tokens[i]
        if kind == 'id' and val not in JS_KEYWORDS:
            nxt = tokens[i + 1][1] if i + 1 < end else ''
            if nxt == ':':
                i += 2
                continue
            out.add(val)
            if nxt == '=':
                i += 1
                while i < end and tokens[i][1] != ',':
                    if tokens[i][0] == 'punct' and tokens[i][1] in '([{':
                        i = _js_match(tokens, i)
                    i += 1
                continue
        elif kind == 'punct' and val in '([{':
            close = _js_match(tokens, i)
            _js_pattern(tokens, i + 1, min(close, end), out)
            i = close
        i += 1


def _js_declarators(tokens, start, end, out):
    """const/let/var: имена всех деклараторов через запятую."""
    i = start
    while i < end:
        kind, val, _ = tokens[i]
        if kind == 'punct' and val in '{[':
            close = _js_match(tokens, i)
            _js_pattern(tokens, i + 1, close, out)
            i = close + 1
        elif kind == 'id' and val not in JS_KEYWORDS:
            out.add(val)
            i += 1
        else:
            return
        while i < end:
            k, v, _ = tokens[i]
            if k == 'punct' and v in '([{':
                i = _js_match(tokens, i) + 1
                continue
            if k == 'punct' and v in ')]}':
                return
            if k == 'punct' and v == ',':
                i += 1
                break
            if k == 'punct' and v == ';':
                return
            i += 1


def js_known_names(tokens):
    """Имена, объявленные или импортированные в модуле."""
    known = set(JS_KEYWORDS) | set(JS_GLOBALS)
    i, n = 0, len(tokens)
    while i < n:
        kind, val, _ = tokens[i]
        if kind == 'punct' and val == '(':
            close = _js_match(tokens, i)
            nxt = tokens[close + 1][1] if close + 1 < n else ''
            prev = tokens[i - 1] if i > 0 else None
            is_params = nxt == '=>'
            if nxt == '{' and prev is not None:
                if prev[0] == 'id' and prev[1] not in JS_KEYWORDS:
                    is_params = True
                elif prev[1] in ('function', '*'):
                    is_params = True
            if is_params:
                _js_pattern(tokens, i + 1, close, known)
                i = close + 1
                continue
            i += 1
            continue
        if kind != 'id':
            i += 1
            continue
        if val == 'import':
            j = i + 1
            if j < n and tokens[j][0] == 'id' and tokens[j][1] != 'from':
                known.add(tokens[j][1])
                j += 1
            if j < n and tokens[j][1] == ',':
                j += 1
            if j < n and tokens[j][1] == '*':
                if j + 2 < n and tokens[j + 1][1] == 'as':
                    known.add(tokens[j + 2][1])
            elif j < n and tokens[j][1] == '{':
                close = _js_match(tokens, j)
                for k in range(j + 1, close):
                    if tokens[k][0] != 'id' or tokens[k][1] == 'as':
                        continue
                    nxt = tokens[k + 1][1] if k + 1 < close else ''
                    prev = tokens[k - 1][1] if k - 1 > j else ''
                    if nxt == 'as':
                        continue
                    if prev == 'as' or nxt in (',', ''):
                        known.add(tokens[k][1])
            i += 1
            continue
        if val in ('const', 'let', 'var'):
            end = i + 1
            while end < n:
                k, v, _ = tokens[end]
                if k == 'punct' and v in '([{':
                    end = _js_match(tokens, end) + 1
                    continue
                if k == 'punct' and v in ')]};':
                    break
                if k == 'id' and v in ('of', 'in'):
                    break
                end += 1
            _js_declarators(tokens, i + 1, end, known)
            i += 1
            continue
        if val == 'function':
            j = i + 1
            if j < n and tokens[j][0] == 'id':
                known.add(tokens[j][1])
                j += 1
            if j < n and tokens[j][1] == '(':
                close = _js_match(tokens, j)
                _js_pattern(tokens, j + 1, close, known)
            i += 1
            continue
        if val == 'class':
            if i + 1 < n and tokens[i + 1][0] == 'id':
                known.add(tokens[i + 1][1])
            i += 1
            continue
        if val == 'catch':
            if i + 1 < n and tokens[i + 1][1] == '(':
                close = _js_match(tokens, i + 1)
                _js_pattern(tokens, i + 2, close, known)
            i += 1
            continue
        if val not in JS_KEYWORDS and i + 1 < n and tokens[i + 1][1] == '=>':
            known.add(val)
            i += 1
            continue
        i += 1
    return known


def js_undefined_shorthand(text):
    """[(строка, имя)] — сокращённые свойства объекта без объявления."""
    tokens = js_tokens(text)
    known = js_known_names(tokens)
    problems = []
    for i, (kind, val, line) in enumerate(tokens):
        if kind != 'id' or val in known:
            continue
        prev = tokens[i - 1][1] if i > 0 else ''
        nxt = tokens[i + 1][1] if i + 1 < len(tokens) else ''
        if prev in ('{', ',') and nxt in (',', '}'):
            problems.append((line, val))
    return problems



def check_js(r):
    files = JS_FILES
    problems, imports = [], 0
    for path in files:
        text = read(path)
        for match in IMPORT_RE.finditer(text):
            spec = match.group(1)
            if not spec.startswith('.'):
                continue
            imports += 1
            target = resolve_module_spec(path, spec)
            if not target.exists():
                problems.append(f'{where(path, line_of(text, match.start()))} — '
                                f'import {spec}: файла нет')

        for match in NAMED_IMPORT_RE.finditer(text):
            spec = match.group(2)
            if not spec.startswith('.'):
                continue
            target = resolve_module_spec(path, spec)
            if not target.exists() or target.suffix == '.css':
                continue
            target_text = read(target)
            exports = set(EXPORT_NAME_RE.findall(target_text))
            for block in EXPORT_BLOCK_RE.findall(target_text):
                for item in block.split(','):
                    part = item.strip()
                    if part.startswith('type '):
                        part = part[5:].strip()
                    name = part.split(' as ', 1)[-1].strip()
                    if name:
                        exports.add(name)
            for item in match.group(1).split(','):
                part = item.strip()
                if part.startswith('type '):
                    continue
                imported = part.split(' as ', 1)[0].strip()
                if imported and imported not in exports:
                    # Если реэкспорт идёт через export * from ...
                    if re.search(r'^export\s+\*\s+from\s+', target_text, re.M):
                        continue
                    problems.append(
                        f'{where(path, line_of(text, match.start()))} — '
                        f'import {{{imported}}} из {spec}: export не найден'
                    )

    r.check(f'{imports} импортов разрешаются', problems)

    online_ui_modules = [
        FRONTEND_SRC / 'features' / 'games' / 'puzzle' / 'onlineUI' / 'hud.ts',
        FRONTEND_SRC / 'features' / 'games' / 'puzzle' / 'onlineUI' / 'leaderboard.ts',
    ]
    unsafe_player_name = re.compile(
        r'\$\{\s*(?!escapeHtml\()\s*(?:p\.name|winnerName)\b[^}]*\}')
    problems = []
    for online_ui in online_ui_modules:
        online_ui_text = read(online_ui)
        for match in unsafe_player_name.finditer(online_ui_text):
            problems.append(f'{where(online_ui, line_of(online_ui_text, match.start()))} — '
                            'удалённое имя игрока попадает в HTML без escapeHtml')
        if not re.search(
                r"import\s+\{\s*escapeHtml\s*\}\s+from\s+['\"][^'\"]*utils/utils(?:\.ts|\.js)?['\"]",
                online_ui_text):
            problems.append(f'{rel(online_ui)} — escapeHtml не импортирован')
    unsafe_fixture = '`<span>${p.name}</span>`'
    safe_fixture = '`<span>${escapeHtml(p.name)}</span>`'
    if not unsafe_player_name.search(unsafe_fixture):
        problems.append('ловец XSS ника пропускает небезопасную фикстуру')
    if unsafe_player_name.search(safe_fixture):
        problems.append('ловец XSS ника отклоняет безопасную фикстуру')
    r.check('online puzzle remote player names are HTML-escaped', problems)

    problems = []
    for relative, required in REQUIRED_FEATURE_BINDINGS.items():
        target = ROOT / relative
        target_text = read(target)
        bindings = set()
        for match in NAMED_IMPORT_RE.finditer(target_text):
            for item in match.group(1).split(','):
                binding = item.strip()
                if binding.startswith('type '):
                    continue
                bindings.add(binding.split(' as ', 1)[1].strip()
                             if ' as ' in binding else binding)
        missing = sorted(required - bindings)
        if missing:
            problems.append(f'{rel(target)} — отсутствуют bindings: '
                            f'{", ".join(missing)}')
    r.check('feature bindings', problems)

    forbidden_globals = (
        'showConfirmModal', 'setAccent', 'setBackground',
        'applyThemeSettings', 'openGameChoiceModal', 'startPuzzleGame',
        'openPuzzleMenu', 'startGuessGame', 'expertStylesEditor',
        'ensureExpertStylesEditor', 'getSavedExcludedTags',
        'saveSavedExcludedTags', 'apiSettingsManager',
    )
    forbidden = '|'.join(map(re.escape, forbidden_globals))
    problems = []
    for path in files:
        text = read(path)
        for match in re.finditer(rf'\bwindow\.({forbidden})\b', text):
            problems.append(f'{where(path, line_of(text, match.start()))} — '
                            f'window.{match.group(1)}: используй ES-модульный импорт')
    r.check('module contracts: app globals', problems)

    # Самопроверка ловца shorthand: фикстура с известной ошибкой и чистый код.
    sample = (
        "import { knownA } from './a.js';\n"
        "export function init(opts = {}) {\n"
        "    const { a = 1, b } = opts;\n"
        "    let c = 2, d = 3;\n"
        "    const obj = { knownA, undefinedName, a, c };\n"
        "    return (x) => ({ x, b, d });\n"
        "}\n"
        "class K { m(p) { return { p }; } }\n"
    )
    got = [name for _, name in js_undefined_shorthand(sample)]
    problems = []
    if got != ['undefinedName']:
        problems.append('ловец shorthand сам сломан: ждали [undefinedName], '
                        f'получили {got}')
    clean = (
        "const a = 1;\n"
        "function f({ b, c: rename = 2 }, d) { return { a, b, rename, d }; }\n"
        "const g = (e) => ({ e, a });\n"
        "const t = `текст ${a} }`;\n"
        "const s = '{ notCode, }';\n"
    )
    bad = [name for _, name in js_undefined_shorthand(clean)]
    if bad:
        problems.append(f'ловец shorthand ругается на верный код: {bad}')
    r.check('ловец shorthand ловит ошибку (фикстура)', problems)

    if r.opts.fast:
        r.skip('tsc --noEmit: режим --fast')
        return
    exe = node()
    tsc = tsc_bin()
    if not exe or not tsc:
        r.skip('tsc --noEmit: node или typescript не найден в frontend/node_modules')
        return

    result = subprocess.run(
        [exe, tsc, '--noEmit', '-p', str(FRONTEND_DIR / 'tsconfig.json')],
        capture_output=True, cwd=str(ROOT), timeout=120,
    )
    problems = []
    if result.returncode:
        out = (result.stdout + result.stderr).decode('utf-8', 'replace').strip()
        for line in out.splitlines():
            if line.strip():
                problems.append(line.strip())
    r.check(f'tsc --noEmit: {len(RUNTIME_TS_FILES)} модулей TS/TSX', problems)


# ---------------------------------------------------------------------------
# ПЕРЕВОДЫ
# ---------------------------------------------------------------------------

CONSOLE_KEY_RES = [
    re.compile(r"ui\.t\([^,]+,\s*'([a-z0-9_]+)'"),
    re.compile(r"_section\(lang,\s*'([a-z0-9_]+)'"),
    re.compile(r"rows\s*=\s*\[\('([a-z_]+)'"),
    re.compile(r"rows\.append\(\('([a-z_]+)'"),
]


def locale_files():
    """Словарь EN и файлы пар рядом с ним — без списка имён."""
    for path in JS_FILES:
        if path.name in ('en.ts', 'en.js'):
            ext = path.suffix
            siblings = [p for p in sorted(path.parent.glob(f'*{ext}'))
                        if p.name != path.name]
            return path, siblings
    return None, []


def check_i18n(r):
    en_path, pair_files = locale_files()
    if en_path is None:
        r.check('словарь EN найден', ['в проекте нет en.ts / en.js'])
        return
    if not node() or (en_path.suffix == '.ts' and not esbuild_bin()):
        r.skip('словари: node или esbuild не найден')
    else:
        tmpdir = Path(tempfile.mkdtemp(prefix='r34-i18n-'))
        try:
            bundled_pairs = []
            for p in pair_files:
                if p.suffix == '.ts':
                    out = tmpdir / f'{p.stem}.mjs'
                    ok, err = bundle_ts_to_mjs(p, out)
                    if not ok:
                        r.check('словари загружаются', [f'{rel(p)} — {err}'])
                        return
                    bundled_pairs.append((p.name, out.as_uri()))
                else:
                    bundled_pairs.append((p.name, p.as_uri()))

            if en_path.suffix == '.ts':
                en_out = tmpdir / f'{en_path.stem}.mjs'
                ok, err = bundle_ts_to_mjs(en_path, en_out)
                if not ok:
                    r.check('словари загружаются', [f'{rel(en_path)} — {err}'])
                    return
                en_uri = en_out.as_uri()
            else:
                en_uri = en_path.as_uri()

            script = '''
const out = { pairs: 0, bad: [], keys: 0, empty: [] };
for (const [name, uri] of __PAIRS__) {
    const mod = await import(uri);
    for (const key of Object.keys(mod)) {
        const list = mod[key];
        if (!Array.isArray(list)) continue;
        for (const entry of list) {
            out.pairs += 1;
            const ok = Array.isArray(entry) && entry.length === 2
                && entry.every(v => typeof v === 'string' && v.trim());
            if (!ok) out.bad.push({ file: name, entry: JSON.stringify(entry).slice(0, 70) });
        }
    }
}
const en = (await import(__EN_URI__)).EN;
const keys = Object.keys(en);
out.keys = keys.length;
out.all = keys;
for (const key of keys) {
    const value = en[key];
    if (typeof value !== 'string' || !value.trim()) out.empty.push(key);
}
console.log(JSON.stringify(out));
'''
            script = (script.replace('__PAIRS__', json.dumps(bundled_pairs))
                            .replace('__EN_URI__', json.dumps(en_uri)))
            data, error = node_script(script)
        finally:
            for item in tmpdir.iterdir():
                item.unlink(missing_ok=True)
            tmpdir.rmdir()

        if data is None:
            r.check('словари загружаются', [error])
        else:
            problems = [f'{rel(en_path.parent / item["file"])} — пара '
                        f'{item["entry"]}: нужны два непустых текста'
                        for item in data['bad']]
            r.check(f'{data["pairs"]} пар «русский → english»', problems)
            problems = [f'{rel(en_path)} — пустое значение у "{key}"'
                        for key in data['empty']]
            r.check(f'EN: {data["keys"]} ключей заполнены', problems)

            # Ключи словаря — русский текст интерфейса. Если такого текста больше
            # нет ни в разметке, ни в TS/JS, ни в бэкенде Python, перевод остался от удалённой строки.
            non_locale_sources = [
                p for p in list(PAGES) + list(JS_FILES)
                if en_path.parent not in p.parents
            ] + [p for p in py_files() if 'tests' not in p.parts]
            sources = ''.join(read(p) for p in non_locale_sources)
            normalized = html.unescape(sources)
            normalized = re.sub(r"\{\s*['\"]([^'\"]*)['\"]\s*\}", r'\1', normalized)
            flat = re.sub(r'\s+', ' ', normalized)
            problems = [f'{rel(en_path)} — перевод «{key[:60]}»: такого текста нет '
                        'ни в разметке, ни в JS'
                        for key in data.get('all', [])
                        if '${' not in key
                        and re.sub(r'\s+', ' ', key).strip() not in flat]
            r.check(f'{data["keys"]} переводов находят свой текст', problems)

    ru, en = set(ui.STRINGS['ru']), set(ui.STRINGS['en'])
    problems = [f'console_ui.STRINGS — "{key}" есть только в одном языке'
                for key in sorted(ru ^ en)]
    r.check(f'{len(ru)} строк консоли в ru и en', problems)

    sources = [p for p in py_files() if 'tests' not in p.parts]
    problems, sites = [], 0
    for path in sources:
        for lineno, line in numbered(path):
            for pattern in CONSOLE_KEY_RES:
                for key in pattern.findall(line):
                    sites += 1
                    if key not in ru:
                        problems.append(f'{where(path, lineno)} — строки "{key}" '
                                        'нет в console_ui.STRINGS')
    if ui.t('ru', 'нет_такого_ключа') != 'нет_такого_ключа':
        problems.append('console_ui.t — неизвестный ключ не возвращается как есть')
    r.check(f'{sites} использований строк консоли', problems)


# ---------------------------------------------------------------------------
# КОНСОЛЬ
# ---------------------------------------------------------------------------

def check_console(r):
    from core import console as cui

    got = (cui._duration_text(240), cui._duration_text(1500))
    r.check('длительность: 240ms / 1.5s',
            [] if got == ('240ms', '1.5s') else [f'получено {got[0]} / {got[1]}'])

    problems = []
    for path in ('/sw.js', '/.well-known/x', '/static/js/a.js.map'):
        if not cui._is_noise(path):
            problems.append(f'шум {path} попадёт в лог')
    if cui._is_noise('/api/settings'):
        problems.append('/api/settings ошибочно считается шумом')
    cui.configure('ru', False)
    if not cui.should_log('/api/settings', 200):
        problems.append('запрос к /api не логируется по умолчанию')
    if not cui.should_log('/static/js/main.js', 404):
        problems.append('404 на статике не логируется')
    if cui.should_log('/static/js/main.js', 200):
        problems.append('успешная статика логируется без --verbose')
    cui.configure('ru', True)
    if not cui.should_log('/static/js/main.js', 200):
        problems.append('с --verbose статика не логируется')
    cui.configure('ru', False)
    r.check('фильтр лога', problems)

    buffer = io.StringIO()
    try:
        with redirect_stdout(buffer):
            cui.startup_report('ru', {
                'mode': 'local', 'https': False,
                'local_url': 'http://127.0.0.1:1234', 'lan_urls': [],
                'user_id': '1', 'sync': 'off', 'secrets_dir': 'x',
                'cache_dir': '', 'verbose': False, 'python': '3.13.0',
                'deps': [('Flask', True, False)],
            })
        problems = []
    except Exception as exc:                        # noqa: BLE001
        problems = [exception_place(exc)]
    text = buffer.getvalue()
    for word, meaning in (('127.0.0.1:1234', 'адрес сервера'),
                          ('ПРОВЕРКИ', 'блок проверок'),
                          ('ЗАПУСК', 'блок запуска')):
        if word not in text:
            problems.append(f'в отчёте нет {meaning} ({word})')
    r.check('стартовый отчёт', problems)


# ---------------------------------------------------------------------------
# СЛУЖЕБНАЯ ПАНЕЛЬ
# ---------------------------------------------------------------------------

def check_panel(r):
    # Ищем по содержимому, а не по путям: файлы панели можно перенести
    # или переименовать, и проверка не должна из-за этого падать.
    panel = next((p for p in JS_FILES if re.search(r'class\s+DevPanel\b', read(p))),
                 None)
    css = next((p for p in CSS_FILES if '.r34-dev-panel' in read(p)), None)
    page = next((p for p in list(PAGES) + list(FRONTEND_FILES)
                 if 'id="r34-dev-panel"' in read(p)), None)
    if panel is None and css is None and page is None:
        # Старая сборка без панели: это не поломка, а другая версия проекта.
        # Частичное наличие — уже провал, ниже.
        r.skip_group('панели нет в этой версии (ни разметки, ни CSS, ни DevPanel)')
        return

    problems = []
    for what, found in (('страница с id="r34-dev-panel"', page),
                        ('CSS с правилом .r34-dev-panel', css),
                        ('модуль с class DevPanel', panel)):
        if found is None:
            problems.append(f'{what} — не найден в проекте')
    if problems:
        r.check('файлы панели на месте', problems)
        return

    importer = next((p for p in JS_FILES if p != panel and re.search(
        rf"(?:from|import\()\s*['\"][^'\"]*{re.escape(panel.stem)}(?:\.ts|\.js)?['\"]",
        read(p))), None)
    styles_index_text = read(STYLES_INDEX) if STYLES_INDEX.is_file() else ''
    problems = []
    if importer is None:
        problems.append(f'{rel(panel)} — никто не импортирует модуль панели')
    elif not re.search(r'new DevPanel(?:Class)?\(', read(importer)):
        problems.append(f'{rel(importer)} — панель не создаётся '
                        '(нет new DevPanel)')
    css_linked = (
        re.search(rf'href="[^"]*{re.escape(css.name)}', read(page))
        or css.name in styles_index_text
        or css.name in read(panel)
    )
    if not css_linked:
        problems.append(f'{rel(STYLES_INDEX if STYLES_INDEX.is_file() else page)} — '
                        f'не подключены стили {css.name}')
    r.check('подключена на странице и импортом', problems)

    text = read(panel)
    problems = []
    # В мини-играх панель должна оставаться на экране: раньше она пряталась
    # по списку игровых оверлеев, и в пазле/угадайке отладки не было вовсе.
    if re.search(r'GAME_SELECTORS|_gameOverlay|_gameOpen', text):
        problems.append(f'{rel(panel)} — панель всё ещё прячется при открытии игры '
                        '(GAME_SELECTORS/_gameOverlay): в мини-играх её не видно')
    if '!inFullscreen' not in text:
        problems.append(f'{rel(panel)} — не видно условия видимости: панель должна '
                        'скрываться только в полноэкранном просмотре')
    r.check('не прячется в играх', problems)

    problems = []
    # Перетаскивание нужно и пальцем: на телефоне DevTools нет, а лист на всю
    # ширину закрывает игровое поле.
    if re.search(r"pointerType\s*===\s*'touch'", text):
        problems.append(f'{rel(panel)} — перетаскивание отключается для касаний '
                        "(pointerType === 'touch')")
    if text.count('POS_KEY') < 3:
        problems.append(f'{rel(panel)} — позиция не сохраняется и не '
                        'восстанавливается (POS_KEY)')
    if '_panelWidth' not in text:
        problems.append(f'{rel(panel)} — ширина панели не считается при переносе: '
                        'на телефоне лист схлопнется по содержимому')
    r.check('перетаскивается и запоминает место', problems)

    style = read(css)
    problems = []
    if '.r34-dev-panel' not in style:
        problems.append(f'{rel(css)} — нет правила .r34-dev-panel')
    if '@media' not in style:
        problems.append(f'{rel(css)} — нет @media: телефонный режим не оформлен')
    if 'touch-action' not in style:
        problems.append(f'{rel(css)} — у заголовка нет touch-action: палец будет '
                        'скроллить страницу вместо перетаскивания')
    r.check('стили и телефонный режим', problems)

    # Подписи ищем по всем модулям: не важно, в каком словаре они лежат.
    dictionary = ''.join(read(p) for p in JS_FILES)
    problems, labels = [], 0
    for lineno, line in numbered(panel):
        for label in re.findall(r"tr\('([^'\\]{2,60})'\)", line):
            labels += 1
            if f'"{label}"' not in dictionary:
                problems.append(f'{where(panel, lineno)} — подписи "{label}" '
                                'нет в словарях')
    r.check(f'{labels} подписей переведены', problems)


# ---------------------------------------------------------------------------
# МЁРТВЫЙ КОД
# ---------------------------------------------------------------------------

# Декораторы, которые связывают функцию с фреймворком: такие функции
# вызываются не по имени, искать их использование бессмысленно.
ROUTE_DECORATORS = {'route', 'errorhandler', 'before_request', 'after_request',
                    'teardown_request', 'command', 'context_processor',
                    'template_filter', 'template_global'}

EXPORT_RE = re.compile(
    r'^export\s+(?:async\s+)?(?:function|class|const|let|var)\s+([A-Za-z_$][\w$]*)',
    re.M)

DYNAMIC_IMPORT_RE = re.compile(r"import\(\s*['\"]([^'\"]+)['\"]")


def dotted_name(path):
    return '.'.join(path.relative_to(ROOT).with_suffix('').parts)


def imported_names(path, tree):
    """Всё, что файл импортирует: модули и отдельные имена."""
    names = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                parts = alias.name.split('.')
                names.update('.'.join(parts[:i]) for i in range(1, len(parts) + 1))
        elif isinstance(node, ast.ImportFrom):
            module = node.module or ''
            if node.level:
                # from .helpers import x — считаем от пакета файла.
                package = path.parent.relative_to(ROOT).parts
                base = package[:len(package) - (node.level - 1)] if node.level else package
                module = '.'.join(base + tuple(module.split('.') if module else ()))
            if module:
                parts = module.split('.')
                names.update('.'.join(parts[:i]) for i in range(1, len(parts) + 1))
                names.update(f'{module}.{alias.name}' for alias in node.names)
            names.update(alias.name for alias in node.names)
    return names


def scan_python():
    """Один обход всех .py: определения, используемые имена, импорты.

    Определения — функции и классы верхнего уровня, кроме обработчиков
    маршрутов: они вызываются декоратором, а не по имени.
    """
    definitions, used, imported = [], set(), set()
    for path in py_files():
        tree = ast.parse(read(path), str(path))
        imported |= imported_names(path, tree)
        for node in ast.walk(tree):
            if isinstance(node, ast.Name):
                used.add(node.id)
            elif isinstance(node, ast.Attribute):
                used.add(node.attr)
        for node in tree.body:
            if not isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef,
                                     ast.ClassDef)):
                continue
            if node.name.startswith('__'):
                continue
            decorators = set()
            for decorator in node.decorator_list:
                target = decorator.func if isinstance(decorator, ast.Call) else decorator
                decorators.add(getattr(target, 'attr', None)
                               or getattr(target, 'id', ''))
            if decorators & ROUTE_DECORATORS:
                continue
            definitions.append((node.name, path, node.lineno))
    used |= imported
    return definitions, used, imported


def entry_points():
    """Модули, которые запускают, а не импортируют.

    Признаки: защита `if __name__ == '__main__'` или упоминание файла
    в лаунчере. Новый скрипт с такой защитой сам перестаёт считаться
    «мёртвым модулем» — список вести не нужно.
    """
    found = set()
    for path in py_files():
        if re.search(r"if\s+__name__\s*==\s*['\"]__main__['\"]", read(path)):
            found.add(dotted_name(path))
    # Модуль, который вызывает Java-оболочка Android, — тоже точка входа.
    java_modules = set()
    for path in project_files('*.java'):
        java_modules |= set(re.findall(r'getModule\(\s*["\']([\w.]+)["\']',
                                       read_text(path)))
    if java_modules:
        for path in py_files():
            if path.stem in java_modules:
                found.add(dotted_name(path))
    for pattern in ('*.bat', '*.sh', '*.ps1', '*.command', '*.cmd'):
        for path in project_files(pattern):
            for name in re.findall(r'([\w./\\-]+\.py)\b', read_text(path)):
                for base in (path.parent, ROOT):
                    candidate = (base / name.replace('\\', '/')).resolve()
                    if candidate.is_file() and ROOT in candidate.parents:
                        found.add(dotted_name(candidate))
                        break
    return found


def check_dead(r):
    entry = entry_points()
    modules = {dotted_name(path): path for path in py_files()
               if not {'tests', 'test'} & set(path.relative_to(ROOT).parts)
               and path.stem != '__init__' and dotted_name(path) not in entry}
    definitions, used, imported = scan_python()
    problems = [f'{rel(path)} — файл целиком: модуль никто не импортирует '
                '(проверьте имя в импортах или удалите файл)'
                for name, path in modules.items() if name not in imported]
    r.check(f'{len(modules)} модулей .py импортируются', problems)

    problems = [f'{where(path, lineno)} — {name} нигде не используется · '
                f'{snippet(path, lineno)}'
                for name, path, lineno in definitions if name not in used]
    r.check(f'{len(definitions)} функций и классов используются', problems)

    texts = {path: read(path) for path in JS_FILES}
    pages = {path: read(path) for path in PAGES}
    test_sources = [
        path for pattern in ('*.test.ts', '*.test.tsx', '*.test.js')
        for path in project_files(pattern)
    ]

    # Вхождения имён считаем один раз: перебор «каждый экспорт × каждый файл»
    # делал эту проверку самой медленной. Использованием считается вхождение
    # в другом файле; вызов внутри своего модуля живым export не делает.
    totals = Counter()
    for text in list(texts.values()) + list(pages.values()):
        totals.update(re.findall(r'[A-Za-z_$][\w$]*', text))
    for path in test_sources:
        totals.update(re.findall(r'[A-Za-z_$][\w$]*', read(path)))

    problems = []
    exports = 0
    for path, text in texts.items():
        own = Counter(re.findall(r'[A-Za-z_$][\w$]*', text))
        for match in EXPORT_RE.finditer(text):
            exports += 1
            name = match.group(1)
            # Из общего числа вхождений вычитаем собственные: объявление и
            # вызовы внутри своего модуля живым export не делают, иначе
            # мёртвый экспорт, который зовут только у себя, считался бы нужным.
            if totals[name] - own[name] <= 0:
                lineno = line_of(text, match.start())
                problems.append(f'{where(path, lineno)} — export {name} нигде '
                                f'не используется · {snippet(path, lineno)}')
    r.check(f'{exports} экспортов JS используются', problems)

    targets = set()
    for path, text in texts.items():
        specs = IMPORT_RE.findall(text) + DYNAMIC_IMPORT_RE.findall(text)
        for spec in specs:
            if spec.startswith('.'):
                targets.add(resolve_module_spec(path, spec))
    for page, text in pages.items():
        for src in re.findall(r'src="([^"]+\.(?:js|ts|tsx))(?:\?[^"]*)?"', text):
            if src.startswith('/src/'):
                targets.add((FRONTEND_DIR / src.lstrip('/')).resolve())
            else:
                targets.add(resolve_ref(page, src))
    # Точки входа и vendor-скрипты (подключаются динамически по URL).
    for path in texts:
        if path.name in ('main.tsx', 'login.tsx') or 'vendor' in path.parts:
            targets.add(path.resolve())
    worker_entry = ROOT / 'worker' / 'src' / 'index.js'
    if worker_entry.is_file():
        targets.add(worker_entry.resolve())

    problems = [f'{rel(path)} — файл целиком: никто не импортирует и нет <script>'
                for path in texts if path.resolve() not in targets]
    r.check(f'{len(texts)} модулей TS/JS подключены', problems)

    linked = set()
    for page, text in pages.items():
        for href in re.findall(r'href="([^"]+\.css)(?:\?[^"]*)?"', text):
            linked.add(resolve_ref(page, href))
    for path, text in texts.items():
        for spec in re.findall(r"""import\s+['"]([^'"]+\.css)(?:\?[^"]*)?['"]""", text):
            if spec.startswith('.'):
                linked.add(resolve_module_spec(path, spec))
    problems = [f'{rel(path)} — файл целиком: нет <link> и не импортирован в TS/JS'
                for path in CSS_FILES if path.resolve() not in linked]
    r.check(f'{len(CSS_FILES)} CSS подключены', problems)

    defined, reads = css_variables()
    used = {name for name, *_ in reads}
    outside = css_mentioned(set(defined))
    problems = [f'{where(path, lineno)} — {name} определена, но нигде '
                f'не используется · {snippet(path, lineno)}'
                for name, (path, lineno) in sorted(defined.items())
                if name not in used and name not in outside]
    r.check(f'{len(defined)} переменных CSS используются', problems)


# ---------------------------------------------------------------------------
# ЛАУНЧЕРЫ
# ---------------------------------------------------------------------------

def check_launchers(r):
    bat = ROOT / 'run_windows.bat'
    problems = []
    if not bat.exists():
        problems.append('run_windows.bat — файла нет')
    else:
        raw = bat.read_bytes()
        try:
            text = raw.decode('utf-8')
        except UnicodeDecodeError as exc:
            line = raw.count(b'\n', 0, exc.start) + 1
            problems.append(f'{where(bat, line)} — не UTF-8 '
                            f'(байт {raw[exc.start]:#04x} в позиции {exc.start})')
            text = raw.decode('cp866', 'replace')
        if 'chcp 65001' not in text:
            problems.append(f'{rel(bat)} — нет «chcp 65001»: консоль покажет мусор')
        if 'server.py %*' not in text:
            problems.append(f'{rel(bat)} — не запускает «server.py %*»')
        for lineno, line in enumerate(raw.split(b'\n'), 1):
            if line and not line.endswith(b'\r'):
                problems.append(f'{where(bat, lineno)} — перевод строки LF вместо CRLF')
                break
    r.check('run_windows.bat', problems)

    sh = ROOT / 'run_termux.sh'
    problems = []
    if not sh.exists():
        problems.append('run_termux.sh — файла нет')
    else:
        text = read(sh)
        if 'import flask' not in text:
            problems.append(f'{rel(sh)} — не проверяет зависимости перед запуском')
        if 'server.py' not in text:
            problems.append(f'{rel(sh)} — не запускает server.py')
    r.check('run_termux.sh', problems)


# ---------------------------------------------------------------------------
# ЛОКАЛЬНЫЕ ДАННЫЕ
# ---------------------------------------------------------------------------

def check_data(r):
    # Любой JSON в проекте: кеши game_data, настройки, новые конфиги.
    files = project_files('*.json')
    if not files:
        r.skip('JSON-файлов в проекте нет')
        return
    problems = []
    for path in files:
        try:
            json.loads(read(path))
        except json.JSONDecodeError as exc:
            problems.append(f'{where(path, exc.lineno)}:{exc.colno} — {exc.msg}')
        except Exception as exc:                    # noqa: BLE001
            problems.append(f'{rel(path)} — {type(exc).__name__}: {exc}')
    r.check(f'JSON в проекте ({len(files)} файлов)', problems)


# ---------------------------------------------------------------------------
# ЖИВОЙ СЕРВЕР
# ---------------------------------------------------------------------------

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def saved_language():
    """Язык из настроек: сервер сохранит его же, и прогон не сменит язык."""
    for path in project_files('*.json'):
        if path.name != 'language.json':
            continue
        try:
            return json.loads(read(path)).get('lang') or 'en'
        except Exception:                           # noqa: BLE001
            return 'en'
    return 'en'


def check_live(r):
    if r.opts.fast:
        r.skip_group('режим --fast')
        return

    port = free_port()
    log_path = Path(tempfile.gettempdir()) / f'r34-test-{port}.log'
    env = dict(os.environ, PYTHONDONTWRITEBYTECODE='1')
    with open(log_path, 'wb') as log_file:
        proc = subprocess.Popen(
            [sys.executable, 'server.py', '--mode', 'local',
             '--lang', saved_language(), '--port', str(port)],
            cwd=str(ROOT), stdin=subprocess.DEVNULL,
            stdout=log_file, stderr=subprocess.STDOUT, env=env,
        )
        try:
            _http_checks(r, port, log_path)
        finally:
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait()

    log = log_path.read_text(encoding='utf-8', errors='replace')
    for attempt in range(5):
        try:
            log_path.unlink(missing_ok=True)
            break
        except PermissionError:
            if attempt == 4:
                raise
            time.sleep(0.1)

    problems = []
    lines = log.splitlines()
    for index, line in enumerate(lines):
        if 'Traceback (most recent call last)' in line:
            tail = lines[index + 1:index + 3]
            problems.append(f'сервер упал: {line.strip()} / ' + ' / '.join(
                item.strip() for item in tail))
            break
    if 'Invalid URL' in log:
        problems.append('Синхронизация БД ругается на пустой URL — включена '
                        'без адреса')
    if 'RULE34 GALLERY' not in log.upper():
        problems.append('в логе нет стартового отчёта')
    r.check('лог сервера чистый', problems)


def _http_checks(r, port, log_path):
    # Прокси отключён: Windows отдаёт настройки прокси из реестра, и urllib
    # гонит запросы к 127.0.0.1 через него — соединение просто висит.
    # Редиректы запрещены: /login при сохранённых ключах ведёт на /, а /
    # проверяет ключ и при неудаче удаляет .secrets/api_credentials.json.
    opener = urllib.request.build_opener(
        urllib.request.ProxyHandler({}), NoRedirect)
    base = f'http://127.0.0.1:{port}'

    def log_hint(path):
        """Строки лога про этот путь — они и объясняют причину."""
        try:
            lines = log_path.read_text(encoding='utf-8', errors='replace').splitlines()
        except Exception:                           # noqa: BLE001
            return []
        hits = [line.strip() for line in lines if path in line]
        return ['лог: ' + line for line in hits[-2:]]

    ready = False
    deadline = time.time() + 30
    while time.time() < deadline:
        try:
            with opener.open(base + '/api/app-language', timeout=1) as resp:
                ready = resp.status == 200
                if ready:
                    break
        except Exception:                           # noqa: BLE001
            time.sleep(0.3)
    if not ready:
        try:
            tail = log_path.read_text(encoding='utf-8', errors='replace')
            tail = tail.splitlines()[-8:]
        except Exception:                           # noqa: BLE001
            tail = ['(лог недоступен)']
        r.check('сервер поднимается', ['не ответил за 30 с'] +
                ['лог: ' + line.strip() for line in tail])
        return
    r.check('сервер поднимается', [])

    def fetch(path, data=None, method=None, headers=None):
        request = urllib.request.Request(base + path, data=data,
                                         method=method, headers=headers or {})
        try:
            with opener.open(request, timeout=15) as resp:
                return resp.status, resp.headers.get('Content-Type', ''), resp.read()
        except urllib.error.HTTPError as exc:
            return exc.code, exc.headers.get('Content-Type', ''), exc.read()

    def expect(name, path, status, ctype=None, contains=None, **kwargs):
        got, got_ctype, body = fetch(path, **kwargs)
        problems = []
        if got != status:
            problems.append(f'GET {path} → {got}, ждали {status}')
            problems += log_hint(path)
        if ctype and ctype not in got_ctype:
            problems.append(f'Content-Type: {got_ctype or "пусто"}, ждали {ctype}')
        if contains and contains not in body:
            problems.append(f'в теле нет {contains!r}: {body[:90]!r}')
        r.check(name, problems)

    expect('/login отдаёт страницу', '/login', 200, 'text/html')

    # Статику берём прямо со страницы: переименование или смена версии
    # в ?v= не должны ломать проверку.
    page = index_page()
    html = read(page) if page else ''
    css_ref = re.search(r'href="(/?static/(?:assets|css)/[^"?]+\.css)', html)
    js_ref = re.search(r'src="(/?static/(?:assets|js)/[^"?]+\.js)', html)
    if not css_ref:
        r.check('CSS со страницы с Content-Type',
                [f'{rel(page)} — нет <link> на CSS'] if page else ['HTML нет'])
    else:
        css_path = css_ref.group(1)
        expect('CSS со страницы с Content-Type',
               css_path if css_path.startswith('/') else '/' + css_path, 200, 'css')
    if not js_ref:
        r.check('JS со страницы отдаётся как модуль',
                [f'{rel(page)} — нет <script> на JS'] if page else ['HTML нет'])
    else:
        js_path = js_ref.group(1)
        expect('JS со страницы отдаётся как модуль',
               js_path if js_path.startswith('/') else '/' + js_path, 200,
               'javascript')
    expect('API без входа → 401', '/api/settings', 401, contains=b'"ok"')
    expect('нет API → 404 JSON', '/api/nope', 404, contains=b'"ok"')
    expect('нет модуля → 404 text/plain', '/static/js/nope.js', 404, 'text/plain')
    expect('пустой вход → 400', '/api_key_login_ajax', 400, data=b'{}',
           method='POST', headers={'Content-Type': 'application/json'})
    expect('/api/app-language', '/api/app-language', 200, contains=b'"lang"')
    expect('неизвестная страница → редирект', '/some-page', 302)

    def head(path):
        request = urllib.request.Request(base + path)
        try:
            with opener.open(request, timeout=15) as resp:
                return resp.status, dict(resp.headers)
        except urllib.error.HTTPError as exc:
            return exc.code, dict(exc.headers)

    # Ключи и токены лежат в R34/.secrets. Ни прямой путь, ни обход через
    # /static/../ не должны отдавать файл.
    problems = []
    for path in ('/.secrets/api_credentials.json',
                 '/static/../.secrets/api_credentials.json',
                 '/.secrets/language.json'):
        status, _ = head(path)
        if status == 200:
            problems.append(f'GET {path} → 200: файл из .secrets отдаётся')
    r.check('секреты не отдаются по HTTP', problems)

    problems = []
    if css_ref:
        _, headers = head('/' + css_ref.group(1))
        if headers.get('X-Content-Type-Options') != 'nosniff':
            problems.append(f'GET /{css_ref.group(1)} — нет '
                            'X-Content-Type-Options: nosniff')
    _, headers = head('/api/app-language')
    cache = headers.get('Cache-Control', '')
    if 'no-store' not in cache:
        problems.append('GET /api/app-language — Cache-Control: '
                        f'{cache or "пусто"}, ждали no-store')
    r.check('заголовки статики и API', problems)

    # Проверяем все JS/CSS из R34/index.html и __vite__mapDeps с gzip.
    problems = []
    asset_paths = set()
    for match in re.finditer(r'(?:href|src)="(/?static/assets/[^"?]+\.(?:js|css))"', html):
        asset_paths.add(match.group(1).lstrip('/'))
    for match in re.finditer(r'm\.f=\[([^\]]+)\]', read(ROOT / 'R34' / 'static' / 'assets' /
                             next((p.name for p in sorted((ROOT / 'R34' / 'static' / 'assets').glob('main-*.js'))), ''))
                             if list((ROOT / 'R34' / 'static' / 'assets').glob('main-*.js')) else ''):
        for dep in re.findall(r'"([^"]+\.(?:js|css))"', match.group(1)):
            asset_paths.add(dep.lstrip('/'))
    if not asset_paths:
        problems.append('не найдены чанки в R34/index.html')
    else:
        for rel_asset in sorted(asset_paths):
            disk_file = ROOT / 'R34' / rel_asset
            if not disk_file.is_file():
                problems.append(f'отсутствует файл чанка: {rel_asset}')
                continue
            req = urllib.request.Request(
                base + '/' + rel_asset,
                headers={'Accept-Encoding': 'gzip'},
            )
            try:
                with opener.open(req, timeout=15) as resp:
                    status = resp.status
                    ctype = resp.headers.get('Content-Type', '')
                    encoding = (resp.headers.get('Content-Encoding') or '').lower()
                    body = resp.read()
            except urllib.error.HTTPError as exc:
                problems.append(f'GET /{rel_asset} → {exc.code}, ждали 200')
                continue
            if status != 200:
                problems.append(f'GET /{rel_asset} → {status}, ждали 200')
                continue
            expected_ct = 'javascript' if rel_asset.endswith('.js') else 'css'
            if expected_ct not in ctype:
                problems.append(f'/{rel_asset} Content-Type: {ctype or "пусто"}, ждали {expected_ct}')
            if 'gzip' in encoding:
                try:
                    import gzip as _gzip
                    body = _gzip.decompress(body)
                except Exception as exc:                    # noqa: BLE001
                    problems.append(f'/{rel_asset} gzip: {exc}')
                    continue
            if body != disk_file.read_bytes():
                problems.append(f'/{rel_asset}: ответ не совпадает с файлом на диске')
    r.check('все чанки и gzip совпадают с диском', problems)


# ---------------------------------------------------------------------------
# МЕНЮ ИГР И ЦЕЛОСТНОСТЬ СБОРКИ
# ---------------------------------------------------------------------------

def _find_static_import_cycles(graph):
    cycles = []
    state = {}
    stack = []

    def dfs(node):
        state[node] = 1
        stack.append(node)
        for nxt in graph.get(node, ()):
            if nxt not in graph:
                continue
            st = state.get(nxt, 0)
            if st == 0:
                dfs(nxt)
            elif st == 1:
                idx = stack.index(nxt)
                cycles.append(' -> '.join(stack[idx:] + [nxt]))
        stack.pop()
        state[node] = 2

    for name in sorted(graph):
        if state.get(name, 0) == 0:
            dfs(name)
    return cycles


def _extract_chunk_exports(src):
    exports = set()
    match = re.search(r'export\s*\{([^}]+)\}\s*;?\s*$', src)
    if match:
        for part in match.group(1).split(','):
            item = part.strip()
            if not item:
                continue
            exports.add(item.split(' as ')[-1].strip())
    return exports


def check_games(r):
    # 1. Все точки входа в меню игр подключены.
    problems = []
    app_path = FRONTEND_SRC / 'app' / 'App.tsx'
    mob_path = FRONTEND_SRC / 'features' / 'navigation' / 'mobileNavigation.ts'
    trig_path = FRONTEND_SRC / 'features' / 'games' / 'gameTrigger.ts'
    rt_path = FRONTEND_SRC / 'app' / 'galleryRuntime.ts'

    app_src = read(app_path)
    for token in ('id="openGamesBtn"', 'id="mobileNavGames"', '<h1',
                  'initMobileNavigation({', 'openGameChoiceModal',
                  'startPuzzleGame', 'startGuessGame'):
        if token not in app_src:
            problems.append(f'{rel(app_path)} — нет {token}')

    mob_src = read(mob_path)
    for token in ("getElementById('openGamesBtn')", "getElementById('mobileNavGames')",
                  'openGameChoiceModal('):
        if token not in mob_src:
            problems.append(f'{rel(mob_path)} — нет {token}')

    trig_src = read(trig_path)
    if "querySelector('h1')" not in trig_src or 'openGameChoiceModal(' not in trig_src:
        problems.append(f'{rel(trig_path)} — нет привязки <h1> к openGameChoiceModal')

    rt_src = read(rt_path)
    if 'initGameTrigger(' not in rt_src or 'openGameChoiceModal' not in rt_src:
        problems.append(f'{rel(rt_path)} — initGameTrigger не получает openGameChoiceModal')
    r.check('триггеры меню игр подключены', problems)

    # 2. Ленивые импорты сбрасываются при ошибке и не глотаются молча.
    problems = []
    launchers_path = FRONTEND_SRC / 'features' / 'games' / 'gameLaunchers.ts'
    launchers_src = read(launchers_path)
    for var_name in ('gameChoicePromise', 'puzzleLauncherPromise', 'guessUIPromise'):
        if not re.search(rf'{var_name}\s*=\s*undefined', launchers_src):
            problems.append(f'{rel(launchers_path)} ({var_name}) — нет сброса кэшированного промиса при ошибке')

    game_targets = sorted((FRONTEND_SRC / 'features' / 'games').rglob('*.ts'))
    game_targets.append(FRONTEND_SRC / 'features' / 'games' / 'gameChoiceModal.ts')
    for path in game_targets:
        text = read(path)
        for match in re.finditer(r'(?<!typeof\s)\bimport\s*\(', text):
            line_no = line_of(text, match.start())
            window_after = text[match.start():match.start() + 360]
            window_before = text[max(0, match.start() - 260):match.start()]
            has_catch = ('.catch(' in window_after) or ('try {' in window_before and 'catch' in window_after)
            if not has_catch:
                problems.append(f'{where(path, line_no)} — нет обработчика ошибки у dynamic import()')
    r.check('ленивые импорты игр сбрасываются при сбое', problems)

    # 3. Модалка выбора игры безопасна (storage try/catch, кнопки, иконки).
    problems = []
    gcm_path = FRONTEND_SRC / 'features' / 'games' / 'gameChoiceModal.ts'
    gcm_src = read(gcm_path)
    for token in ('game-choice-modal', 'closeGameChoiceBtn', 'selectPuzzleBtn',
                  'selectGuessBtn', 'openManagedModal('):
        if token not in gcm_src:
            problems.append(f'{rel(gcm_path)} — нет {token}')
    if not re.search(r'try\s*\{[^}]*localStorage\.getItem\(', gcm_src, re.S):
        problems.append(f'{rel(gcm_path)} — localStorage не защищён try/catch')
    icons_src = read(FRONTEND_SRC / 'shared' / 'utils' / 'icons.ts')
    defined_icons = set(re.findall(r'^\s+([a-zA-Z0-9_]+):', icons_src, re.M))
    for name in sorted(set(re.findall(r"icon\('([^']+)'", gcm_src))):
        if name not in defined_icons:
            problems.append(f'{rel(gcm_path)} — неизвестная иконка {name}')
    r.check('модалка выбора игры безопасна', problems)

    # 4. Проверка собранных чанков R34/static/assets.
    problems = []
    assets_dir = ROOT / 'R34' / 'static' / 'assets'
    page = index_page()
    if not page or not assets_dir.is_dir():
        r.skip('сборка R34: нет собранных файлов в R34/static/assets')
        r.skip('сборка R34: меню игр открывается в DOM')
        return

    html = read(page)
    for ref in re.findall(r'(?:href|src)="(/?static/assets/[^"?]+\.(?:js|css))"', html):
        rel_ref = ref.lstrip('/')
        if not (ROOT / 'R34' / rel_ref).is_file():
            problems.append(f'отсутствует файл чанка: {rel_ref}')

    js_chunks = sorted(assets_dir.glob('*.js'))
    exports_map = {p.name: _extract_chunk_exports(read(p)) for p in js_chunks}
    static_graph = {}
    for p in js_chunks:
        src = read(p)
        deps = set()
        for m in re.finditer(r'from\s*["\']\./([^"\']+\.js)["\']', src):
            target = m.group(1)
            deps.add(target)
            if not (assets_dir / target).is_file():
                problems.append(f'отсутствует файл чанка: {p.name} -> {target}')
        for m in re.finditer(r'import\s*["\']\./([^"\']+\.js)["\']', src):
            target = m.group(1)
            deps.add(target)
            if not (assets_dir / target).is_file():
                problems.append(f'отсутствует файл чанка: {p.name} -> {target}')
        for m in re.finditer(r'import\s*\(\s*["\']\./([^"\']+\.js)["\']', src):
            target = m.group(1)
            if not (assets_dir / target).is_file():
                problems.append(f'отсутствует файл чанка: {p.name} -> {target}')
        for m in re.finditer(r'import\s*\{([^}]+)\}\s*from\s*["\']\./([^"\']+\.js)["\']', src):
            target = m.group(2)
            target_exports = exports_map.get(target)
            if target_exports is None:
                continue
            for part in m.group(1).split(','):
                item = part.strip()
                if not item:
                    continue
                orig = item.split(' as ', 1)[0].strip()
                if orig not in target_exports:
                    problems.append(f'отсутствует экспорт: {p.name} -> {target}:{orig}')
        dm = re.search(r'm\.f=\[([^\]]+)\]', src)
        if dm:
            for dep in re.findall(r'"([^"]+\.(?:js|css))"', dm.group(1)):
                if not (ROOT / 'R34' / dep.lstrip('/')).is_file():
                    problems.append(f'отсутствует файл чанка: {p.name} -> {dep}')
        static_graph[p.name] = deps

    for cyc in _find_static_import_cycles(static_graph):
        problems.append(f'цикл статических импортов: {cyc}')
    r.check('сборка R34: граф чанков и экспорты', problems)

    # 5. Smoke-тест открытия меню игр из собранного main-*.js (даже если localStorage бросает ошибку).
    exe = node()
    main_chunks = sorted(assets_dir.glob('main-*.js'))
    if not exe or not main_chunks:
        r.skip('сборка R34: меню игр открывается в DOM')
        return
    main_file = main_chunks[0]
    main_src = read(main_file)
    fn_match = re.search(r'function\s+([A-Za-z0-9_$]+)\s*\([^)]*\)\s*\{[^}]*gameChoiceModal-[^"]+\.js', main_src)
    exp_match = re.search(r'export\s*\{([^}]+)\}\s*;?\s*$', main_src)
    export_alias = None
    if fn_match and exp_match:
        fn_name = fn_match.group(1)
        for part in exp_match.group(1).split(','):
            part = part.strip()
            m_as = re.match(rf'^{re.escape(fn_name)}\s+as\s+([A-Za-z0-9_$]+)$', part)
            if m_as:
                export_alias = m_as.group(1)
                break
    if not export_alias:
        r.check('сборка R34: меню игр открывается в DOM',
                ['не удалось найти экспорт openGameChoiceModal в сборке'])
        return

    smoke_js = f"""
const nop = () => {{}};
const makeEl = (tag='div') => {{
  const attrs = new Map();
  const classes = new Set();
  const el = {{
    tagName: String(tag).toUpperCase(),
    nodeType: 1,
    id: '', className: '', innerHTML: '', textContent: '', value: '',
    rel: '', href: '', as: '', crossOrigin: '',
    style: new Proxy({{}}, {{ set: () => true, get: () => '' }}),
    dataset: {{}}, children: [], childNodes: [], parentNode: null, isConnected: true,
    relList: {{ supports: () => true }},
    classList: {{
      add: (...c) => c.forEach(x => classes.add(x)),
      remove: (...c) => c.forEach(x => classes.delete(x)),
      toggle: (x, f) => {{ const v = f === undefined ? !classes.has(x) : !!f; if (v) classes.add(x); else classes.delete(x); return v; }},
      contains: (x) => classes.has(x),
    }},
    setAttribute: (k, v) => {{ attrs.set(k, String(v)); if (k === 'id') el.id = String(v); }},
    getAttribute: (k) => attrs.get(k) ?? null,
    hasAttribute: (k) => attrs.has(k),
    removeAttribute: (k) => attrs.delete(k),
    addEventListener: nop, removeEventListener: nop, dispatchEvent: () => true,
    appendChild: (c) => {{ el.children.push(c); c.parentNode = el; return c; }},
    removeChild: (c) => c, remove: () => {{ el.isConnected = false; }},
    querySelector: (sel) => {{
      if (typeof sel === 'string' && sel.startsWith('#')) {{
        const needle = 'id="' + sel.slice(1) + '"';
        if ((el.innerHTML || '').includes(needle)) return makeEl();
        return null;
      }}
      return makeEl();
    }},
    querySelectorAll: () => [],
    closest: () => null,
    getBoundingClientRect: () => ({{ top:0, left:0, right:0, bottom:0, width:0, height:0 }}),
    getClientRects: () => [{{ width: 10, height: 10 }}],
    focus: nop, blur: nop, contains: () => false,
  }};
  return el;
}};
const throwStorage = () => {{ throw new Error('SecurityError'); }};
globalThis.localStorage = {{ getItem: throwStorage, setItem: throwStorage, removeItem: throwStorage, key: () => null, length: 0 }};
globalThis.sessionStorage = globalThis.localStorage;
globalThis.location = {{ href: 'http://127.0.0.1:3000/', origin: 'http://127.0.0.1:3000', protocol: 'http:', host: '127.0.0.1:3000', hostname: '127.0.0.1', pathname: '/', search: '', hash: '' }};
Object.defineProperty(globalThis, 'navigator', {{ value: {{ userAgent: 'node', maxTouchPoints: 0, language: 'ru' }}, configurable: true }});
globalThis.history = {{ replaceState: nop, pushState: nop }};
globalThis.matchMedia = () => ({{ matches: false, addEventListener: nop, removeEventListener: nop }});
globalThis.getComputedStyle = () => new Proxy({{}}, {{ get: () => '' }});
globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0);
globalThis.cancelAnimationFrame = clearTimeout;
globalThis.MutationObserver = class {{ observe(){{}} disconnect(){{}} }};
globalThis.ResizeObserver = class {{ observe(){{}} disconnect(){{}} }};
globalThis.IntersectionObserver = class {{ observe(){{}} disconnect(){{}} }};
globalThis.Event = class {{ constructor(t,o={{}}){{ this.type=t; this.defaultPrevented=false; }} preventDefault(){{ this.defaultPrevented=true; }} }};
globalThis.CustomEvent = class extends globalThis.Event {{ constructor(t,o={{}}){{ super(t,o); this.detail=o.detail; }} }};
globalThis.MouseEvent = class extends globalThis.Event {{}};
globalThis.HTMLElement = class {{}};
globalThis.Element = class {{}};
globalThis.Node = class {{}};
globalThis.fetch = async () => ({{ ok: true, status: 200, json: async () => ({{}}), text: async () => '' }});
const bodyEl = makeEl('body');
const headEl = makeEl('head');
const docEl = makeEl('html');
globalThis.document = {{
  readyState: 'complete', documentElement: docEl, body: bodyEl, head: headEl, activeElement: bodyEl,
  createElement: makeEl, createElementNS: (_, t) => makeEl(t), createTextNode: (t) => ({{ nodeType: 3, textContent: t }}),
  getElementById: () => null, getElementsByTagName: () => [],
  querySelector: (sel) => (sel.includes('.css') ? makeEl('link') : null),
  querySelectorAll: () => [], addEventListener: nop, removeEventListener: nop, dispatchEvent: () => true,
}};
globalThis.window = globalThis;
globalThis.addEventListener = nop; globalThis.removeEventListener = nop;
globalThis.scrollY = 0; globalThis.pageYOffset = 0; globalThis.innerWidth = 1280; globalThis.innerHeight = 800;

const main = await import({json.dumps(main_file.as_uri())});
await main[{json.dumps(export_alias)}]();
const modal = bodyEl.children.find(c => c.id === 'game-choice-modal');
if (!modal) {{
  console.error('missing #game-choice-modal');
  process.exit(1);
}}
const content = modal.children[0];
const html = content ? content.innerHTML : '';
for (const id of ['closeGameChoiceBtn', 'selectPuzzleBtn', 'selectGuessBtn']) {{
  if (!html.includes('id="' + id + '"')) {{
    console.error('missing #' + id);
    process.exit(1);
  }}
}}
process.exit(0);
"""
    proc = subprocess.run(
        [exe, '--input-type=module', '-e', smoke_js],
        capture_output=True, cwd=str(ROOT), timeout=30,
    )
    problems = []
    if proc.returncode != 0:
        detail = (proc.stderr or proc.stdout).decode('utf-8', 'replace').strip().splitlines()
        problems.append('меню игр не смонтировалось в DOM' + (f': {detail[-1]}' if detail else ''))
    r.check('сборка R34: меню игр открывается в DOM', problems)


def _find_dev_react_assets(assets_dir):
    bad = []
    if not assets_dir.is_dir():
        return bad
    for asset in sorted(assets_dir.glob('vendor-react-*.js')):
        text = read(asset)
        if 'react.development.js' in text or 'react-dom-client.development.js' in text:
            bad.append(f'{rel(asset)} — в сборке оказался react.development.js')
    return bad


def _has_h1_heading(html_or_tsx):
    return bool(re.search(r'<h1(?:\s|>)', html_or_tsx))


def _find_native_dialogs(text):
    return list(re.finditer(r'\bwindow\.(?:alert|confirm|prompt)\s*\(', text))


def _find_external_placeholders(text):
    return list(re.finditer(r'via\.placeholder\.com', text))


def _without_code_comments(text):
    text = re.sub(r'<!--[\s\S]*?-->', lambda m: '\n' * m.group().count('\n'), text)
    chars = list(text)
    i = 0
    quote = ''
    while i < len(text):
        char = text[i]
        if quote:
            if char == '\\':
                i += 2
                continue
            if char == quote:
                quote = ''
            i += 1
            continue
        if char in ('"', "'", '`'):
            quote = char
            i += 1
            continue
        if text.startswith('//', i):
            end = text.find('\n', i)
            if end < 0:
                end = len(text)
            chars[i:end] = ' ' * (end - i)
            i = end
            continue
        if text.startswith('/*', i):
            end = text.find('*/', i + 2)
            end = len(text) if end < 0 else end + 2
            for pos in range(i, end):
                if chars[pos] != '\n':
                    chars[pos] = ' '
            i = end
            continue
        i += 1
    return ''.join(chars)


def _literal_value(raw):
    if raw.startswith('`'):
        value = raw[1:-1]
        return None if '${' in value else value
    return raw[1:-1]


_ID_BUILDER_OBJECT_PROPS = {
    'renderShellHeader': {'titleId', 'backBtnId', 'closeBtnId'},
    'renderModeCard': {'id'},
    'renderSyncScreenHtml': {'titleId', 'logId', 'cancelBtnId'},
    'renderSetupScreenHtml': {
        'titleId', 'closeBtnId', 'nickInputId', 'joinCodeInputId',
        'joinPasswordInputId', 'joinBtnId', 'createPasswordInputId',
        'createBtnId', 'backBtnId', 'roomDirectoryId',
    },
    'renderLobbyScreenHtml': {
        'titleId', 'closeBtnId', 'copyCodeBtnId', 'playerCountId',
        'playerListId', 'logId', 'leaveBtnId',
    },
}
_ID_BUILDER_POSITIONAL = {'createGameShellElements', 'renderKeyWarningBox'}


def _dom_id_contract(files):
    definitions = set()
    lookups = []
    literal = r"""(?:'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`)"""
    lookup_re = re.compile(
        rf'\b(?P<method>getElementById|querySelectorAll|querySelector|closest)'
        rf'\s*\(\s*(?P<arg>{literal})'
    )
    definition_patterns = (
        re.compile(r'\bid\s*=\s*(?:"([^"\n]+)"|\'([^\'\n]+)\'|\{\s*"([^"\n]+)"\s*\}|\{\s*\'([^\'\n]+)\'\s*\})'),
        re.compile(r'\.id\s*=\s*([\'"])([^\'"\n]+)\1'),
        re.compile(r'\bsetAttribute\s*\(\s*([\'"])id\1\s*,\s*([\'"])([^\'"\n]+)\2\s*\)'),
    )

    def add_definition(match):
        for value in match.groups():
            if value and value not in ("'", '"') and '${' not in value:
                definitions.add(value)
                return

    for rel_path, source in files.items():
        clean = _without_code_comments(source)
        if rel_path.endswith(('.ts', '.tsx')):
            for match in lookup_re.finditer(clean):
                value = _literal_value(match.group('arg'))
                if value is None:
                    continue
                method = match.group('method')
                ids = [value] if method == 'getElementById' else re.findall(
                    r'#([A-Za-z_][A-Za-z0-9_-]*)', value)
                line = source.count('\n', 0, match.start()) + 1
                lookups.extend((rel_path, line, ident) for ident in ids)
        for pattern in definition_patterns:
            for match in pattern.finditer(clean):
                add_definition(match)
        for match in re.finditer(
                r'\b(?P<helper>' + '|'.join(
                    sorted(_ID_BUILDER_OBJECT_PROPS, key=len, reverse=True)
                    + sorted(_ID_BUILDER_POSITIONAL, key=len, reverse=True)
                ) + r')\s*\(',
                clean):
            helper = match.group('helper')
            cursor = match.end()
            while cursor < len(clean) and clean[cursor].isspace():
                cursor += 1
            if helper in _ID_BUILDER_POSITIONAL:
                arg = re.match(literal, clean[cursor:])
                if arg:
                    value = _literal_value(arg.group())
                    if value:
                        definitions.add(value)
                continue
            if cursor >= len(clean) or clean[cursor] != '{':
                continue
            depth = 0
            quote = ''
            end = cursor
            while end < len(clean):
                char = clean[end]
                if quote:
                    if char == '\\':
                        end += 2
                        continue
                    if char == quote:
                        quote = ''
                elif char in ('"', "'", '`'):
                    quote = char
                elif char == '{':
                    depth += 1
                elif char == '}':
                    depth -= 1
                    if depth == 0:
                        break
                end += 1
            props = clean[cursor + 1:end]
            for prop in _ID_BUILDER_OBJECT_PROPS[helper]:
                value_match = re.search(
                    rf'\b{re.escape(prop)}\s*:\s*(?:'
                    r'"([^"\n]+)"|\'([^\'\n]+)\'|`([^`$]+)`)',
                    props,
                )
                if value_match:
                    value = next((value for value in value_match.groups() if value), None)
                    if value:
                        definitions.add(value)

    problems = [
        f'{rel_path}:{line} — #{ident}: нет такого id в разметке'
        for rel_path, line, ident in lookups if ident not in definitions
    ]
    return lookups, definitions, problems


def check_dom_id_contract(r):
    good = {
        'frontend/index.html': '<div id="html-double"></div><div id=\'html-single\'></div>',
        'frontend/login.html': '<main id="login-html"></main>',
        'features/fixture/ids.tsx': (
            '<div id={"jsx-double"} /><div id={\'jsx-single\'} />'
            'const dynamicHtml = `<aside id="template-html"></aside>`;'
            "const node = document.createElement('div'); node.id = 'property-id';"
            "node.setAttribute('id', 'set-attribute-id');"
            'function renderShellHeader(opts) { return `<h2 id="${opts.titleId}"></h2>`; }'
            'function renderModeCard(opts) { return `<button id="${opts.id}"></button>`; }'
            "function createGameShellElements(modalId) { const node = document.createElement('div'); node.id = modalId; }"
            'function renderKeyWarningBox(id) { return `<div id="${id}"></div>`; }'
            "renderShellHeader({ titleId: 'builder-title' });"
            "renderModeCard({ id: 'builder-card' });"
            "createGameShellElements('builder-modal');"
            "renderKeyWarningBox('builder-warning');"
            "document.getElementById('html-double');"
            "document.getElementById(`html-single`);"
            "document.querySelector('#login-html, #jsx-double');"
            "document.querySelectorAll(`.control#jsx-single`);"
            "document.querySelectorAll('#builder-title, #builder-card, #builder-modal, #builder-warning');"
            "node.closest('#template-html');"
            "document.getElementById('property-id');"
            "document.querySelector('#set-attribute-id');"
        ),
    }
    bad = {
        'features/fixture/missing.ts': "document.getElementById('missing-id');",
    }
    _, _, good_problems = _dom_id_contract(good)
    _, _, bad_problems = _dom_id_contract(bad)
    fixture_problems = []
    if good_problems:
        fixture_problems.append(f'верный fixture отклонён: {good_problems}')
    if len(bad_problems) != 1 or 'missing.ts:1 — #missing-id:' not in bad_problems[0]:
        fixture_problems.append(f'ошибочный fixture дал результаты: {bad_problems}')
    r.check('frontend DOM ID contract fixtures', fixture_problems)

    sources = {}
    for page_name in ('index.html', 'login.html'):
        page = FRONTEND_DIR / page_name
        if page.is_file():
            sources[page.relative_to(ROOT).as_posix()] = read(page)
    sources.update({
        path.relative_to(ROOT).as_posix(): read(path)
        for path in FRONTEND_FILES
    })
    lookups, definitions, problems = _dom_id_contract(sources)
    r.check(f'DOM IDs: {len(lookups)} lookups, {len(definitions)} definitions',
            problems)


def _frontend_dependency_violations(files):
    violations = []
    cross_feature_imports = 0
    import_re = re.compile(r"(?:from\s+|import\s*(?:\(\s*)?)['\"]([^'\"]+)['\"]")

    def target_parts(rel_path, specifier):
        if specifier.startswith(('./', '../')):
            resolved = posixpath.normpath(posixpath.join(posixpath.dirname(rel_path), specifier))
            return tuple(part for part in resolved.split('/') if part and part != '.')
        if specifier.startswith('@/'):
            specifier = specifier[2:]
        return tuple(specifier.split('/'))

    for rel_path, source in files.items():
        area = rel_path.split('/', 1)[0]
        for match in import_re.finditer(source):
            target = target_parts(rel_path, match.group(1))
            root = target[0] if target else ''
            forbidden = (
                area == 'shared' and root in {'app', 'features', 'modals', 'pages'}
            ) or (
                area in {'features', 'modals', 'pages'} and root == 'app'
            ) or (
                area == 'modals' and len(target) > 1
                and target[:2] == ('features', 'settings')
            )
            if forbidden:
                line = source.count('\n', 0, match.start()) + 1
                violations.append(f'{rel_path}:{line} imports {"/".join(target)}')
            if area == 'features' and len(target) > 1 and target[0] == 'features':
                source_feature = rel_path.split('/')[1]
                if source_feature != target[1]:
                    cross_feature_imports += 1
                    line = source.count('\n', 0, match.start()) + 1
                    violations.append(
                        f'{rel_path}:{line} imports cross-feature module {"/".join(target)}'
                    )
    return violations, cross_feature_imports


def check_frontend_dependency_direction(r):
    good = {
        'shared/utils/a.ts': "import '../config/constants';",
        'features/gallery/a.ts': "import '../../shared/utils/a';",
        'modals/modalManager.ts': "import '../shared/utils/a';",
        'pages/LoginPage.tsx': "import '../shared/utils/a';",
        'features/gallery/b.ts': "import './galleryController';",
    }
    bad = {
        'shared/bad.ts': "import '../app/init/start';",
        'features/gallery/bad.ts': "import '../../app/init/start';",
        'modals/bad.ts': "import '../app/init/start';",
        'pages/bad.ts': "import '../app/init/start';",
        'modals/settingsBad.ts': "import '../features/settings/modal';",
        'features/gallery/cross.ts': "import '../../features/games/puzzle/puzzleState';",
        'features/settings/cross.ts': "import '../games/gameLaunchers';",
    }
    good_violations, _ = _frontend_dependency_violations(good)
    bad_violations, _ = _frontend_dependency_violations(bad)
    fixture_problems = []
    if good_violations:
        fixture_problems.append(f'valid fixture rejected: {good_violations}')
    if len(bad_violations) != 7:
        fixture_problems.append(f'invalid fixture found {len(bad_violations)} violations')
    r.check('frontend dependency direction fixtures', fixture_problems)
    files = {path.relative_to(FRONTEND_SRC).as_posix(): read(path)
             for path in RUNTIME_TS_FILES}
    violations, cross_count = _frontend_dependency_violations(files)
    r.check('frontend dependency direction', violations)
    r.check(f'cross-feature imports: {cross_count}', [])


def check_quality(r):
    """Регрессионные проверки UI/UX и production-сборки (RULES §4.4)."""
    check_frontend_dependency_direction(r)
    check_dom_id_contract(r)
    # 1. Production React bundle (без react.development.js)
    assets_dir = R34 / 'static' / 'assets'
    r.check('сборка R34: production-версия React (без development.js)',
            _find_dev_react_assets(assets_dir))
    fixture_ok = (
        'react.development.js' in '/* react.development.js */'
        and 'react.development.js' not in '/* react.production.js */'
    )
    r.check('ловец development React (фикстура)',
            [] if fixture_ok else ['фикстура не различила development/production React'])

    # 2. На странице входа ровно/минимум один <h1>
    login_page = FRONTEND_SRC / 'pages' / 'LoginPage.tsx'
    login_text = read(login_page) if login_page.is_file() else ''
    r.check('login: присутствует семантический заголовок <h1>',
            [] if _has_h1_heading(login_text) else [f'{rel(login_page)} — нет <h1>'])
    r.check('ловец <h1> (фикстура)',
            [] if (_has_h1_heading('<h1>Title</h1>') and not _has_h1_heading('<h2>Title</h2>'))
            else ['фикстура не различила <h1> и <h2>'])

    # 3. Запрет нативных window.alert/confirm/prompt в frontend/src
    dialog_problems = []
    for path in RUNTIME_TS_FILES:
        for lineno, line in numbered(path):
            if line.strip().startswith('//'):
                continue
            if _find_native_dialogs(line):
                dialog_problems.append(f'{where(path, lineno)} — нативный диалог вместо ConfirmModal')
    r.check('frontend: без window.alert/confirm/prompt', dialog_problems)
    r.check('ловец нативных диалогов (фикстура)',
            [] if (_find_native_dialogs('window.confirm("x")') and not _find_native_dialogs('showConfirmModal("x")'))
            else ['фикстура не различила window.confirm и showConfirmModal'])

    # 4. Запрет внешнего via.placeholder.com в frontend/src
    ph_problems = []
    for path in RUNTIME_TS_FILES:
        for lineno, line in numbered(path):
            if _find_external_placeholders(line):
                ph_problems.append(f'{where(path, lineno)} — внешний via.placeholder.com вместо локального fallback')
    r.check('frontend: без внешних via.placeholder.com', ph_problems)
    r.check('ловец placeholder URL (фикстура)',
            [] if (_find_external_placeholders('https://via.placeholder.com/600')
                   and not _find_external_placeholders('data:image/svg+xml;utf8,...'))
            else ['фикстура не различила внешний URL и data URI'])

    # 5. Android WebViewHost.java не инжектит <style> с !important
    def _find_style_injection(text):
        return bool(re.search(r"createElement\(['\"]style['\"]\)", text))

    wv_path = ROOT / 'android' / 'app' / 'src' / 'main' / 'java' / 'ru' / 'rule34' / 'gallery' / 'WebViewHost.java'
    wv_text = read(wv_path) if wv_path.is_file() else ''
    search_css = FRONTEND_SRC / 'styles' / 'features' / 'search' / 'search.css'
    search_css_text = read(search_css) if search_css.is_file() else ''
    wv_problems = []
    if _find_style_injection(wv_text):
        wv_problems.append(f'{rel(wv_path)} — инжектит <style> вместо data-platform="android"')
    if 'html[data-platform="android"] .search-container' not in search_css_text:
        wv_problems.append(f'{rel(search_css)} — отсутствует правило html[data-platform="android"] .search-container')
    r.check('android: data-platform вместо инъекции <style>', wv_problems)
    r.check('ловец инъекции <style> (фикстура)',
            [] if (_find_style_injection("document.createElement('style')")
                   and not _find_style_injection("document.documentElement.dataset.platform='android'"))
            else ['фикстура не различила инъекцию <style> и dataset.platform'])

    # 6. Глобальный блок prefers-reduced-motion в primitives.css
    def _has_reduced_motion(text):
        return '@media (prefers-reduced-motion: reduce)' in text

    primitives_css = FRONTEND_SRC / 'styles' / 'primitives.css'
    primitives_css_text = read(primitives_css) if primitives_css.is_file() else ''
    r.check('css: глобальный prefers-reduced-motion в primitives.css',
            [] if _has_reduced_motion(primitives_css_text) else [f'{rel(primitives_css)} — нет @media (prefers-reduced-motion: reduce)'])
    r.check('ловец prefers-reduced-motion (фикстура)',
            [] if (_has_reduced_motion('@media (prefers-reduced-motion: reduce) { }')
                   and not _has_reduced_motion('@media (max-width: 600px) { }'))
            else ['фикстура не различила prefers-reduced-motion'])

    # 7. На главной странице (App.tsx) присутствует семантический заголовок <h1>
    app_tsx = FRONTEND_SRC / 'app' / 'App.tsx'
    app_text = read(app_tsx) if app_tsx.is_file() else ''
    r.check('app: присутствует семантический заголовок <h1>',
            [] if _has_h1_heading(app_text) else [f'{rel(app_tsx)} — нет <h1>'])

    def _find_unwrapped_inits(text):
        return [
            (line_no, line)
            for line_no, line in enumerate(text.splitlines(), 1)
            if not line.lstrip().startswith('import ')
            and re.search(r'\binit[A-Z]\w*\(', line)
            and 'safeInit(' not in line
        ]

    bad_init_fixture = "import { initBroken } from './broken';\ninitBroken();"
    good_init_fixture = (
        "import { initWorking } from './working';\n"
        "safeInit('initWorking', () => initWorking(), undefined);"
    )
    init_fixture_problems = []
    if not _find_unwrapped_inits(bad_init_fixture):
        init_fixture_problems.append('плохая фикстура не нашла init без safeInit')
    if _find_unwrapped_inits(good_init_fixture):
        init_fixture_problems.append('хорошая фикстура сочла защищённый init ошибкой')
    r.check('ловец init без safeInit (фикстуры)', init_fixture_problems)

    unwrapped_inits = _find_unwrapped_inits(app_text)
    r.check(
        'app: все init вызовы защищены safeInit',
        [f'{rel(app_tsx)}:{line_no} — {line.strip()}' for line_no, line in unwrapped_inits],
    )

    # 8. Страница входа использует лёгкий loginI18n (не тянет полный useI18n / en-*.js)
    def _imports_full_i18n(text):
        return bool(re.search(r"from\s+['\"][^'\"]*useI18n['\"]", text))

    login_i18n_problems = []
    if _imports_full_i18n(login_text):
        login_i18n_problems.append(f'{rel(login_page)} — импортирует полный useI18n вместо loginI18n')
    if 'useLoginI18n' not in login_text:
        login_i18n_problems.append(f'{rel(login_page)} — не использует useLoginI18n')
    r.check('login: лёгкий loginI18n вместо полного en-*.js', login_i18n_problems)
    r.check('ловец полного useI18n на /login (фикстура)',
            [] if (_imports_full_i18n("import { useI18n } from '../shared/i18n/useI18n';")
                   and not _imports_full_i18n("import { useLoginI18n } from '../shared/i18n/loginI18n';"))
            else ['фикстура не различила useI18n и useLoginI18n'])

    # 9. Полноэкранные стили имеют fallback 100dvh рядом с 100vh
    def _missing_dvh_fallback(text):
        return ('100vh' in text) and ('100dvh' not in text)

    dvh_problems = []
    for rel_css in ('styles/features/safeScreen/safeScreen.css', 'styles/adaptive.css', 'styles/features/devtools/devpanel.css', 'styles/features/gallery/fullscreen.css'):
        p = FRONTEND_SRC / rel_css
        if p.is_file() and _missing_dvh_fallback(read(p)):
            dvh_problems.append(f'{rel(p)} — есть 100vh без пары 100dvh')
    r.check('css: пара 100dvh на полноэкранных контейнерах', dvh_problems)
    r.check('ловец 100dvh (фикстура)',
            [] if (_missing_dvh_fallback('height: 100vh;')
                   and not _missing_dvh_fallback('height: 100vh; height: 100dvh;'))
            else ['фикстура не различила 100vh без/с 100dvh'])

    # 10. Потолок (ratchet) на рост : any / as any и innerHTML в frontend/src
    any_re = re.compile(r':\s*any\b|\bas\s+any\b')
    inner_re = re.compile(r'\.innerHTML\s*[\+=]?=')
    any_total = 0
    inner_total = 0
    for path in list(FRONTEND_SRC.rglob('*.ts')) + list(FRONTEND_SRC.rglob('*.tsx')):
        content = read(path)
        any_total += len(any_re.findall(content))
        inner_total += len(inner_re.findall(content))
    ratchet_problems = []
    if any_total > 452:
        ratchet_problems.append(f'frontend/src — рост числа any: {any_total} > 452')
    if inner_total > 226:
        ratchet_problems.append(f'frontend/src — рост числа innerHTML: {inner_total} > 226')
    r.check(f'frontend: без роста any ({any_total}/452) и innerHTML ({inner_total}/226)', ratchet_problems)
    r.check('ловец any/innerHTML (фикстура)',
            [] if (any_re.search('const x: any = 1;')
                   and not any_re.search('const x: string = "1";')
                   and inner_re.search('el.innerHTML = html;')
                   and not inner_re.search('el.textContent = txt;'))
            else ['фикстура не различила any/innerHTML'])



# ---------------------------------------------------------------------------
# Точка входа
# ---------------------------------------------------------------------------

def check_typescript_unit_tests(r):
    test_files = sorted((ROOT / 'tests').glob('*.test.ts'))
    if not test_files:
        r.check('TS tests', ['tests/*.test.ts не найдены'])
        return
    if not node() or not esbuild_bin():
        for path in test_files:
            r.skip(f'TS tests: {path.name} — node или esbuild не найден')
        return

    for test_path in test_files:
        name = f'TS tests: {test_path.name}'
        runtime = 'web' if test_path.name == 'webHosting.test.ts' else 'local'
        api_base = 'https://rule34-gallery-api.rule34-gallery.workers.dev' if runtime == 'web' else ''
        with tempfile.TemporaryDirectory(prefix='r34-ts-test-') as temp_dir:
            bundled = Path(temp_dir) / f'{test_path.stem}.test.mjs'
            ok, build_error = bundle_ts_to_mjs(
                test_path, bundled, runtime=runtime, api_base=api_base,
            )
            if not ok:
                r.check(name, [f'esbuild failed: {build_error}'])
                continue
            env = os.environ.copy()
            env['VITE_RUNTIME'] = runtime
            env['VITE_API_BASE'] = api_base
            try:
                result = subprocess.run(
                    [node(), '--test', str(bundled)],
                    cwd=ROOT,
                    env=env,
                    capture_output=True,
                    timeout=180,
                )
                output = (
                    result.stdout.decode('utf-8', 'replace')
                    + result.stderr.decode('utf-8', 'replace')
                ).strip()
                problems = [] if result.returncode == 0 else [
                    f'node --test exited {result.returncode}:\n{output[-6000:]}'
                ]
            except Exception as exc:                  # noqa: BLE001
                problems = [exception_place(exc)]
            r.check(name, problems)

GROUPS = [
    ('python', 'PYTHON', check_python),
    ('services', 'СЕРВИСЫ', check_services),
    ('inline', 'INLINE-СТИЛИ', check_inline),
    ('assets', 'СТАТИКА', check_assets),
    ('js', 'TS/JS: МОДУЛИ', check_js),
    ('i18n', 'ПЕРЕВОДЫ', check_i18n),
    ('ts-tests', 'TYPESCRIPT TESTS', check_typescript_unit_tests),
    ('console', 'КОНСОЛЬ', check_console),
    ('panel', 'СЛУЖЕБНАЯ ПАНЕЛЬ', check_panel),
    ('games', 'МЕНЮ ИГР', check_games),
    ('quality', 'КАЧЕСТВО', check_quality),
    ('dead', 'МЁРТВЫЙ КОД', check_dead),
    ('launchers', 'ЛАУНЧЕРЫ', check_launchers),
    ('data', 'ЛОКАЛЬНЫЕ ДАННЫЕ', check_data),
    ('live', 'ЖИВОЙ СЕРВЕР', check_live),
]


class Options:
    def __init__(self):
        self.fast = False
        self.verbose = False
        self.strict = False


def preset_lang(argv):
    """Язык вывода: --lang важнее выбора в приложении.

    Без флага берём тот язык, который пользователь выбрал в интерфейсе:
    его хранит R34/.secrets/language.json ({"lang": "ru" | "en"}).
    Файла нет или там что-то чужое — 'en', как и у сервера по умолчанию.
    Язык нужен до разбора аргументов: от него зависит текст --help.
    """
    for index, arg in enumerate(argv):
        if arg in ('--lang', '-l') and index + 1 < len(argv):
            value = argv[index + 1]
            return value if value in ('ru', 'en') else 'ru'
        if arg.startswith('--lang='):
            value = arg.split('=', 1)[1]
            return value if value in ('ru', 'en') else 'ru'
    saved = saved_language()
    return saved if saved in ('ru', 'en') else 'en'


def parse_args(argv=None):
    parser = argparse.ArgumentParser(
        prog='run_tests.py', description=_('Проверки Rule34 Gallery.'))
    parser.add_argument('--fast', action='store_true',
                        help=_('без HTTP-прогона и node --check'))
    parser.add_argument('--only', metavar=('GROUPS' if LANG == 'en' else 'ГРУППЫ'),
                        help=_('только эти группы, через запятую'))
    parser.add_argument('--list', action='store_true', help=_('список групп'))
    parser.add_argument('--strict', action='store_true',
                        help=_('пропуски считать провалом'))
    parser.add_argument('--verbose', '-v', action='store_true',
                        help=_('время групп и все проблемы'))
    parser.add_argument('--lang', '-l', choices=('ru', 'en'), default=LANG,
                        metavar='ru|en',
                        help=_('язык вывода: ru или en (по умолчанию — из настроек)'))
    parser.add_argument('--pause', action='store_true',
                        help=_('ждать Enter в конце'))
    parser.add_argument('--no-pause', action='store_true',
                        help=_('не ждать Enter'))
    return parser.parse_args(argv)


def selected(only):
    keys = [key for key, _, _ in GROUPS]
    if not only:
        return keys
    picked = [part.strip().lower() for part in only.replace(' ', ',').split(',')]
    unknown = [part for part in picked if part not in keys]
    if unknown:
        ui.error(_('Неизвестные группы: ') + ', '.join(unknown))
        ui.info(_('Есть: ') + ', '.join(keys))
        return None
    return [key for key in keys if key in picked]


def main(argv=None):
    global LANG
    LANG = preset_lang(argv if argv is not None else sys.argv[1:])
    args = parse_args(argv)
    LANG = args.lang

    if args.list:
        ui.banner(LANG, _('проверки проекта'))
        ui._out()
        for key, title, _check in GROUPS:
            ui._out('  ' + ui.paint(key.ljust(12), ui.GREY, bold=True) + _(title))
        ui._out()
        return 0, args

    keys = selected(args.only)
    if keys is None:
        return 2, args

    opts = Options()
    opts.fast, opts.verbose, opts.strict = args.fast, args.verbose, args.strict
    runner = Runner(opts)

    started = time.time()
    ui.banner(LANG, _('проверки проекта'))
    ui._out()
    ui._out('  ' + ui.paint(str(ROOT), ui.GREY))

    for key, title, func in GROUPS:
        if key not in keys:
            continue
        runner.start(title)
        try:
            func(runner)
        except Exception as exc:                    # noqa: BLE001
            # Падение самой проверки — тоже провал, но с адресом причины.
            runner.check('проверка выполнилась', [exception_place(exc)])
        runner.finish()

    return runner.summary(time.time() - started), args


def want_pause(args):
    if args.no_pause:
        return False
    if args.pause:
        return True
    return sys.stdin.isatty() and sys.stdout.isatty()


if __name__ == '__main__':
    try:
        code, parsed = main()
    except KeyboardInterrupt:
        ui._out()
        code = 130
    else:
        if want_pause(parsed):
            try:
                print()
                input(_('  Нажмите Enter, чтобы закрыть окно... '))
            except (EOFError, KeyboardInterrupt):
                pass
    sys.exit(code)
