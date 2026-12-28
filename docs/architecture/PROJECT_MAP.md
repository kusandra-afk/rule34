# Карта проекта Rule34 Gallery

> Актуальная карта структуры и потоков данных. Документ описывает текущее состояние,
> а не желаемую архитектуру; целевые границы и порядок рефакторинга — в
> [RULES.md](./RULES.md) и `CHANGE_REGISTER.md` (если ведётся локально).

## 1. Назначение и runtime-контур

Rule34 Gallery — локальный клиент для Rule34 с собственным Flask-сервером,
React/TypeScript/Vite frontend'ом и Android-оболочкой. Основной сценарий:

1. Исходный код интерфейса находится в `frontend/` (React 19 + TypeScript + Vite 6).
   Сборка `npm run build` компилирует Python-код, собирает `frontend/dist` и
   синхронизирует готовые страницы и бандлы в `R34/` через `frontend/scripts/sync-to-r34.mjs`.
2. `server.py` создаёт Flask-приложение, отдаёт статику из `R34/static` и
   регистрирует Blueprint'ы.
3. Пользователь входит через `R34/login.html` (`frontend/src/pages/LoginPage.tsx`),
   credentials сохраняются в `R34/.secrets/`, а сессионная cookie отмечает
   браузер как авторизованный.
4. `R34/index.html` загружает собранный Vite-бандл (`frontend/src/app/main.tsx` →
   `App.tsx`), который инициализирует галерею, поиск, избранное, настройки, темы и игры.
5. Frontend обращается к `/api/*` и `/proxy`; backend читает локальные данные,
   выполняет запросы к Rule34 и опционально синхронизирует данные с внешней БД
   (`libsql` или `custom_rest` через `services/sync/remote.py`).
6. Android запускает тот же Python-проект внутри Chaquopy (`android_entry.py`),
   обслуживает его на localhost через WebView и добавляет native bridges для
   скачивания, резервных копий, обновлений, fullscreen и clipboard.

## 2. Дерево ответственности

```text
rule34/
├── AGENTS.md                    # вход для ИИ-ассистентов: ссылка на docs/architecture/RULES.md
├── package.json                 # root-скрипты (dev/start/build/lint/frontend:*)
├── requirements.txt             # Python-зависимости (flask, requests, urllib3, gunicorn, pycryptodome, cryptography)
├── run_termux.sh                # запуск в Termux
├── run_windows.bat              # запуск на Windows
├── server.py                    # Flask app, startup, CLI, TLS, gzip/CORS/cache, blueprint registration
├── core/                        # общие утилиты, без зависимостей на handlers/services
│   ├── __init__.py
│   ├── cache.py                 # кеширование
│   ├── console.py               # двуязычный вывод и лог запросов
│   ├── crypto.py                # криптография и работа с секретами
│   ├── network.py               # сетевой режим и CORS allowlist
│   └── storage.py               # локальное JSON-хранилище и общие пути
├── services/                    # правила домена и внешние сервисы без HTTP-маршрутов
│   ├── credentials.py           # credentials и проверка API-ключа
│   ├── favorites_store.py       # локальное избранное и данные Rule34
│   ├── puzzle_store.py          # хранение и обогащение данных пазлов
│   ├── rule34_api.py            # HTTP-сессия и запросы к Rule34 API
│   ├── sync/
│   │   ├── __init__.py
│   │   ├── remote.py            # синхронизация с внешней БД
│   │   └── startup.py           # первичная синхронизация при запуске
│   ├── errors.py                # ApiError и единый JSON-формат ошибок
│   ├── favorites.py             # слияние и обновление избранного
│   ├── puzzles.py               # библиотека пазлов, корзина, сохранение
│   ├── safe_screen.py           # файлы safe screen и allowlist расширений
│   └── guess/
│       ├── classifier.py        # классификация, кэш и бюджет запросов
│       └── sources.py           # внешние источники и сетевые запросы
├── handlers/                    # HTTP-маршруты, только *_routes.py
│   ├── auth_routes.py           # /, /login, /login.html, /api_key_login_ajax, /logout
│   ├── proxy_routes.py          # /proxy, /api/video-durations
│   ├── user_routes.py           # настройки, избранное, excluded tags, sync-config, puzzle-completed
│   ├── safescreen_routes.py     # /safe_screen/* и /api/safe-screen/*
│   ├── game_routes.py           # HTTP-обёртки classify/prefetch
│   ├── room_routes.py           # /api/rooms/announce|list|unannounce
│   └── __init__.py
├── frontend/                    # source of truth веб-интерфейса (React + TS + Vite)
│   ├── index.html               # шаблон основной страницы
│   ├── login.html               # шаблон страницы входа
│   ├── package.json             # зависимости и скрипты frontend
│   ├── tsconfig.json            # конфигурация TypeScript
│   ├── vite.config.ts           # multi-page сборка (main/login) + dev proxy на :3000
│   ├── public/static/js/vendor/ # локальный peerjs.min.js
│   ├── scripts/sync-to-r34.mjs  # копирование frontend/dist -> R34/ (не трогая R34/.secrets)
│   └── src/
│       ├── app/                 # main.tsx, App.tsx, galleryRuntime.ts, login.tsx, application bootstrap
│       ├── pages/               # LoginPage.tsx
│       ├── modals/              # React views (Settings/Tutorial/WhatsNew/Confirm), settings/tabs/appearance/ и контроллеры
│       ├── features/
│       │   ├── devtools/        # devPanel.ts и его devPanel*.ts модули
│       │   ├── gallery/         # gallery, cardComponent, favoritesManager, fullscreen/, videoPlayer, photoViewer
│       │   ├── games/           # gameLaunchers, gameShell, gameTrigger, guess/, puzzle/
│       │   ├── navigation/      # backHandler, compactHeader, interactionEnhancements, mobileNavigation, rangeGradients
│       │   ├── safeScreen/      # safeScreen
│       │   ├── search/          # tagSearch
│       │   └── settings/        # expert/, appearance/, apiSettings, appUpdate, backupSettings, languageSettings, settingsRuntime, settingsTabs, systemSettings
│       ├── shared/
│       │   ├── config/          # constants, networkConfig, galleryDefaults
│       │   ├── events.ts        # межфункциональные события
│       │   ├── effects/         # ripple
│       │   ├── i18n/            # i18n, useI18n, locales/ (en, en-ui, en-dynamic, en-recovered)
│       │   ├── services/        # api, dbSync, multiplayer (+ Types/Discovery), storage, androidBridge
│       │   ├── theme/           # themeManager, themePresets, adaptiveText
│       │   ├── state/           # puzzleState, safeScreenState
│       │   ├── types/           # index.ts, android.d.ts
│       │   ├── ui/              # customDropdown
│       │   └── utils/           # backgroundPause, clipboard, icons, mediaDownload, scrollState, toast, utils
│       └── styles/              # index.ts, базовые стили, components/, responsive/ и CSS features/ (gallery/, search/, lobby/, puzzle/board/, games/shell/, settings/, guess/)
├── R34/                         # синхронизированные артефакты сборки для Flask/APK (НЕ source of truth)
│   ├── index.html
│   ├── login.html
│   ├── static/assets/           # хешированные Vite-чанки (CSS/JS)
│   ├── static/js/vendor/        # peerjs.min.js
│   └── .secrets/                # приватные ключи, язык и локальные данные (вне git)
├── android/
│   ├── app/build.gradle         # Android/Chaquopy упаковка (packAppFiles -> project.zip)
│   └── app/src/main/
│       ├── python/android_entry.py
│       └── java/ru/rule34/gallery/
│           ├── MainActivity.java
│           ├── AppServer.java
│           ├── AssetSync.java
│           ├── WebViewHost.java
│           ├── MediaDownloads.java
│           ├── BackupBridge.java
│           ├── ClipboardBridge.java
│           ├── FullscreenController.java
│           ├── LanguagePrompt.java
│           ├── UpdateManager.java
│           ├── AppUpdate.java
│           ├── UpdateFileProvider.java
│           └── WhatsNew.java
├── safe_screen/                 # локальные файлы safe screen
├── tests/
│   ├── run_tests.py             # единый self-checking test suite (stdlib + node/tsc/esbuild при наличии)
│   ├── README.md
│   └── README.en.md
├── docs/
│   ├── architecture/            # PROJECT_MAP.md, RULES.md, INLINE_BASELINE.json
│   └── screenshots/             # desktop/mobile скриншоты
└── game_data/                   # генерируемый кеш классификации (вне git)
```

## 3. Основные frontend-домены (`frontend/src/`)

| Домен | Главные файлы | Ответственность |
|---|---|---|
| Bootstrap и shell | `app/main.tsx`, `app/App.tsx`, `app/login.tsx`, `features/navigation/modeController.ts` | Инициализация React-оболочки, переключение Gallery/Favorites/Games |
| Инициализация и состояние | `features/safeScreen/initSafeScreen.ts`, `shared/services/serverSync.ts`, `shared/state/puzzleState.ts`, `shared/state/safeScreenState.ts` | Стартовая синхронизация, safe screen, состояние пазла |
| Навигация | `features/navigation/*` | Mobile nav, compactHeader, backHandler, interactionEnhancements, rangeGradients |
| Поиск и теги | `features/search/tagSearch.ts`, `shared/ui/customDropdown.ts` | Активные/исключённые теги, suggestions, search state |
| Галерея | `features/gallery/gallery.ts`, `app/galleryRuntime.ts`, `galleryRender.ts`, `galleryLayout.ts`, `shared/config/galleryDefaults.ts`, `galleryVirtualization.ts`, `galleryMediaLoader.ts`, `galleryInspector.ts`, `cardComponent.ts`, `favoritesManager.ts`, `features/gallery/galleryController.ts` | Лента, виртуализация, карточки, избранное, инспектор |
| Просмотр медиа | `features/gallery/fullscreen/*`, `fullscreenViewer.ts`, `videoPlayer.ts`, `photoViewer.ts` | Fullscreen-просмотр, видео, фото, жесты, инфо-панель |
| Настройки | `features/settings/modal/SettingsModalView.tsx`, `features/settings/modal/settingsModal.ts`, `features/settings/modal/tabs/appearance/*`, `features/settings/*`, `features/settings/appearance/*` | UI настроек, вкладки, внешний вид, резервное копирование, язык, обновления, db sync |
| Темы | `shared/theme/themeManager.ts`, `themePresets.ts`, `adaptiveText.ts` | CSS-переменные, пресеты, адаптивный текст |
| Локализация | `shared/i18n/i18n.ts`, `useI18n.ts`, `locales/en*.ts` | Словари и переключение ru/en |
| Пазлы | `features/games/puzzle/*` (включая `onlineUI.ts` и `onlineUI/*`) | Игровой движок, сетка, перетаскивание, кооп/онлайн, библиотека, статистика, аудио |
| Higher/Lower | `features/games/guess/*` (`guessGame`, `guessTags`, `guessClassification` + `Rules`/`Sources`, `guessViewer`, `guessUI`, `guessOnline`, `guessOnlineUI` + `guessOnlineLobbyUI`) | Данные раундов, теги и ранжирование, UI, общий просмотрщик артов, онлайн-режим и лобби, многоисточниковая браузерная классификация и Worker fallback |
| Совместный просмотр | `features/games/watch/*` (`watchTypes`, `watchRoom`, `watchGallerySync`, `watchHud`, `watchHudMount`, `watchParticipants`, `watchChatPanel`, `watchUI`), `styles/features/games/watch*.css` | P2P-синхронизация галереи, fullscreen и видео; отдельные HUD, участники и чат |
| Каталог комнат | `features/games/roomDirectory.ts`, `shared/services/multiplayer.ts`, `multiplayerTypes.ts`, `multiplayerDiscovery.ts` | Общий Worker-каталог, типы/загрузка PeerJS и список открытых комнат в обоих онлайн-лобби |
| Модалки | `modals/*` | Confirm, Settings, Tutorial, WhatsNew, GameChoice, modalManager |
| DevTools и экспертные настройки | `features/devtools/devPanel.ts` и его `devPanel*.ts` модули, `features/settings/expert/*` | Диагностическая панель и редактор CSS-переменных |
| Общие сервисы | `shared/services/api.ts`, `dbSync.ts`, `multiplayer.ts` (`multiplayerTypes.ts`, `multiplayerDiscovery.ts`), `storage.ts`, `androidBridge.ts` | HTTP/proxy, синхронизация с БД, PeerJS, хранилище, мост Android |

## 4. Backend-домены и API

| Домен | Файлы | Основные маршруты |
|---|---|---|
| Язык приложения | `server.py` | `/api/app-language` |
| Auth/session | `handlers/auth_routes.py` | `/`, `/login`, `/login.html`, `/api_key_login_ajax`, `/logout` |
| Rule34 proxy и медиа | `handlers/proxy_routes.py` | `/proxy`, `/api/video-durations` |
| User data | `handlers/user_routes.py` | `/api/my-favorites`, `/api/excluded-tags`, `/api/sync-config`, `/api/sync-test`, `/api/settings`, `/api/favorite`, `/api/favorites`, `/api/enrich-favorites`, `/api/puzzle-completed` |
| Safe screen | `handlers/safescreen_routes.py` | `/safe_screen/<path:filename>`, `/api/safe-screen/files`, `/api/safe-screen/upload`, `/api/safe-screen/delete` |
| Games | `handlers/game_routes.py`, `services/guess/classifier.py`, `services/guess/sources.py` | `/api/game/classify`, `/api/game/prefetch` |
| Multiplayer discovery | `handlers/room_routes.py` | `/api/rooms/announce`, `/api/rooms/list`, `/api/rooms/unannounce` |
| Бизнес-правила | `services/favorites.py`, `puzzles.py`, `safe_screen.py`, `errors.py` | Валидация, слияние данных, единые JSON-ошибки |
| Синхронизация и утилиты | `services/sync/remote.py`, `services/sync/startup.py`, `core/`, `services/credentials.py`, `services/favorites_store.py`, `services/rule34_api.py`, `services/puzzle_store.py` | Внешняя БД (`libsql` / `custom_rest`), credentials, крипто, сетевая политика, кеши, локальный JSON, лог |

## 5. Потоки данных

### 5.1. Сборка и публикация веб-части

```text
frontend/src/* + frontend/*.html
 -> npm --prefix frontend run build (tsc --noEmit && vite build)
 -> frontend/dist/
 -> node frontend/scripts/sync-to-r34.mjs
 -> R34/{index.html, login.html, static/assets/*, static/js/vendor/peerjs.min.js}
 -> Flask (server.py) / Android packAppFiles (project.zip)
```

### 5.2. Авторизация и загрузка приложения

```text
login.html -> POST /api_key_login_ajax -> auth_routes
          -> check_api_key_valid -> Rule34
          -> save_api_creds -> R34/.secrets
          -> Set-Cookie r34_session
          -> / -> index.html
```

### 5.3. Галерея и избранное

```text
App.tsx -> galleryRuntime -> GalleryController -> tagSearch / gallery
        -> shared/services/api.ts -> /proxy -> proxy_routes -> Rule34
        -> cardComponent / videoPlayer / fullscreenViewer
        -> favorites -> /api/favorite(s) -> user_routes -> services/favorites.py -> local JSON + services/sync/remote.py
```

В веб-режиме `/api/my-favorites` и `/api/puzzle-completed` обслуживаются в браузере через `webBackend.ts`: данные сохраняются в `localStorage`, а при включённой настройке объединяются с внешней базой через `dbSync.ts`. Эти запросы не требуют Cloudflare Worker.

### 5.4. Игры

```text
gameChoiceModal -> lazy import puzzleLauncher / guessUI
Puzzle: puzzleGame -> puzzleUI + puzzleStorage + puzzle/* -> local state / room API / PeerJS
Guess: guessGame -> /api/game/classify|prefetch -> game_routes -> services/guess/classifier -> sources + cache in game_data/
```

### 5.5. Android

```text
MainActivity.onCreate
 -> AssetSync (распаковка project.zip)
 -> AppServer -> Chaquopy -> android_entry.py -> server.py на 127.0.0.1
 -> WebViewHost (настройки WebView и JS-мосты: download, backup, update, fullscreen, clipboard)
```

## 6. Source of truth и генерируемые данные

| Тип | Source of truth | Не редактировать вручную |
|---|---|---|
| Web source | `frontend/` | `frontend/dist/`, `R34/index.html`, `R34/login.html`, `R34/static/assets/`, `android/app/src/main/assets/project/` |
| Backend source | `server.py`, `core/`, `handlers/`, `services/` | `build/`, `dist/`, `__pycache__/` |
| Android source | `android/app/src/main/java/`, `android/app/src/main/python/`, `android/app/build.gradle` | `android/app/build/`, `.gradle/`, `project.zip` |
| User state | `R34/.secrets/` | Не копировать и не выводить в отчёты |
| Game cache | `game_data/` | Не считать source-кодом |
| Tests | `tests/run_tests.py` | Генерируемые отчёты |
| Inline baseline | `docs/architecture/INLINE_BASELINE.json` | — (только уменьшать; проверка `INLINE-СТИЛИ`) |

## 7. Известные несоответствия и риски

1. **`INLINE_BASELINE.json` актуализирован под `frontend/src/*`.**
   Все 13 групп проверок в `tests/run_tests.py --strict` проходят без пропусков.
2. **Неявные зависимости через `window`.** Часть модулей сохраняет глобальный
   контракт (покрыто `module contracts: app globals` в тестах).
3. **Inline-стили и `!important`.** При рефакторинге стилей нельзя добавлять
   новые inline-присваивания и `!important` (см. [RULES.md](./RULES.md)).
4. **Крупные модули и границы ответственности.** `handlers/game_routes.py`
   остаётся HTTP-обёрткой; классификация находится в `services/guess/classifier.py`
   и `services/guess/sources.py`. Синхронизация находится в `services/sync/`,
   а общие backend-утилиты — в `core/`. `core/` не зависит от `services/` и
   `handlers/`; `services/` не зависит от `handlers/`. Крупные части
   `frontend/src/features/gallery/*`, `puzzle/*` требуют точечных правок без
   смешивания доменов.

## 8. Правила добавления нового кода

- Веб-изменения вносятся только в `frontend/`; после правок запускаются сборка
  и синхронизация (`npm run build`), а не ручное редактирование `R34/`.
- Новый frontend-модуль должен иметь одну область ответственности и явный API.
- Новый backend-маршрут размещается в соответствующем Blueprint и опирается на `services/`.
- Стили нового компонента добавляются в `frontend/src/styles/` и регистрируются в
  `frontend/src/styles/index.ts` без inline-стилей и глобального `!important`.
- После изменений прогоняется `python tests/run_tests.py` (с `node_modules` в `frontend/`
  включаются `tsc --noEmit` и проверки словарей).
