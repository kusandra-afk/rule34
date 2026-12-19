<div align="center">

**🇷🇺 Русский** &nbsp;•&nbsp; [🇬🇧 English](README.en.md)

# 🟥 R34 Gallery

**Локальная галерея-поисковик для rule34.xxx со своим интерфейсом, темами и играми.**

![Python](https://img.shields.io/badge/Python-3.8%2B-3776AB?style=flat-square&logo=python&logoColor=white)
![Flask](https://img.shields.io/badge/Flask-3.x-000000?style=flat-square&logo=flask&logoColor=white)
![Deps](https://img.shields.io/badge/backend-6%20pip%20packages-2ea44f?style=flat-square)
![Platform](https://img.shields.io/badge/Android%20%C2%B7%20Windows%20%C2%B7%20Linux%20%C2%B7%20macOS-supported-2ea44f?style=flat-square)
![Local](https://img.shields.io/badge/self--hosted-local%20only-8b5cf6?style=flat-square)
![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)
![Age](https://img.shields.io/badge/18%2B-NSFW-c0392b?style=flat-square)

</div>

> [!WARNING]
> **18+** Проект показывает контент для взрослых и не предназначен для несовершеннолетних.
> Это **неофициальный клиент**: он не связан с rule34.xxx и его администрацией. Весь контент
> принадлежит его правообладателям, ответственность за использование — на вас. Проверьте,
> что просмотр такого контента законен в вашей стране.

Проект родился из простого раздражения: готовые сайты не устраивали ни интерфейсом, ни
скоростью, ни поведением на телефоне. Поэтому здесь свой фронтенд, свои темы и полностью
локальный сервер — данные и ключи не покидают вашу машину.

<details>
<summary><b>Содержание</b></summary>

- [Скриншоты](#-скриншоты)
- [Что внутри](#-что-внутри)
- [Быстрый старт](#-быстрый-старт)
- [Параметры запуска](#️-параметры-запуска)
- [Игры](#-игры)
- [Язык интерфейса](#-язык-интерфейса)
- [Темы и оформление](#-темы-и-оформление)
- [Данные и приватность](#-данные-и-приватность)
- [Структура проекта](#-структура-проекта)
- [Проверки](#-проверки)
- [Решение проблем](#-решение-проблем)
- [Сборка APK](#-сборка-apk)
- [Обновление](#-обновление)
- [Кто это написал](#-кто-это-написал)
- [Участие](#-участие)

</details>

---

## 📸 Скриншоты

> Превью в ленте на снимках размыты: в репозиторий не попадает откровенный контент.

**ПК**

| Галерея | Избранное |
|---|---|
| ![Галерея на ПК](docs/screenshots/desktop-gallery.png) | ![Избранное на ПК](docs/screenshots/desktop-favorites.png) |

| Информация о медиа | Настройки |
|---|---|
| ![Информация о медиа](docs/screenshots/desktop-media-info.png) | ![Настройки](docs/screenshots/desktop-settings.png) |

| Выбор игры | Пазл |
|---|---|
| ![Выбор игры](docs/screenshots/desktop-game-select.png) | ![Пазл](docs/screenshots/desktop-puzzle.png) |

**Телефон**

| Галерея | Избранное | Настройки |
|---|---|---|
| <img src="docs/screenshots/mobile-gallery.png" alt="Галерея на телефоне" width="260"> | <img src="docs/screenshots/mobile-favorites.png" alt="Избранное на телефоне" width="260"> | <img src="docs/screenshots/mobile-settings.png" alt="Настройки на телефоне" width="260"> |

| Информация о медиа | Выбор игры | Пазл |
|---|---|---|
| <img src="docs/screenshots/mobile-media-info.png" alt="Информация о медиа на телефоне" width="260"> | <img src="docs/screenshots/mobile-game-select.png" alt="Выбор игры на телефоне" width="260"> | <img src="docs/screenshots/mobile-puzzle.png" alt="Пазл на телефоне" width="260"> |

---

## ✨ Что внутри

| | Раздел | Возможности |
|---|---|---|
| 🔎 | **Поиск** | Поиск по тегам с подсказками, исключение тегов, фильтр по score, «только GIF», случайный поиск, бесконечная лента, автодополнение |
| 🖼 | **Галерея** | Сетка с настраиваемым числом колонок, скруглением и рамкой карточек, эффекты наведения, предзагрузка, полноэкранный просмотр, видео-плеер, VR-режим 360°/180° |
| ⭐ | **Избранное** | Сохранение постов, фильтрация, быстрый доступ из отдельного режима |
| 🎨 | **Внешний вид** | Готовые пресеты тем, свой акцентный цвет, шрифт и масштаб, стиль шапки, свой логотип, экспертный редактор стилей |
| 📖 | **Инструктаж** | Встроенная памятка в настройках: как работают теги, фильтры и основные параметры |
| 🎮 | **Игры** | Пазл с офлайн- и онлайн-режимом, «Больше/меньше» (экспериментально) |
| 📱 | **Мобильный режим** | Нижняя навигация, адаптивные настройки, режим для слабых устройств, экономия трафика |
| 🔐 | **Приватность** | Ключи API шифруются на диске, сессионная cookie, «безопасный экран» по горячей клавише, без телеметрии |
| ☁️ | **Синхронизация** | Необязательная синхронизация избранного и пройденных пазлов через Turso (SQLite в облаке) |

---

## 🚀 Быстрый старт

**Требования:** Python 3.8+ (на Windows — с галочкой *Add python.exe to PATH*),
необязательно `node` — он нужен только для проверок JS и словарей в `tests/`.

### Android (Termux)

```bash
# 1. Дать Termux доступ к файлам (один раз)
termux-setup-storage

# 2. Найти папку проекта и перейти в неё
find /storage/emulated/0 -type d -name "rule34" | head -n 1
cd /storage/emulated/0/ПУТЬ/К/rule34

# 3. Запуск: доустановит зависимости и поднимет сервер
sh run_termux.sh
```

> Первый запуск долгий: Termux ставит Python, Rust и Clang, а потом собирает
> криптографические пакеты. Дальше запуск занимает секунды.

### Windows

1. Установите [Python 3.8+](https://www.python.org/downloads/windows/) — при установке
   отметьте **Add python.exe to PATH**.
2. Запустите `run_windows.bat` — он проверит Python, поставит зависимости и стартует сервер.

### Linux / macOS

```bash
pip install -r requirements.txt
python server.py
```

### Открыть в браузере

```
http://127.0.0.1:3000
```

Телефон или другой ПК в той же сети — по адресу `http://<ip-в-сети>:3000` (сервер печатает
его при запуске). Для этого нужен режим `lan`, см. ниже.

При первом открытии попросит **user_id** и **API-ключ rule34**. Оба берутся в
[настройках аккаунта rule34.xxx](https://rule34.xxx/index.php?page=account&s=options)
(нужен вход; чтобы появился `api_key`, поставьте галочку **Generate New Key** и нажмите **Save**) — пошаговая
подсказка есть прямо на странице входа. Ключи хранятся зашифрованными в `R34/.secrets/`.
Выйти и сбросить сохранённые ключи можно по адресу `/logout`.

> Команды в блоках выше — шпаргалка для терминала, их запускаете вы сами. Скрипты
> `run_termux.sh` и `run_windows.bat` тоже запускаются вручную, каждый в своей системе.

---

## ⚙️ Параметры запуска

| Флаг | Что делает |
|---|---|
| `--port`, `-p` | Порт (по умолчанию `3000`) |
| `--host`, `-H` | Адрес привязки; перебивает выбор режима |
| `--mode`, `-m` | `local` — только этот компьютер (`127.0.0.1`), `lan` — доступ из локальной сети (`0.0.0.0`) |
| `--lang`, `-l` | Язык интерфейса: `ru` или `en`. Сохраняется и используется при следующих запусках |
| `--https` | HTTPS с самоподписанным сертификатом. Нужен для гироскопа и WebXR с телефона: браузеры отдают их только в защищённом контексте |

При самом первом запуске сервер спросит язык (`1` — русский, `2` — English), а затем режим
доступа (`1` — только этот компьютер, `2` — вся локальная сеть). Язык сохраняется, поэтому
второй раз его никто не спросит.

```bash
python server.py --mode lan --https --port 3000
```

---

## 🎮 Игры

**Как открыть:** нажмите **5 раз по заголовку сайта** — откроется окно выбора игры.

### 🧩 Пазл

Картинка из галереи режется на фрагменты, есть несколько уровней сложности, таймер,
перемешивание и сбор прогресса. Работает и офлайн, и вдвоём-вчетвером по сети.

### 🌐 Онлайн

- **Транспорт** — WebRTC, поэтому между устройствами в разных сетях (за NAT) может
  понадобиться TURN-релей: ключ Metered вводится в окне онлайн-игры, вместе с инструкцией.
- **Сигналинг** — публичный брокер PeerJS (`0.peerjs.com`). Если он недоступен у вашего
  провайдера, комната не создастся: приложение покажет `Lost connection`. Помогает VPN.

### 🎲 Больше/меньше

Экспериментальная игра внутри того же окна. Разработка остановлена — работает нестабильно,
желающие могут довести до ума.

---

## 🌐 Язык интерфейса

Интерфейс переключается между русским и английским без перезагрузки страницы —
**Настройки → Система и данные → Язык интерфейса**. Выбор сохраняется в браузере, в общих
настройках и на сервере, так что он приезжает и на другие устройства.

Язык старта сервера лежит в `R34/.secrets/language.json`. Удалите этот файл, если хотите,
чтобы при следующем запуске сервер снова спросил язык; либо задайте его флагом `--lang en`.

Английские строки живут в [R34/static/js/i18n/locales/en.js](R34/static/js/i18n/locales/en.js):
словарь — это пары «русский текст → английский». Основная часть интерфейса переведена;
если какая-то подсказка осталась на русском — достаточно добавить одну строку в этот файл,
менять разметку не нужно.

---

## 🎨 Темы и оформление

В настройках есть готовые **пресеты тем** (они меняют и фон, и акцентные цвета сразу) и
**свой акцентный цвет** для точечной подстройки. Плюс: шрифт интерфейса и базовый масштаб,
вид шапки, свой логотип, скругление и рамка карточек, интенсивность свечения, скорость
анимаций и экспертный редактор стилей для тонкой правки.

---

## 🔐 Данные и приватность

- Сервер слушает только вашу машину или вашу сеть — никаких внешних сервисов для работы
  галереи не требуется.
- API-ключ rule34 хранится зашифрованным в `R34/.secrets/` и не отдаётся в браузер.
- Доступ к пользовательским ручкам `/api/*` прикрыт cookie-сессией: посторонний компьютер в
  той же сети не прочитает настройки и избранное, не проходя страницу входа.
- Телеметрии и аналитики нет. Turso включается вручную и только по вашему токену.
- Внешние соединения бывают только там, где без них нельзя: запросы к rule34.xxx,
  сигнальный брокер PeerJS и TURN-релей Metered (если вы указали ключ).

> **Не выкладывайте папку `R34/.secrets/` в публичный репозиторий** — там ваши ключи,
> избранное и настройки.

---

## 🗂 Структура проекта

Ниже — карта репозитория по назначению. Для каждого ключевого файла указано,
что именно он отвечает и почему находится в этой папке.

### Краткая карта

| Папка / файл | Назначение |
|---|---|
| `server.py` | Точка входа Python-сервера, маршрутизация, режимы сети и запуск. |
| `R34/` | Web SPA и статические assets приложения. |
| `handlers/` | HTTP-слой и адаптеры backend-маршрутов. |
| `services/` | Доменная логика избранного, пазлов и безопасного экрана. |
| `android/` | Android shell на Chaquopy + WebView и packaging assets. |
| `tests/` | Регрессионный набор и проверка целостности проекта. |

### Дерево проекта

```text
Rule34-WIP-main/
├── server.py                 # Flask-сервер и точка входа
├── requirements.txt          # зависимости Python
├── requirements.lock         # закрепленный набор зависимостей
├── run_windows.bat           # запуск сервера на Windows
├── run_termux.sh             # запуск сервера в Termux
├── R34/                      # веб-клиент и локальные пользовательские данные
│   ├── index.html            # основная SPA-оболочка
│   ├── login.html            # форма входа по user_id/API key
│   └── static/
│       ├── css/              # стили приложения и feature-модули
│       └── js/               # ES-модули приложения
├── handlers/                 # HTTP-маршруты и backend-adapters
├── services/                 # доменная логика backend
├── android/                  # Android shell и asset sync
├── tests/                    # проверки и baseline-тесты
├── game_data/                # кэш данных игр
├── safe_screen/              # файлы Safe Screen
├── build/, dist/             # артефакты сборки
└── LICENSE                   # лицензия проекта
```

### Backend

| Файл | Роль |
|---|---|
| `server.py` | Создает приложение, подключает routes/services и запускает сервер. |
| `handlers/auth_routes.py` | Вход/выход, сессии, страницы и auth-cookie. |
| `handlers/proxy_routes.py` | Ограниченный proxy к разрешенным Rule34 endpoint'ам. |
| `handlers/user_routes.py` | HTTP-интерфейс settings, избранного и данных пазлов. |
| `handlers/safescreen_routes.py` | API и файлы режима Safe Screen. |
| `handlers/game_routes.py` | Классификация персонажей и предзагрузка игровых данных. |
| `handlers/room_routes.py` | Поиск и управление multiplayer-комнатами. |
| `handlers/startup_sync.py` | Синхронизация и подготовка при старте сервера. |
| `handlers/turso_handler.py` | Транспорт и операции синхронизации Turso. |
| `handlers/core_utils.py` | Credentials, crypto/files, кэш и сетевые политики. |
| `handlers/storage_utils.py` | Атомарное хранение настроек и валидация ключей. |
| `handlers/crypto_utils.py` | Шифрование и расшифровка API-ключа. |
| `handlers/cache_utils.py` | Кэширование и работа с cache-маркерами. |
| `handlers/network_utils.py` | Общие сетевые утилиты backend. |
| `handlers/console_ui.py` | Консольный интерфейс запуска и диагностики. |
| `handlers/puzzle_store.py` | Хранилище persisted-данных пазлов. |
| `services/favorites.py` | Правила merge/merge conflict избранного. |
| `services/puzzles.py` | Доменная логика данных и ошибок пазлов. |
| `services/safe_screen.py` | Расширения и политика Safe Screen. |
| `services/errors.py` | Единые доменные ошибки backend. |

### Frontend: точки входа и основные assets

| Путь | Роль |
|---|---|
| `R34/index.html` | Основная SPA-оболочка галереи, поиска, settings и игр. |
| `R34/login.html` | Login flow и ввод user_id/API key. |
| `R34/.secrets/` | Локальные credentials/settings; не публиковать. |
| `R34/static/js/main.js` | Bootstrap приложения, глобальный фасад и wiring интерфейса. |
| `R34/static/js/api.js` | HTTP/proxy-клиент и API-ошибки. |
| `R34/static/js/icons.js` | Общие SVG-иконки приложения. |
| `R34/static/js/` | Корневые utilities и runtime-модули. |

### Frontend: CSS-домены

| Путь | Роль |
|---|---|
| `base.css` | Токены, reset, типографика, табы приложения и базовые keyframes. |
| `primitives.css` | Общие кнопки, переключатели, loader/error, утилиты, эффекты и анимации. |
| `search.css` | Панель поиска, компактная полоска, счётчик, активные теги и теги-чипсы. |
| `gallery.css` | Core-сетка галереи, карточки и избранное. |
| `fullscreen.css` | Shell и controls полноэкранного viewer. |
| `controls.css` | Медиа-контролы, громкость и card-controls. |
| `adaptive.css` | Базовые responsive-переопределения: планшеты, fullscreen, основная мобильная раскладка. |
| `ui.css` | Небольшой остаток shared UI primitives после CH-014. |
| `pagination.css` | Пагинация и кнопки страниц. |
| `lobby.css` | Shared shell игровых лобби. |
| `guess.css` | Единый feature-домен игры «Больше / Меньше». |
| `devpanel.css` | Стили служебной developer-панели. |
| `downloadButton.css` | Кольцо прогресса и состояния скачивания. |
| `components/` | Shared UI-компоненты: forms/confirm/instruction/fullscreen/media metadata/details/source/toast. |
| `features/settings*.css` | Shell, tabs, search, rows, duration, optimization, advanced, expert и PC-settings. |
| `features/settingsModal.css` | Modal/scroll overrides settings, вынесенные из search.css. |
| `features/settingsPreview.css` | Live preview оформления и mobile toolbar. |
| `features/searchEffects.css` | Энергетические effects фокуса поиска и тегов. |
| `features/searchSuggestions.css` | Выпадающие suggestions и keyboard-active states. |
| `features/searchBar.css` | Строка поиска, кнопка режима тегов (+ / -), исключение и поведение компактной шапки. |
| `features/lobbyMenu.css` | Меню и карточки игровых режимов. |
| `features/lobbyControls.css` | Dropdown/toggle/checkbox controls lobby. |
| `features/favoritesToolbar.css` | Toolbar избранного и selector колонок. |
| `features/galleryCard.css` | Shell карточки галереи и grid states. |
| `features/galleryInspector.css` | Multi-column inspector карточки. |
| `features/safeScreen.css` | Overlay, settings и file list Safe Screen. |
| `features/tutorial.css` | Tutorial badge и modal. |
| `features/puzzle*.css` | Отдельные Puzzle feature-модули: setup/library/lobby/online/results/HUD. |
| `responsive/adaptiveScreens.css` | Мобильная навигация, мультиколоночный режим, малые/большие экраны и low-power производительность (вынесено из adaptive.css). |
| `responsive/puzzle.css` | Responsive Puzzle breakpoints/orientation. |

### Frontend: JavaScript-домены

| Папка / файл | Роль |
|---|---|
| Корневые модули `utils.js`, `storage.js`, `scrollState.js`, `backgroundPause.js`, `clipboard.js`, `mediaDownload.js`, `multiplayer.js`, `tursoSync.js`, `login.js` | Общие utilities верхнего уровня: storage и state, пауза фона (с явным resume-handler), clipboard/download, multiplayer, синхронизация и login. |
| `components/` | Карточки, gallery/search/media, favorites, Safe Screen (получает галерею через `bindGallery`), puzzle/guess и dev-инструменты. `videoPlayer.js` хранит активные плееры в локальном реестре модуля. `guessGame.js` получает галерею через `getGallery`. |
| `components/expert/` | Expert Styles Editor: `expertVariableDefinitions.js` (переменные и пресеты), `expertVariableUtils.js` (разбор значений и справка), `expertEditorRenderer.js` (рендер редактора). |
| `components/fullscreen/` | Fullscreen viewer: `fullscreenMedia.js` (сборка и вход слайда), `fullscreenVideoSlide.js` (видео-слайд), `fullscreenImageSlide.js` (фото и слайдшоу), `fullscreenInfoPanel.js` (панель информации), `fullscreenSlides.js` (экраны загрузки/конца и loader), `fullscreenGestures.js` (жесты, клавиатура и колесо). |
| `controllers/` | `galleryController.js` (загрузка и пагинация ленты) и `modeController.js` (режимы «Галерея»/«Избранное»; получает `gallery`, `tagSearch` и `galleryController` параметрами). |
| `features/` | Feature runtime: `galleryRuntime.js`, `settingsRuntime.js`, `gameLaunchers.js` (`setGameServices` передаёт галерею и поиск тегов в ленивые игры), `gameTrigger.js`, `compactHeader.js`, `devPanel.js` (`getDevPanel`/`ensureDevPanel`, панель получает галерею колбэком), `expertStylesEditor.js`, `interactionEnhancements.js`, `mobileNavigation.js`, `rangeGradients.js`. |
| `gallery/` | Layout, inspector, media loading, render/feed, video state и virtualization галереи. |
| `init/` | Startup bootstrap: `initSafeScreen.js` создаёт и возвращает Safe Screen, `initServerSync.js` запускает серверную синхронизацию. |
| `modals/` | `modalManager.js`, `settingsModal.js`, `tutorialModal.js`, `gameChoiceModal.js`, `confirmModal.js`, `excludedTagsSync.js`. |
| `puzzle/` | DOM/grid/geometry/UI Puzzle, загрузка (`puzzleLoader.js`), размер поля (`puzzleBoardSize.js`), швы (`puzzleJigsaw.js`), инициализация (`puzzleInit.js`), рендер (`puzzleBoardRender.js`), действия поля (`puzzleBoardActions.js`), кооп (`puzzleCoop.js`), победа (`puzzleWin.js`), модалки (`puzzleLibraryModal.js`, `puzzleStatsModal.js`, `puzzleFullImage.js`, `puzzleModalUtils.js`), storage/session/audio/confetti и online sync. Online UI берёт галерею из `onlineMgr.game.gallery`. |
| `state/` | Явные API состояния: `puzzleState.js` (активный пазл, флаг активности, force-load и загрузчик постов для пазла) и `safeScreenState.js` (экземпляр и активность Safe Screen). Общего `appRefs` больше нет. |
| `settings/` | Settings tabs и интеграции API/appearance/app update/language/system. `settingsTabs.js` берёт перевод из `i18n.js`; `backupSettings.js` получает `tagSearch` и `galleryController` явными колбэками. |
| `settings/appearance/` | Модули оформления: `appearanceAccent.js`, `appearanceLayoutControls.js`, `appearanceThemeControls.js`, `appearanceGalleryControls.js`, `appearanceBehaviorControls.js`, `appearanceTurso.js`, `appearancePreview.js`, `appearanceReset.js`. |
| `theme/` | Theme presets, manager и adaptive text. |
| `i18n/` | Локализация и словари RU/EN. |
| `effects/ripple.js` | Ripple-эффект интерактивных элементов. |
| `utils/toast.js` | Общие toast-уведомления. |
| `vendor/peerjs.min.js` | PeerJS-клиент для multiplayer-сценариев. |

### Прочее

| Путь | Роль |
|---|---|
| `game_data/` | Локальный кэш игровых данных. |
| `safe_screen/` | Файлы и assets режима Safe Screen. |
| `android/` | Android shell: Chaquopy/WebView и sync web assets. |
| `build/`, `dist/` | Служебные артефакты сборки и distribution output. |
| `tests/run_tests.py` | Строгая самопроверка проекта и ownership guards. |
| `tests/README.md` | Описание режимов и сценариев тестового набора. |

---

## 🧯 Решение проблем

| Проблема | Что делать |
|---|---|
| `Lost connection to server` при создании комнаты | Брокер PeerJS недоступен (блокировка провайдера/Cloudflare). Включите VPN или попробуйте позже |
| Онлайн не соединяется между разными сетями | Нужен TURN-ключ Metered — вводится в окне онлайн-игры |
| Порт занят | `python server.py --port 3001` |
| Телефон не открывает адрес `192.168.*` | Сервер запущен в режиме `local`. Запустите с `--mode lan` |
| Браузер ругается на сертификат | Он самоподписанный и локальный: «Дополнительно» → «Перейти на сайт». Предупреждение принимается один раз |
| Не работают гироскоп и VR с телефона | Нужен `--https` или доступ через `localhost` |
| Просит вход заново / не пускает | Откройте `/logout` и введите `user_id` с API-ключом заново |
| Подлагивает на слабом телефоне | Включите «Режим для слабых устройств», уменьшите число колонок и предзагрузку карточек |

---

## 🧪 Проверки

В проекте есть самопроверяющийся набор тестов — один файл `tests/run_tests.py`,
только стандартная библиотека Python; сам набор не запускает Playwright/реальный
браузер и browser-аудит дополняет отдельно. Он сам обходит проект (страницы,
Python, JS, CSS, JSON, переводы), сам находит точки входа и на каждый провал
показывает файл, строку и причину.

```bash
python tests/run_tests.py             # всё (~11 с)
python tests/run_tests.py --fast      # без HTTP-прогона и node --check
python tests/run_tests.py --lang en   # вывод по-английски
```

Язык вывода по умолчанию берётся из настроек приложения (`R34/.secrets/language.json`),
`--lang ru|en` переопределяет его. Подробнее — в [tests/README.md](tests/README.md)
(английский: [tests/README.en.md](tests/README.en.md)).

---

## 📦 Сборка APK

Android-приложение — оболочка на Chaquopy и WebView. Python-сервер и веб-клиент копируются внутрь APK при сборке.

Что нужно:

- JDK 17;
- Android SDK с platform 35 и build-tools 35 (Android Studio или Android command-line tools);
- полный Python 3.12 с `venv` и `pip` в `PATH` (embeddable-пакет Python не подходит: в нём нет виртуального окружения, и Chaquopy не находит свои пакеты);
- переменная `ANDROID_HOME` или файл `android/local.properties` со строкой `sdk.dir=...`.

Сборка из папки проекта:

```bash
cd android
./gradlew :app:assembleRelease --console=plain
```

На Windows:

```bat
cd android
gradlew.bat :app:assembleRelease --console=plain
```

Перед сборкой задача `copyAppFiles` сама копирует `server.py`, `handlers/`, `services/` и `R34/` в `android/app/src/main/assets/project`. Папка `R34/.secrets/` в APK не попадает. Первая сборка скачивает зависимости Gradle и Python-пакеты Chaquopy — нужен интернет.

Готовые файлы:

- `android/app/build/outputs/apk/release/app-release.apk` — release-сборка;
- `android/app/build/outputs/apk/debug/app-debug.apk` — dev-сборка (`./gradlew :app:assembleDebug`). Если задан ключ release, она подписывается тем же ключом и ставится поверх release.

Версия задаётся в `android/app/build.gradle`: `versionName` — SemVer (например, `0.2.1`), `versionCode` — целое число, которое растёт с каждым релизом (иначе Android не установит APK как обновление).

Для подписи создайте `android/keystore.properties` (он в `.gitignore`):

```properties
storeFile=keystore/rule34.jks
storePassword=...
keyAlias=r34
keyPassword=...
```

`storeFile` указывается относительно папки `android/`. Проверить готовую подпись:

```bash
apksigner verify --print-certs android/app/build/outputs/apk/release/app-release.apk
```

---

## 🔄 Обновление

```bash
# в папке проекта
git pull
cd R34/.secrets && python -c "import json; print(json.load(open('language.json')))"  # настройки на месте
```

- Локальные данные (`R34/.secrets/`, `game_data/`) при обновлении не трогаются —
  они не в репозитории, поэтому `git pull` их не затрёт.
- Если после обновления сервер не стартует, удалите `R34/.secrets/language.json` —
  при следующем запуске он снова спросит язык и режим доступа.
- Проверить, что всё на месте, можно прогоном `python tests/run_tests.py`.

---

## 🤖 Кто это написал

Проект писали ИИ-модели. Этот README тоже написан ИИ.

- **DeepSeek**
- **Beam 1.0** (немного)
- **Claude**
- **GitHub Copilot**
- **ChatGPT**
- **Gemini**
- **Grok**
- **Qwen**
- Автор проекта — немного, в самом начале создания.

Модели работали бесплатно (кроме Claude), поэтому код местами неровный.

---

## 🤝 Участие

Проект полностью написан бесплатными ИИ-моделями (кроме Claude) — отсюда местами неровный код. Если нашли
баг или хотите что-то улучшить: форк, правка, pull request. Любая помощь приветствуется —
это и есть причина, по которой проект открыт.
