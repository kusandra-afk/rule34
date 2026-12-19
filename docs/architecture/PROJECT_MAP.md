# Карта проекта Rule34 Gallery

> Актуальная карта структуры и потоков данных. Документ описывает текущее состояние,
> а не желаемую архитектуру; целевые границы и порядок рефакторинга — в
> [AUDIT_RULES.md](./AUDIT_RULES.md) и [CHANGE_REGISTER.md](./CHANGE_REGISTER.md).

## 1. Назначение и runtime-контур

Rule34 Gallery — локальный клиент для Rule34 с собственным Flask-сервером,
SPA-интерфейсом и Android-оболочкой. Основной сценарий:

1. `server.py` создаёт Flask-приложение и регистрирует Blueprint'ы.
2. Пользователь входит через `R34/login.html`, credentials сохраняются в
   `R34/.secrets/`, а сессионная cookie отмечает браузер как авторизованный.
3. `R34/index.html` загружает `R34/static/js/main.js`, который собирает галерею,
   поиск, избранное, настройки, темы и игры.
4. Frontend обращается к `/api/*` и `/proxy`; backend читает локальные данные,
   выполняет запросы к Rule34 и опционально синхронизирует данные с Turso.
5. Android запускает тот же Python-проект внутри Chaquopy, обслуживает его на
   localhost через WebView и добавляет native bridges для скачивания, обновления,
   fullscreen и clipboard.

## 2. Дерево ответственности

```text
Rule34-WIP-main/
├── server.py                  # Flask app, startup, CLI, TLS, blueprint registration
├── services/                  # правила домена без HTTP: favorites, puzzles, safe_screen
├── handlers/                  # HTTP-слой и общие backend-утилиты
│   ├── core_utils.py          # credentials, crypto, files, caches, network policy
│   ├── auth_routes.py         # login/logout/session/pages
│   ├── proxy_routes.py        # allowlisted Rule34 proxy
│   ├── user_routes.py         # settings/favorites/puzzle data (тонкий HTTP-слой)
│   ├── safescreen_routes.py   # safe-screen files (тонкий HTTP-слой)
│   ├── game_routes.py         # game classification/prefetch
│   ├── room_routes.py         # multiplayer room discovery
│   ├── startup_sync.py        # startup synchronization
│   └── turso_handler.py       # Turso transport/data operations
├── R34/
│   ├── index.html             # основной SPA shell
│   ├── login.html             # login shell
│   └── static/
│       ├── js/
│       │   ├── main.js        # bootstrap, global facade, DOM wiring
│       │   ├── api.js         # HTTP/proxy helpers
│       │   ├── components/    # gallery, cards, search, media, games
│       │   ├── controllers/   # gallery/mode orchestration
│       │   ├── features/      # app feature orchestration
│       │   ├── modals/        # settings, tutorial, game picker, modal manager
│       │   ├── puzzle/        # puzzle engine support modules
│       │   ├── state/         # explicit puzzle and safe-screen state
│       │   ├── settings/      # settings integrations; appearance/ subtree
│       │   ├── theme/         # theme presets and runtime CSS variables
│       │   ├── i18n/          # language application and dictionaries
│       │   ├── init/          # startup sync and safe-screen bootstrap
│       │   └── utils/         # small shared helpers
│       └── css/
│           ├── base.css       # variables, reset, typography, tabs, base keyframes
│           ├── primitives.css # shared buttons, toggles, loader/error, effects
│           ├── search.css     # search panel, tags and active tags
│           ├── gallery.css    # gallery/cards/favorites
│           ├── fullscreen.css # media viewer shell and controls
│           ├── controls.css   # media controls
│           ├── adaptive.css   # base breakpoints and main mobile layout
│           ├── ui.css         # shared UI, settings and remaining mixed features
│           ├── components/
│           │   ├── forms.css # inputs, select, custom dropdown, range sliders
│           │   ├── confirmModal.css # shared confirmation dialog
│           │   ├── fullscreenInfo.css # fullscreen info drawer and mobile layout
│           │   ├── instructionModal.css # API-key instruction dialog
│           │   ├── mediaMetadata.css # dimensions, badges and like controls
│           │   ├── mediaDetails.css # media card details drawer and content
│           │   ├── mediaSource.css # shared media source and responsive actions
│           │   └── toast.css # shared application notifications
│           ├── features/
│           │   ├── searchBar.css # search row, tag mode switch, header behavior
│           │   ├── searchEffects.css # search focus ring and tag effects
│           │   ├── searchSuggestions.css # search suggestions dropdown
│           │   ├── gameChoice.css # game choice modal
│           │   ├── puzzleSetup.css # puzzle shell and setup flow
│           │   ├── puzzleLobby.css # room lobby UI
│           │   ├── puzzleOnline.css # online status and sync UI
│           │   ├── puzzleResults.css # puzzle result modal
│           │   ├── puzzleHud.css # in-game Puzzle tray and HUD
│           │   ├── tutorial.css # tutorial badge and modal
│           │   ├── settingsPreview.css # appearance live preview and mobile toolbar
│           │   ├── safeScreen.css # Safe Screen overlay, settings and file list
│           │   ├── puzzleLibrary.css # puzzle library, statistics and lightbox
│           │   ├── galleryCard.css # media card shell and multi-column states
│           │   ├── galleryInspector.css # multi-column gallery details inspector
│           │   ├── settingsShell.css # settings modal shell and tabs
│           │   ├── settingsSearch.css # settings header and search controls
│           │   ├── settingsRows.css # settings headings, rows and shared controls
│           │   └── settingsDuration.css # duration filter and preset controls
│           ├── responsive/
│           │   ├── adaptiveScreens.css # mobile nav, multi-column, small/large screens, low-power
│           │   └── puzzle.css  # puzzle breakpoints and orientation
│           ├── lobby.css       # shared game shell and controls
│           ├── guess.css       # Higher/Lower feature styles
│           ├── devpanel.css   # developer panel
│           └── downloadButton.css
├── android/
│   ├── app/build.gradle       # Android/Chaquopy packaging
│   └── app/src/main/java/.../
│       ├── MainActivity.java  # lifecycle composition and screen assembly
│       ├── AssetSync.java     # assets copy and .secrets transfer
│       ├── AppServer.java     # Python server start, port 8765–8775
│       ├── WebViewHost.java   # WebView settings, bridges, alert/confirm
│       ├── MediaDownloads.java # DownloadManager downloads, DownloadBridge
│       ├── UpdateManager.java # update check/download/install, UpdateBridge
│       ├── FullscreenController.java # fullscreen video, system bars
│       ├── ClipboardBridge.java # clipboard access for the page
│       ├── LanguagePrompt.java # first-run language dialog
│       ├── AppUpdate.java     # update metadata/download
│       └── UpdateFileProvider.java
├── tests/run_tests.py         # source-wide static and live checks
├── docs/                      # reports, screenshots, architecture docs
├── game_data/                 # generated classification cache
└── R34/.secrets/              # private credentials and user state; never commit
```

## 3. Основные frontend-домены

| Домен | Главные файлы | Ответственность |
|---|---|---|
| Bootstrap и navigation | `main.js`, `controllers/modeController.js` | Инициализация, переключение Gallery/Favorites/Games, глобальный facade |
| App feature navigation | `features/mobileNavigation.js`, `features/gameLaunchers.js` | Mobile nav sync и lazy game launch. `setGameServices` передаёт `gallery`/`tagSearch`/`galleryController` в `puzzleLauncher` |
| Interaction enhancements | `features/compactHeader.js`, `features/interactionEnhancements.js` | Sticky search header, scroll-to-top и pointer capability |
| Gallery runtime | `features/galleryRuntime.js` | Search, Gallery, controllers, excluded tags и initial load |
| Search and tags | `components/tagSearch.js` | Активные/исключённые теги, suggestions, search state |
| Gallery | `components/gallery.js`, `controllers/galleryController.js`, `components/cardComponent.js` | Загрузка, виртуализация, cards, favorites view |
| Gallery subsystems | `gallery/galleryLayout.js`, `gallery/galleryVideoState.js`, `gallery/galleryVirtualization.js`, `gallery/galleryMediaLoader.js`, `gallery/galleryInspector.js`, `gallery/galleryRender.js` | Layout, render/feed, video state, virtualization, media loading и inspector |
| Media viewing | `fullscreenViewer.js`, `videoPlayer.js`, `photoViewer.js` | Fullscreen, video, photo, controls |
| Fullscreen viewer subsystems | `components/fullscreen/fullscreenMedia.js`, `fullscreenVideoSlide.js`, `fullscreenImageSlide.js`, `fullscreenInfoPanel.js`, `fullscreenSlides.js`, `fullscreenGestures.js` | Сборка слайда, видео/фото, панель информации, экраны загрузки/конца и жесты |
| Settings | `modals/settingsModal.js`, `settings/*` | UI настроек, persistence, language, updates |
| Settings composition | `settings/settingsTabs.js`, `settings/systemSettings.js` | Tabs/search и system actions; `settingsTabs` читает перевод из `i18n.js` |
| Settings backup | `settings/backupSettings.js` | Import/export исключённых тегов и expert CSS; получает `tagSearch`/`galleryController` колбэками |
| Appearance settings | `settings/appearanceSettings.js`, `settings/appearance/*` | Композиция экрана оформления: accent, layout, theme, gallery, behavior, Turso, preview и reset |
| Theme | `theme/themeManager.js`, `theme/themePresets.js`, `theme/adaptiveText.js` | CSS variables, presets, adaptive text |
| Localization | `i18n/i18n.js`, `i18n/locales/*` | Apply translations and dictionaries |
| Puzzle | `components/puzzleGame.js`, `components/puzzleLauncher.js`, `puzzle/*` | Puzzle state, UI, storage, online transport |
| Puzzle subsystems | `puzzle/puzzleStyles.js`, `puzzle/puzzleGrid.js`, `puzzle/puzzleDragLayout.js`, `puzzle/puzzleDom.js`, `puzzle/puzzleSessionState.js` | Styles, grid/image, drag/layout, DOM и session/timers |
| Puzzle game modules | `puzzle/puzzleLoader.js`, `puzzle/puzzleBoardSize.js`, `puzzle/puzzleJigsaw.js`, `puzzle/puzzleInit.js`, `puzzle/puzzleBoardRender.js`, `puzzle/puzzleBoardActions.js`, `puzzle/puzzleCoop.js`, `puzzle/puzzleWin.js` | Загрузка, размер поля, швы, инициализация, рендер, действия поля, кооп и победа |
| Puzzle UI modals | `puzzle/puzzleUI.js`, `puzzle/puzzleLibraryModal.js`, `puzzle/puzzleStatsModal.js`, `puzzle/puzzleFullImage.js`, `puzzle/puzzleModalUtils.js` | Фасад и модалки библиотеки, статистики и полного просмотра |
| Puzzle state | `state/puzzleState.js` | Активный пазл, флаг активности, force-load и загрузчик постов для пазла |
| Safe Screen state | `state/safeScreenState.js` | Экземпляр Safe Screen и проверка `isActive` для звука, тостов, модалок и настроек |
| Higher/Lower | `components/guessGame.js`, `components/guessUI.js`, `components/guessOnline*.js` | Round data, classification, UI, online mode |
| Modals | `modals/modalManager.js`, `gameChoiceModal.js`, `tutorialModal.js`, `confirmModal.js` | Managed modal lifecycle and focus |
| Developer tooling | `components/devPanel.js`, `components/expertStylesEditor.js`, `components/expert/*` | Diagnostics and runtime CSS editing; `DevPanel` получает галерею через `getGallery` |

## 4. Backend-домены и API

| Домен | Файлы | Основные маршруты |
|---|---|---|
| Auth/session | `auth_routes.py` | `/`, `/login`, `/api_key_login_ajax`, `/logout` |
| Favorites rules | `services/favorites.py` | слияние локальной и облачной копий, отметка add/delete, подтверждение на rule34 |
| Puzzle rules | `services/puzzles.py` | слияние библиотеки, корзина delete/restore, сохранение |
| Safe Screen rules | `services/safe_screen.py` | список, загрузка и удаление файлов, разрешённые расширения |
| API errors | `services/errors.py` | `ApiError`, единый JSON `{'ok': False, 'error': ...}`, обработчики в `server.py` |
| Rule34 proxy | `proxy_routes.py` | `/proxy` |
| User data | `user_routes.py` | `/api/my-favorites`, `/api/excluded-tags`, `/api/settings`, `/api/favorite(s)`, `/api/puzzle-completed`, `/api/turso-config` |
| Safe screen | `safescreen_routes.py` | `/safe_screen/*`, `/api/safe-screen/*` |
| Games | `game_routes.py` | `/api/game/classify`, `/api/game/prefetch` |
| Multiplayer discovery | `room_routes.py` | `/api/rooms/announce`, `/api/rooms/list`, `/api/rooms/unannounce` |
| Shared infrastructure | `core_utils.py`, `turso_handler.py`, `startup_sync.py` | crypto, file locks, caches, network policy, Turso, startup sync |
| Backend utilities | `crypto_utils.py`, `network_utils.py`, `cache_utils.py`, `storage_utils.py`, `puzzle_store.py` | Crypto, network policy, caches, local storage и puzzle persistence |

API-контракты должны быть описаны рядом с доменом. Общая логика не должна
переезжать обратно в `server.py`; route-модули должны зависеть от service/data
слоя, а не импортировать друг друга.

## 5. Потоки данных

### 5.1. Авторизация и загрузка приложения

```text
login.html -> POST /api_key_login_ajax -> auth_routes
          -> check_api_key_valid -> Rule34
          -> save_api_creds -> R34/.secrets
          -> Set-Cookie r34_session
          -> / -> index.html
```

### 5.2. Галерея и избранное

```text
main.js -> GalleryController -> TagSearch / Gallery
        -> api.js -> /proxy -> proxy_routes -> Rule34
        -> card data -> CardComponent / VideoPlayer / FullscreenViewer
        -> favorites -> /api/favorite(s) -> user_routes -> local JSON + Turso
```

### 5.3. Игры

```text
gameChoiceModal -> lazy import puzzleLauncher / guessUI
Puzzle: PuzzleGame -> PuzzleUI + PuzzleStorage + puzzle/* -> local state / room API
Guess: GuessGame -> /api/game/classify|prefetch -> game_routes
      -> external dictionaries -> cache in game_data/
```

### 5.4. Android

```text
MainActivity.onCreate
 -> copy/sync assets project/
 -> start Chaquopy Python
 -> start localhost server
 -> configure WebView
 -> load 127.0.0.1:<port>
 -> native JS bridges for download/update/fullscreen/clipboard
```

## 6. Текущее состояние архитектуры

### Сильные стороны

- Runtime-контур понятен: один Flask server, один SPA entry, один Android host.
- Backend уже разделён на Blueprint'ы по доменам.
- Frontend использует ES-модули и lazy-loading для тяжёлых игровых модулей.
- Есть единый test runner и отдельные проверки для Python, assets, JS, i18n,
  live-server и dead code.
- Private state исключён из Android assets и git.

### Известные монолиты и смешанные ответственности

| Область | Файл | Проблема |
|---|---|---|
| Frontend bootstrap | `main.js` | Инициализация, lazy imports, globals, DOM wiring, UI behavior |
| Gallery | `gallery.js` | Feed, cards, fullscreen, videos, favorites, virtualisation и storage |
| Settings | `settingsModal.js` | Разметка, бизнес-логика, persistence, settings search и UI |
| Guess UI | `guessUI.js`, `guessOnlineUI.js` | UI, state, remote transport и rendering; `GuessGame` получает галерею через `getGallery` |
| CSS | `lobby.css` | Общие игровые оболочки и controls; Puzzle UI вынесен в feature CSS |
| CSS | `ui.css` | Общие UI/settings; modal components, tutorial, appearance preview и feature styles вынесены в модули |
| Backend shared layer | `core_utils.py` | Credentials, crypto, caches, network, files и sync-политика |
| Android host | `MainActivity.java` | Boot, assets, server, WebView, bridges, fullscreen, updates |

### Текущие архитектурные риски

1. **Явные зависимости вместо общего состояния.** `appRefs` удалён:
   `state/refs.js` больше нет. Модули получают галерею, поиск тегов и
   контроллер параметрами или колбэками. Состояние пазла живёт в
   `state/puzzleState.js`, Safe Screen — в `state/safeScreenState.js`.
   `galleryRuntime` создаёт сервисы один раз и передаёт их по цепочке
   (`gallery`, `tagSearch`, `galleryController`, `gameLaunchers.setGameServices`).
   Риск: новый модуль может снова завести общий изменяемый реестр вместо
   параметров конструктора.
2. **CSS-сцепление.** Глобальные селекторы и `!important` перекрывают стили
   независимо от домена. `lobby.css`, `ui.css`, `gallery.css` и `search.css`
   требуют дальнейшего разбиения.
3. **Inline-стили.** HTML и JS содержат локальные стили и `style.*`-правки,
   которые обходят дизайн-токены и усложняют responsive-проверки.
4. **Дублирование runtime-копий.** Android assets и build outputs могут
   содержать старые файлы; source-of-truth должен оставаться только в корне.
5. **Смешанный storage-слой.** `localStorage`, JSON-файлы, Turso и in-memory
   caches используются из разных модулей без единого контракта.
6. **Крупные файлы без явных границ.** Невозможно безопасно менять отдельную
   функцию, не читая сотни/тысячи строк соседнего поведения.

## 7. Source of truth и генерируемые данные

| Тип | Source of truth | Не редактировать вручную |
|---|---|---|
| Web source | `R34/` | `android/app/src/main/assets/project/`, `build/app/` |
| Backend source | `server.py`, `handlers/` | `build/pyinstaller/`, `dist/` |
| Android source | `android/app/src/main/java/`, `android/app/build.gradle` | `android/app/build/`, `.gradle/` |
| User state | `R34/.secrets/` | Не копировать и не выводить в отчёты |
| Game cache | `game_data/character_franchise_cache.json` | Не считать source-кодом |
| Tests | `tests/run_tests.py` | Generated reports/output |
| Inline baseline | `docs/architecture/INLINE_BASELINE.json` | — (только уменьшать; проверка `INLINE-СТИЛИ`) |

## 7.1. Исключения по размеру файлов (правило ~800 строк)

Файлы больше ~800 строк — кандидаты на декомпозицию. Ниже перечислены все
текущие исключения с причиной; новые файлы больше 800 строк без причины
запрещены.

| Файл | Строк | Причина исключения |
|---|---|---|
| `R34/static/css/ui.css` | ~69 | CH-014 завершён; оставшиеся shared primitives/buttons вынесены из feature-доменов. |
| `R34/static/css/lobby.css` | ~480 | Shared game shell/лобби; menu/controls вынесены в feature-модули. |
| `R34/static/css/gallery.css` | ~643 | Один gallery/profile domain; card/inspector/source/details вынесены. |
| `R34/static/css/guess.css` | ~1610 | Отдельный feature-файл Guess; целиком относится к одному домену. |
| `R34/static/js/components/devPanel.js` | ~1345 | Служебная панель; единый инструмент диагностики. |
| `R34/static/js/puzzle/onlineUI.js` | ~1165 | UI онлайн-пазла; один домен. |
| `R34/static/js/components/gallery.js` | ~730 | Координатор галереи; render/feed вынесен в `gallery/galleryRender.js`. |
| `R34/static/js/components/cardComponent.js` | ~840 | Карточка поста; привязана к разметке галереи. |
| `R34/static/js/multiplayer.js` | ~825 | Транспорт мультиплеера; один домен. |
| `R34/static/js/components/videoPlayer.js` | ~820 | Видеоплеер; один домен. |
| `tests/run_tests.py` | ~2840 | Единый test runner; проверки сгруппированы по доменам. |

Примечание: для `tests/run_tests.py` и CSS-файлов причина — единый контракт
документа/набора проверок; при следующем refactor они дробятся вместе с
соответствующими CH.

## 8. Правила добавления нового кода

- Новый frontend-модуль должен иметь одну область ответственности и явный
  public API.
- Новый backend-маршрут должен жить в соответствующем Blueprint и использовать
  общие service/data-функции.
- Общий компонент не должен импортировать конкретный screen/game-модуль.
- Стили нового компонента должны жить рядом с доменом или в явном shared-слое,
  без inline-стилей и без глобального `!important`.
- Новый persistence-контракт должен документировать локальное и удалённое
  хранение, миграцию, конфликт и очистку.
- Любая новая функциональность добавляется в test runner или получает отдельный
  тест с воспроизводимым сценарием.

