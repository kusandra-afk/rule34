# Реестр выполненных исправлений

Этот файл фиксирует завершённые изменения с evidence и проверкой. Записи
добавляются только после прохождения критериев из
[AUDIT_RULES.md](./AUDIT_RULES.md). Не добавлять сюда незавершённые идеи или
планируемые рефакторинги.

## Формат записи

```md
### FIX-XXX — Название
- Date:
- Area: frontend | backend | Android | security | UX | performance | tests
- Problem:
- Fix:
- Files:
- Validation:
- Evidence:
- Known limitations:
```

## Выполненные исправления

### FIX-001 — Закрыть выдачу сессии для анонимного `GET /`
- Date: 2026-12-15
- Area: backend / security
- Problem: неавторизованный запрос главной страницы мог получить
  `r34_session`, если сохранены API-credentials.
- Fix: `GET /` теперь требует действительную сессионную cookie; без неё
  возвращается login и не выдаётся auth-cookie.
- Files: `handlers/auth_routes.py`, `tests/run_tests.py`
- Validation: regression test для anonymous `/` → login и protected API → 401;
  полный test suite.
- Evidence: тестовый сценарий в `tests/run_tests.py`, результаты
  `python tests/run_tests.py`.
- Known limitations: cookie является marker входа, а не полноценной identity
  authentication; секрет должен оставаться недоступным другим приложениям.

### FIX-002 — Сделать перенос `.secrets` transactional при обновлении assets
- Date: 2026-12-15
- Area: Android / data safety
- Problem: пользовательская папка могла быть удалена после неудачного переноса.
- Fix: перенос и восстановление проверяются до удаления исходного каталога;
  marker версии ставится только после успешного завершения.
- Files: `android/app/src/main/java/ru/rule34/gallery/MainActivity.java`
- Validation: Android release build; проверка обновления assets и сохранности
  пользовательских данных по сценарию.
- Evidence: изменения в `MainActivity.java`, release build output.
- Known limitations: автоматическая проверка на реальном устройстве до конца не
  покрывает все OEM-specific filesystem scenarios.

### FIX-003 — Исправить доступность Settings и групп тегов
- Date: 2026-12-15
- Area: frontend / accessibility
- Problem: six settings toggles lacked associated labels; tag group header
  contained a nested interactive checkbox.
- Fix: labels связаны с inputs через `for`; checkbox moved to sibling control;
  collapse button is now a real button with `aria-expanded`.
- Files: `R34/index.html`, `R34/static/js/components/tagSearch.js`,
  `R34/static/css/search.css`
- Validation: project tests and targeted browser/axe checks.
- Evidence: UX audit report and screenshots in `docs/ux-audit-evidence/`.
- Known limitations: полный accessibility audit ещё не завершён.

### FIX-004 — Улучшить контраст и английскую локализацию
- Date: 2026-12-15
- Area: frontend / UX / i18n
- Problem: low contrast in Login/Settings; Russian labels remained in English UI.
- Fix: active language button and duration labels получили контрастные colors;
  Settings/Tutorial translations expanded.
- Files: `R34/login.html`, `R34/static/css/ui.css`,
  `R34/static/js/i18n/locales/en-ui.js`,
  `R34/static/js/i18n/locales/en.js`
- Validation: i18n tests, contrast checks and English UI smoke pass.
- Evidence: `docs/ux-audit-2026-12-15.md`.
- Known limitations: automated contrast checks are not a substitute for manual
  review on every theme preset.

### FIX-005 — Сделать игры видимой частью навигации
- Date: 2026-12-15
- Area: frontend / UX
- Problem: game picker was reachable only through a hidden five-click gesture.
- Fix: visible Games action added to desktop compact navigation and mobile nav;
  tutorial documents the entry point.
- Files: `R34/index.html`, `R34/static/js/main.js`
- Validation: desktop/mobile navigation smoke tests.
- Evidence: UX audit report and browser screenshots.
- Known limitations: the game picker itself remains in a modal and must be
  revisited during the later game-specific refactor.

### FIX-006 — Устранить мусорные имена в Higher/Lower
- Date: 2026-12-15
- Area: frontend / game data
- Problem: generic tags such as `character`, `persona`, symbols and category
  labels leaked into character names.
- Fix: junk tags and patterns are filtered; names are normalized and decorative
  symbols removed; valid franchise labels remain intact.
- Files: `R34/static/js/components/guessGame.js`,
  `R34/static/js/components/guessUI.js`
- Validation: targeted game-data tests and full project tests.
- Evidence: regression tests in `tests/run_tests.py`.
- Known limitations: external dictionary quality remains dependent on upstream
  metadata.

### FIX-007 — Исправить кэш и скорость внешней классификации
- Date: 2026-12-15
- Area: backend / game performance
- Problem: negative franchise result reused across characters; simultaneous
  requests duplicated work; prefetch expanded beyond current pair.
- Fix: positive cache scoped by franchise, negative cache by character;
  inflight requests coalesced per character; prefetch bounded to current pair;
  external request budget and timeout added.
- Files: `handlers/game_routes.py`, `R34/static/js/components/guessGame.js`
- Validation: game cache/request tests and full suite.
- Evidence: tests in `tests/run_tests.py`.
- Known limitations: external sources can still be slow or unavailable;
  classification remains optional and must not block the round.

### FIX-008 — Переделать мобильный экран Higher/Lower
- Date: 2026-12-15
- Area: frontend / mobile UX
- Problem: game did not use the same mobile shell quality as Puzzle; portrait
  and landscape layouts were inconsistent, and bottom controls could require
  scrolling.
- Fix: fullscreen mobile shell, safe-area support, vertical portrait layout,
  separate landscape layout, larger art, readable question and compact controls.
- Files: `R34/static/css/lobby.css`,
  `R34/static/js/components/guessOnlineUI.js`,
  `R34/static/js/components/guessUI.js`
- Validation: 320x640, 360x800, 390x844, 503x744 and 844x390; no horizontal
  overflow; question/buttons visible without scroll.
- Evidence: browser screenshots and viewport measurements recorded in prior
  session output.
- Known limitations: real Android WebView performance still requires device
  validation.

### FIX-009 — Исправить иконку геймпада
- Date: 2026-12-15
- Area: frontend / visual
- Problem: gamepad icon looked like a flat rectangular box and was visually
  inconsistent with the rest of the icon set.
- Fix: replaced with a contour gamepad shape, D-pad and action buttons.
- Files: `R34/static/js/icons.js`
- Validation: `node --check`, full test suite.
- Evidence: updated SVG path and 53/53 test result.
- Known limitations: live app preview was unavailable at the final check.

### FIX-010 — Выделить стили Higher/Lower в отдельный CSS-модуль
- Date: 2026-12-15
- Area: frontend / architecture
- Problem: `lobby.css` смешивал общий game shell, Puzzle и Higher/Lower;
  изменение одной игры могло затронуть другую.
- Fix: все `.guess-*` selectors moved to `R34/static/css/guess.css`;
  `lobby.css` retained shared game primitives and Puzzle styles at that time;
  `index.html` loads feature stylesheets explicitly with cache-busting.
- Files: `R34/static/css/lobby.css`, `R34/static/css/guess.css`,
  `R34/index.html`
- Validation: full project suite 53/53; 11 CSS files parsed; braces and UTF-8
  encoding checked; no `.guess-*` rules remain in `lobby.css`.
- Evidence: `docs/architecture/CHANGE_REGISTER.md` CH-001.
- Known limitations: Puzzle style extraction was completed later in FIX-060;
  remaining mixed CSS domains are tracked by CH-014.

### FIX-011 — Убрать глобальный контракт подтверждений
- Date: 2026-12-15
- Area: frontend / architecture
- Problem: confirmation dialogs depended on `window.showConfirmModal`,
  creating hidden coupling and fallback behavior that differed by module.
- Fix: imported `showConfirmModal` directly in Puzzle, multiplayer, Guess,
  Settings and Expert Editor; removed the global assignment and unused
  theme globals. Expert Editor now imports theme functions directly.
- Files: `R34/static/js/main.js`, `R34/static/js/puzzle/puzzleUI.js`,
  `R34/static/js/puzzle/onlineSync.js`,
  `R34/static/js/components/puzzleGame.js`,
  `R34/static/js/components/puzzleOnline.js`,
  `R34/static/js/components/guessOnline.js`,
  `R34/static/js/components/expertStylesEditor.js`,
  `R34/static/js/modals/settingsModal.js`
- Validation: 142 module imports resolved; all 63 JS modules pass
  `node --check`; live server checks pass; no `window.showConfirmModal`,
  `window.setAccent`, `window.setBackground` or
  `window.applyThemeSettings` consumers remain.
- Evidence: `docs/architecture/CHANGE_REGISTER.md` CH-006.
- Known limitations: other app globals still require explicit inventory and
  migration.

### FIX-012 — Вынести запуск игр в модульный контракт
- Date: 2026-12-15
- Area: frontend / architecture
- Problem: game selection and launch functions were exposed through
  `window.*`, so modal modules depended on whichever global happened to exist.
- Fix: added `features/gameLaunchers.js` with cached lazy imports; main,
  Guess UI, Puzzle online UI and game picker now use explicit exports.
- Files: `R34/static/js/features/gameLaunchers.js`,
  `R34/static/js/main.js`, `R34/static/js/modals/gameChoiceModal.js`,
  `R34/static/js/components/guessUI.js`,
  `R34/static/js/components/puzzleLauncher.js`,
  `R34/static/js/puzzle/onlineUI.js`
- Validation: 145 module imports resolved; 64 JS modules pass `node --check`;
  strict suite 53/53; no launch-related `window.*` usages remain.
- Evidence: `docs/architecture/CHANGE_REGISTER.md` CH-006.
- Known limitations: remaining app globals are still inventoried and will be
  migrated in smaller domain-specific batches.

### FIX-013 — Вынести мобильную навигацию из `main.js`
- Date: 2026-12-15
- Area: frontend / architecture
- Problem: mobile navigation, tab synchronization and game launch wiring lived
  inside the 800-line application bootstrap.
- Fix: added `features/mobileNavigation.js`; `main.js` now delegates nav setup
  through a small dependency-injected function.
- Files: `R34/static/js/main.js`,
  `R34/static/js/features/mobileNavigation.js`
- Validation: strict suite 55/55; 65 JS modules resolve and pass syntax checks;
  mobile navigation remains synchronized through MutationObserver.
- Evidence: `docs/architecture/CHANGE_REGISTER.md` CH-002.
- Known limitations: `main.js` still owns other feature-specific setup and
  remains an active refactoring target.

### FIX-014 — Вынести compact header и interaction enhancements
- Date: 2026-12-15
- Area: frontend / architecture
- Problem: `main.js` owned sticky search behavior, active-tag summaries,
  scroll-to-top and pointer capability detection.
- Fix: added `features/compactHeader.js` and
  `features/interactionEnhancements.js`; main now delegates both feature
  initializers.
- Files: `R34/static/js/main.js`,
  `R34/static/js/features/compactHeader.js`,
  `R34/static/js/features/interactionEnhancements.js`
- Validation: strict suite 55/55; 67 JS modules resolve and pass syntax checks;
  `main.js` reduced from 822 to 410 lines.
- Evidence: `docs/architecture/CHANGE_REGISTER.md` CH-002.
- Known limitations: gallery/controller/settings bootstrap remains in
  `main.js`; the next phase should extract those domains separately.

### FIX-015 — Вынести gallery runtime и завершить декомпозицию `main.js`
- Date: 2026-12-15
- Area: frontend / architecture
- Problem: `main.js` still owned TagSearch, Gallery, controllers, excluded-tag
  synchronization and initial feed loading.
- Fix: added `features/galleryRuntime.js` with explicit returned contracts;
  `main.js` now contains startup/composition only. Removed unused
  `checkAndRemoveModalOpenClass` export discovered by dead-code checks.
- Files: `R34/static/js/main.js`,
  `R34/static/js/features/galleryRuntime.js`,
  `R34/static/js/modals/tutorialModal.js`
- Validation: strict suite 55/55; 73 JS modules resolve and pass syntax checks;
  dead-code group is clean; `main.js` reduced from 822 to 93 lines.
- Evidence: `docs/architecture/CHANGE_REGISTER.md` CH-002.
- Known limitations: domain modules remain large and are tracked separately
  under CH-003, CH-004 and CH-005.

### FIX-016 — Вынести tabs/search из Settings modal
- Date: 2026-12-15
- Area: frontend / architecture
- Problem: settings tabs, search, mobile preview and keyboard navigation lived
  inside the 2.5K-line modal controller.
- Fix: added `settings/settingsTabs.js` with explicit callbacks and returned
  controls; modal now consumes the module API.
- Files: `R34/static/js/modals/settingsModal.js`,
  `R34/static/js/settings/settingsTabs.js`
- Validation: strict suite 55/55; 74 JS modules resolve and pass syntax checks.
- Evidence: `docs/architecture/CHANGE_REGISTER.md` CH-003.
- Known limitations: appearance and persistence sections still remain in the
  modal controller.

### FIX-017 — Вынести системные действия Settings
- Date: 2026-12-15
- Area: frontend / architecture
- Problem: API reset, logout, cache cleanup and help-popovers were coupled to
  the main settings modal lifecycle.
- Fix: added `settings/systemSettings.js`; modal delegates system actions to
  the independent initializer.
- Files: `R34/static/js/modals/settingsModal.js`,
  `R34/static/js/settings/systemSettings.js`
- Validation: strict suite 55/55; 75 JS modules resolve and pass syntax checks;
  settings modal reduced from 2570 to 2134 lines.
- Evidence: `docs/architecture/CHANGE_REGISTER.md` CH-003.
- Known limitations: appearance, persistence and modal lifecycle remain
  separate refactoring targets.

### FIX-018 — Вынести Appearance Settings
- Date: 2026-12-15
- Area: frontend / architecture
- Problem: theme, layout, Turso, preview and appearance reset logic were
  coupled to the modal lifecycle in a 2K-line controller.
- Fix: added `settings/appearanceSettings.js`; modal now receives explicit
  sync and fullscreen callbacks from the domain module.
- Files: `R34/static/js/modals/settingsModal.js`,
  `R34/static/js/settings/appearanceSettings.js`
- Validation: strict suite 55/55; 76 JS modules resolve and pass syntax checks;
  settings modal reduced from 2570 to 744 lines.
- Evidence: `docs/architecture/CHANGE_REGISTER.md` CH-003.
- Known limitations: appearance module is domain-isolated but remains large;
  further splitting can be driven by individual settings groups.

### FIX-019 — Разделить Gallery subsystems
- Date: 2026-12-15
- Area: frontend / architecture
- Problem: `gallery.js` combined layout, video state, virtualization,
  media loading/preload and grid inspector.
- Fix: extracted five domain modules under `R34/static/js/gallery/` while
  preserving Gallery public methods as compatibility delegates.
- Files: `R34/static/js/components/gallery.js`,
  `R34/static/js/gallery/galleryLayout.js`,
  `R34/static/js/gallery/galleryVideoState.js`,
  `R34/static/js/gallery/galleryVirtualization.js`,
  `R34/static/js/gallery/galleryMediaLoader.js`,
  `R34/static/js/gallery/galleryInspector.js`
- Validation: strict suite 55/55; 81 JS modules resolve and pass syntax checks;
  gallery source reduced from 2343 to 959 lines.
- Evidence: `docs/architecture/CHANGE_REGISTER.md` CH-004.
- Known limitations: rendering/card integration remains in `gallery.js`;
  further extraction should be driven by card API stabilization.

### FIX-020 — Разделить Puzzle engine
- Date: 2026-12-15
- Area: frontend / architecture
- Problem: `puzzleGame.js` mixed inline styles, grid/image logic, drag/layout,
  DOM construction, session snapshots and timers.
- Fix: extracted five focused modules under `R34/static/js/puzzle/` and kept
  compatibility methods in `PuzzleGame`.
- Files: `R34/static/js/components/puzzleGame.js`,
  `R34/static/js/puzzle/puzzleStyles.js`,
  `R34/static/js/puzzle/puzzleGrid.js`,
  `R34/static/js/puzzle/puzzleDragLayout.js`,
  `R34/static/js/puzzle/puzzleDom.js`,
  `R34/static/js/puzzle/puzzleSessionState.js`
- Validation: strict suite 55/55; 86 JS modules resolve and pass syntax checks;
  puzzle engine reduced from 4590 to 2685 lines.
- Evidence: `docs/architecture/CHANGE_REGISTER.md` CH-005.
- Known limitations: core state machine and multiplayer integration remain
  in `PuzzleGame`; further extraction should follow explicit state contracts.

### FIX-021 — Разделить backend shared infrastructure
- Date: 2026-12-15
- Area: backend / architecture
- Problem: `core_utils.py` combined crypto, network policy, caches, local
  storage and puzzle persistence.
- Fix: extracted `crypto_utils.py`, `network_utils.py`, `cache_utils.py`,
  `storage_utils.py` and `puzzle_store.py`; kept compatibility imports in
  `core_utils.py`.
- Files: `handlers/core_utils.py`, `handlers/crypto_utils.py`,
  `handlers/network_utils.py`, `handlers/cache_utils.py`,
  `handlers/storage_utils.py`, `handlers/puzzle_store.py`, `server.py`
- Validation: strict suite 55/55; 19 Python modules compile and import;
  core utilities reduced from 1082 to 630 lines.
- Evidence: `docs/architecture/CHANGE_REGISTER.md` CH-007.
- Known limitations: credentials and favorites/API enrichment remain in
  `core_utils.py`; those domains should be extracted in a later pass.

### FIX-022 — Предотвратить stale named-import ошибок
- Date: 2026-12-15
- Area: frontend / build / cache
- Problem: browser loaded a cached `settingsModal.js` that imported a removed
  `checkAndRemoveModalOpenClass` export from `tutorialModal.js`.
- Fix: bumped cache keys for `main.js`, `settingsModal.js` and
  `tutorialModal.js`; added a static named-import/export contract check to
  `tests/run_tests.py`.
- Files: `R34/index.html`, `R34/static/js/features/settingsRuntime.js`,
  `R34/static/js/modals/settingsModal.js`, `tests/run_tests.py`
- Validation: strict suite 55/55; 189 imports resolve; named-import/export
  contract check passes for all JS modules.
- Evidence: browser error reproduced from stale module cache and fixed by
  cache-busting plus regression guard.
- Known limitations: static checks do not execute browser-only module side
  effects; live-server and manual browser smoke checks remain required.

### FIX-023 — Восстановить bindings gallery runtime
- Date: 2026-12-15
- Area: frontend / runtime / cache
- Problem: extracted `galleryRuntime.js` called `initDevPanel` and
  `initGameTrigger` without importing them.
- Fix: added explicit imports and dependency bindings; bumped
  `galleryRuntime.js` and `main.js` cache keys.
- Files: `R34/index.html`, `R34/static/js/main.js`,
  `R34/static/js/features/galleryRuntime.js`, `tests/run_tests.py`
- Validation: strict suite 56/56; feature-binding guard and named-export
  contract pass for all JS modules.
- Evidence: browser ReferenceError at `galleryRuntime.js:121`.
- Known limitations: browser cache must be refreshed once; the new cache key
  forces that refresh on the next load.

### FIX-024 — Вернуть авто-скролл предпросмотра в настройках
- Date: 2026-12-15
- Area: frontend / runtime / tests
- Problem: при разбиении `settingsModal.js` на модули авто-скролл живого
  предпросмотра остался внутри `appearanceSettings.js`, а `settingsModal.js`
  передавал в `initSettingsTabs` и `initAppearanceSettings` имя
  `stopDemoScrollImpl`, которого в модуле не было. При загрузке страницы
  возникал `ReferenceError: stopDemoScrollImpl is not defined`, и
  инициализация настроек обрывалась. Тесты этого не ловили: проверялся
  только синтаксис.
- Fix: авто-скролл вынесен в отдельный модуль `settings/demoScroll.js`
  (`initDemoScroll`). `settingsModal.js` создаёт его один раз и передаёт
  `stopDemoScroll` во вкладки и в настройки оформления; закрытие окна,
  сворачивание превью и смена вкладки вызывают одну и ту же функцию.
  Версии `?v=` у изменённых модулей подняты.
- Files: `R34/static/js/settings/demoScroll.js` (новый),
  `R34/static/js/modals/settingsModal.js`,
  `R34/static/js/settings/appearanceSettings.js`,
  `R34/static/js/settings/settingsTabs.js`,
  `R34/static/js/features/settingsRuntime.js`, `tests/run_tests.py`,
  `tests/README.md`, `tests/README.en.md`
- Validation: `python tests/run_tests.py` — 58/58 (ru и en), включая новую
  проверку. В браузере на живом сервере: главная страница без ошибок в
  консоли; окно настроек открывается, все 5 вкладок, поиск фильтрует,
  CSS-редактор загружается, «Авто-скролл» запускается, прокручивает превью
  и останавливается; окно игр, «Больше / Меньше» (компьютер и телефон
  390×844), «Пазл», поиск по тегу `cat` (14 карточек) и полноэкранный
  просмотр работают; в логе сервера нет ошибок и ответов 500.
- Evidence: ошибка в браузере
  `ReferenceError: stopDemoScrollImpl is not defined` в
  `settingsModal.js:709`; после исправления консоль и лог сервера чистые.
  Новая проверка «сокращённые свойства без объявления» в `tests/run_tests.py`
  находит такой класс ошибок статически и проверена фикстурой.
- Known limitations: проверка ищет только сокращённые свойства объектов
  (`{ name }`), а не любые неизвестные имена в коде. Настройки сохраняют
  значения только в области всего модуля, поэтому редкие совпадения имён
  могут остаться незамеченными.

### FIX-025 — Ввести backend service/data слой (CH-008)
- Date: 2026-12-15
- Area: backend / architecture
- Problem: маршруты `user_routes.py` и `safescreen_routes.py` сами хранили
  правила слияния избранного и пазлов, сами открывали файлы (ключ сессии),
  а ошибки возвращали разными способами: JSON, 500 с текстом исключения или
  молча.
- Fix: правила избранного и пазлов вынесены в `services/favorites.py` и
  `services/puzzles.py`, файлы Safe Screen — в `services/safe_screen.py`.
  Маршруты только проверяют запрос и возвращают JSON. Ошибки домена —
  `ApiError` из `services/errors.py`; обработчик в `server.py` отдаёт JSON
  `{'ok': False, 'error': ...}` с нужным статусом. Неожиданное исключение в
  `/api/*` превращается в JSON 500 `internal_error` без текста ошибки.
  Ключ сессии читает и пишет `handlers/storage_utils.py`
  (`load_session_token`, `save_session_token`).
- Files: `services/__init__.py`, `services/errors.py`,
  `services/favorites.py`, `services/puzzles.py`, `services/safe_screen.py`
  (новые); `handlers/user_routes.py`, `handlers/safescreen_routes.py`,
  `handlers/auth_routes.py`, `handlers/storage_utils.py`,
  `handlers/core_utils.py`, `server.py`, `tests/run_tests.py`,
  `tests/README.md`, `tests/README.en.md`, `docs/architecture/PROJECT_MAP.md`
- Validation: `python tests/run_tests.py` — 64/64 (ru и en). Новая группа
  `services`: маршруты не трогают файлы напрямую; правила слияния и отметки
  избранного; корзина пазлов и 404 для неизвестного; запрет `.html` в Safe
  Screen; инъекция сбоя сохранения — 500 JSON `favorites_not_saved`,
  `puzzles_not_saved` и `internal_error`, а не HTML. В браузере на живом
  сервере: главная и настройки без ошибок в консоли, GET
  `/api/my-favorites`, `/api/puzzle-completed`, `/api/safe-screen/files`,
  `/api/settings`, `/api/excluded-tags` → 200 `ok: true`; в логе сервера нет
  ошибок и ответов 500.
- Evidence: `docs/architecture/CHANGE_REGISTER.md` CH-008; группа `services`
  в `tests/run_tests.py`.
- Known limitations: `proxy_routes.py`, `game_routes.py` и `room_routes.py`
  пока держат свою логику внутри маршрутов; `core_utils.py` остаётся общим
  фасадом для старых импортов.

### FIX-026 — Разделить Android host на компоненты (CH-009)
- Date: 2026-12-15
- Area: Android / architecture
- Problem: `MainActivity.java` (1162 строки) сам копировал assets, запускал
  сервер, настраивал WebView, скачивал файлы, проверял и ставил обновления
  и управлял полным экраном. Менять одну часть без риска для других было
  нельзя.
- Fix: вынесены `AssetSync` (assets и `.secrets`), `AppServer` (Python-сервер
  и порт 8765–8775), `WebViewHost` (WebView, мосты, alert/confirm, внешние
  ссылки), `MediaDownloads` (скачивание, `DownloadBridge`), `UpdateManager`
  (обновления, `UpdateBridge`), `FullscreenController` (полный экран,
  `FullscreenBridge`), `ClipboardBridge`, `LanguagePrompt`. `MainActivity`
  теперь только собирает экран и части и держит жизненный цикл. Поведение,
  адреса и имена мостов не менялись.
- Files:
  `android/app/src/main/java/ru/rule34/gallery/AssetSync.java`,
  `AppServer.java`, `WebViewHost.java`, `MediaDownloads.java`,
  `UpdateManager.java`, `FullscreenController.java`, `ClipboardBridge.java`,
  `LanguagePrompt.java` (новые), `MainActivity.java`, `tests/run_tests.py`
- Validation: `assembleRelease` — успешно; в dex есть все новые классы;
  подпись выпуска прежняя (SHA-256 `dc36cb12…`); `python tests/run_tests.py`
  — 65/65, новая проверка состава классов и границ `MainActivity`.
- Evidence: вывод сборки и `apksigner verify`; проверка в `tests/run_tests.py`.
- Known limitations: на реальном телефоне или эмуляторе не проверялось —
  устройства не подключено. Автономных Android-тестов нет; каждая часть
  проверяется сборкой и ручным запуском.

### FIX-027 — Базовая линия inline-стилей и `!important` (CH-010, этап 1)
- Date: 2026-12-15
- Area: CSS / frontend / tests
- Problem: inline-стили и `!important` находились в сотнях мест. Новые
  могли появиться незаметно, а каскад становился непредсказуемым.
- Fix:
  - `docs/architecture/INLINE_BASELINE.json` — текущее число inline-стилей
    (HTML: 114, JS-строки: 192, присваивания `.style.*`: 657) и `!important`
    в CSS (647) по каждому файлу;
  - новая группа тестов `INLINE-СТИЛИ`: число в файле не может стать больше
    базовой линии, самопроверка фикстурой ловит `style="…"` и не ругается
    на `class`;
  - перенесены 4 inline-иконки подсказок в `index.html` → правило
    `.info-help-box > svg` в `search.css`.
- Files: `docs/architecture/INLINE_BASELINE.json`, `tests/run_tests.py`,
  `R34/index.html`, `R34/static/css/search.css`, `tests/README.md`,
  `tests/README.en.md`
- Validation: `python tests/run_tests.py` — 71/71 (ru, en); в браузере
  настройки открываются, у 4 иконок подсказок `vertical-align: middle`,
  `margin-right: 4px`, ошибок в консоли нет.
- Evidence: вывод тестов; проверка computed style через браузер.
- Known limitations: перенос остальных inline-стилей и `!important` — этап 2.
  После каждого переноса число в `INLINE_BASELINE.json` надо уменьшать руками.

### FIX-028 — Inline-стили настроек в CSS (CH-010, этап 2)
- Date: 2026-12-15
- Area: CSS / settings
- Problem: 12 inline-стилей в `index.html` задавали ширину карточек
  предпросмотра, строки настроек, подписи статуса и кнопки Safe Screen.
- Fix:
  - 4 карточки `.preview-card` — размер из CSS-переменных перенесён в
    `ui.css`;
  - 4 контейнера `.settings-row-container` — правило в `ui.css`;
  - 2 подписи статуса — класс `.settings-status-msg` в `ui.css`;
  - 2 кнопки Safe Screen — `min-width` по `id` в `ui.css`.
  - Базовая линия `INLINE_BASELINE.json`: HTML 114 → 102.
- Files: `R34/index.html`, `R34/static/css/ui.css`,
  `docs/architecture/INLINE_BASELINE.json`
- Validation: тесты 71/71; в браузере открыты вкладки настроек «Поиск и
  лента» и «Оформление»: строки — flex на всю ширину, 4 карточки
  предпросмотра видны, подпись жирная 0.82rem, кнопки 140px и 90px,
  ошибок в консоли нет.
- Evidence: computed style через браузер, вывод тестов.
- Known limitations: 56 атрибутов `style="display: none;"` в HTML не
  трогали: их переключает JS.

### FIX-029 — Страница входа без inline-стилей (CH-010, этап 3)
- Date: 2026-12-15
- Area: CSS / login
- Problem: 14 inline-стилей в `login.html`. Против них было 12 `!important`
  в мобильных правилах и `padding-right: 44px` на поле пароля.
- Fix: стили перенесены в правила `<style>` страницы входа (`.login-hero`,
  `.login-lock-badge`, `.login-card h2`, `.login-content`, `.login-lead`,
  `.login-help-box`, `.login-help-box b/ol/a`, `.login-help-note`,
  `#api-login-form`, `.login-password-wrap`, `.login-input--password`,
  `#login-error`). 12 `!important` в мобильных и reduced-motion правилах
  страницы убраны. Базовая линия HTML: 102 → 88.
- Files: `R34/login.html`, `docs/architecture/INLINE_BASELINE.json`,
  `tests/run_tests.py`
- Validation: тесты 72/72 (ru, en); в браузере страница входа на 1440×900
  и 390×844: шрифты и отступы как раньше, inline-стилей 0, переключатель
  пароля работает, ошибок в консоли нет. Найдена и исправлена ошибка:
  базовое `.login-input` перекрывало `.login-input--password` (16px вместо
  44px) — правило усилено до `.login-input.login-input--password`.
- Evidence: computed style через браузер; тест `login.html: без inline-стилей,
  модификатор пароля сильнее базового`.
- Known limitations: осталось 88 атрибутов `style` в `index.html` и JS.

### FIX-030 — Inline-стили index.html в CSS (CH-010, этап 4)
- Date: 2026-12-15
- Area: CSS / settings / tutorial
- Problem: 30 inline-стилей в `index.html`: блок Safe Screen, цветные
  точки-пресеты, заголовки и кнопки в настройках, окно инструктажа.
- Fix: перенесены в `ui.css`:
  - Safe Screen — классы `.safe-screen-*`, `.safe-screen-file-list`,
    «Загрузка списка файлов...» → `.safe-screen-empty` (как в JS);
  - 5 цветов точек → `.theme-color-dot[data-color="…"]`;
  - `.expert-pane-title`, `#info-expert-mode`, `.settings-perf-block--flush`,
    `.settings-status-row`, `.col-btn.settings-turso-save-btn`,
    `.settings-row--wrap.settings-update-row`;
  - окно инструктажа — `.tutorial-header-title`,
    `.tutorial-modal-card .settings-modal-header h2`, `.help-demo-row`,
    `.help-trigger-demo`.
  Составные селекторы (2 класса) — чтобы `ui.css` не зависел от порядка
  подключения CSS. Версия `ui.css?v=` поднята до 3.0.38.
  Базовая линия HTML: 88 → 58.
- Files: `R34/index.html`, `R34/static/css/ui.css`,
  `docs/architecture/INLINE_BASELINE.json`
- Validation: тесты 72/72 (ru, en); в браузере 1440×900: вкладки «Система и
  отладка», «Оформление», «CSS-редактор» и окно инструктажа — computed style
  совпадает с прежними inline-значениями, inline-стилей с `margin-top`
  в панели системы нет, ошибок нет.
- Evidence: computed style через браузер, вывод тестов.
- Known limitations: осталось 58 атрибутов `style` в `index.html`: 56 —
  `display: none` (ими управляет JS) и `display: flex` у активной вкладки.
  В JS − 192 строки `style=` и 657 присваиваний `.style.*`.

### FIX-031 — Inline-стили из JS в CSS-модули (CH-010, этап 5)
- Date: 2026-12-15
- Area: CSS / JS (видеоплеер, галерея, игры, избранное)
- Problem: 21 строка `style="…"` в JS-шаблонах: значок и подпись
  перемотки, кнопки Play, ошибки и кнопка «Назад» в «Больше/Меньше»,
  вход и повтор при ошибке сети, сетка избранного, значки пазла в HUD.
- Fix:
  - `videoPlayer.js` — `.seek-indicator-icon`, `.seek-indicator-text`
    в `controls.css`; лишний `margin-left` у значка Play удалён (его всё
    равно перекрывало `margin: 0 !important` в `controls.css`);
  - `galleryMediaLoader.js` — тот же лишний `margin-left` удалён;
  - `guessUI.js` — `.guess-error-icon`, `#guessBackBtn` в `guess.css`;
  - `galleryController.js` — `.r34-btn-primary.rate-limit-login-btn` в
    `ui.css`, `#retry-now-btn` в `base.css`;
  - `favoritesManager.js` — `#profileFavoritesGridContainer` в `gallery.css`;
  - `puzzleDom.js`, `puzzleGame.js` — значки в `.puzzle-btn`,
    `#puzzle-status-icon`, `#puzzle-status-text`,
    `.puzzle-tray-cols-label > span`, `.puzzle-hud-id-badge > span:first-child`
    в `puzzleStyles.js`, `.puzzle-info-warn-box .warn-icon` в `ui.css`.
  Базовая линия JS-строк: 192 → 171.
- Files: `R34/static/js/components/videoPlayer.js`,
  `R34/static/js/gallery/galleryMediaLoader.js`,
  `R34/static/js/components/guessUI.js`,
  `R34/static/js/controllers/galleryController.js`,
  `R34/static/js/components/favoritesManager.js`,
  `R34/static/js/puzzle/puzzleDom.js`,
  `R34/static/js/components/puzzleGame.js`,
  `R34/static/js/puzzle/puzzleStyles.js`,
  `R34/static/css/{base,controls,gallery,guess,ui}.css`, `R34/index.html`,
  `R34/login.html`, `docs/architecture/INLINE_BASELINE.json`
- Validation: тесты 72/72; в браузере 1440×900: пазл открывается,
  значки кнопок и HUD — flex по центру, `inline-стилей display:flex` в
  пазле нет; кнопка входа при ошибке авторизации — `inline-block`,
  отступ 8px, как раньше. Ошибок в консоли нет.
- Evidence: computed style через браузер, вывод тестов.
- Known limitations: `width:${pct}%` в `puzzleLauncher.js` и стиль
  `<pre>` в отладочном окне `devPanel.js` оставлены: это значения,
  которые считает JS. Осталось 171 строка `style=` (в основном
  `expertStylesEditor.js`, `onlineUI.js`, `guessOnlineUI.js`),
  657 присваиваний `.style.*` и 647 `!important`.

### FIX-032 — Inline-стили онлайн-режима «Больше/Меньше» (CH-010, этап 6)
- Date: 2026-12-15
- Area: CSS / игры (онлайн «Больше/Меньше»)
- Problem: 22 inline-стиля в `guessOnlineUI.js`: экран синхронизации,
  лобби создания/входа, зал ожидания, итоги игры, кнопки и статус
  «Мимо».
- Fix: стили перенесены в `guess.css` (составные селекторы вроде
  `.game-menu-title.guess-menu-title--sm`, чтобы не зависеть от порядка CSS)
  и `lobby.css` для `.game-status-missed`. Классы:
  `guess-sync-menu`, `guess-online-menu`, `guess-menu-title--sm/--lg`,
  `guess-sync-desc`, `guess-sync-logs-left`, `guess-full-width-btn`,
  `guess-join-btn`, `guess-create-fields`, `guess-form-label-sm`,
  `guess-online-logo`, `guess-wait-actions`, `guess-wait-logs`,
  `guess-logs-label`, `guess-wait-start-btn`, `guess-wait-note`,
  `guess-over-emoji`, `guess-over-board`, `guess-over-again`,
  `guess-over-menu`. Версии: `guess.css?v=1.0.2`, `lobby.css?v=3.2.5`.
  Базовая линия JS-строк: 171 → 149.
- Files: `R34/static/js/components/guessOnlineUI.js`,
  `R34/static/css/guess.css`, `R34/static/css/lobby.css`, `R34/index.html`,
  `docs/architecture/INLINE_BASELINE.json`
- Validation: тесты 72/72; в браузере 1440×900: онлайн-лобби открылось,
  `gap` меню 20px, заголовок 1.6rem, кнопка «Войти» `padding: 10px 18px`
  и `min-width: auto`, поле создания — колонка, ошибок в консоли нет.
- Evidence: computed style через браузер, вывод тестов.
- Known limitations: экраны зала ожидания и итогов игры без реальной
  комнаты не открыть — их стили проверены только по CSS-правилам.
  Осталось 149 строк `style=` в JS.

### FIX-033 — Настройки откатывались после перезагрузки страницы
- Date: 2026-12-15
- Area: синхронизация настроек (клиент и сервер)
- Problem: после смены настройки и быстрой перезагрузки страницы
  значение возвращалось к старому. Причины: сохранение на сервер шло
  с задержкой 1000 мс, а `loadSettingsFromServer()` при загрузке всегда
  затирал localStorage серверными значениями; `settings.json` весил
  1,7 МБ из-за мёртвых ключей `r34_style_before` и `r34_r34_*`, поэтому
  POST не успевал; `save_settings()` писал файл не атомарно.
  Также не сохранялись: «Скрывать теги до наведения» (удалялась при
  каждой загрузке в `languageSettings.js`), ключ Metered
  (`gameMeteredKey`/`hlMeteredKey`) и колонки лотка пазла
  (`puzzleTrayCols`) — их имена без `r34_` не попадали в синхронизацию;
  сброс настроек API падал из-за отсутствующего импорта `showToast`.
- Fix: флаг `r34_settings_dirty` + отправка при `pagehide` и скрытии
  вкладки + задержка 250 мс + не затирать локальные правки, пока они
  не ушли на сервер; мёртвые ключи исключены из синхронизации и
  чистятся на сервере; `save_settings()` пишет во временный файл через
  `os.replace`; убрано удаление настройки тегов при наведении; ключи
  игры переименованы в `r34_metered_key` и `r34_tray_cols` с переносом
  старых значений; импорт `showToast` добавлен; одинаковый URL модуля
  `initServerSync.js` во всех импортах (раньше грузилось два экземпляра).
- Files: `R34/static/js/init/initServerSync.js`,
  `R34/static/js/settings/languageSettings.js`,
  `R34/static/js/settings/systemSettings.js`,
  `R34/static/js/modals/gameChoiceModal.js`,
  `R34/static/js/components/puzzleLauncher.js`,
  `R34/static/js/multiplayer.js`,
  `R34/static/js/puzzle/onlineUI.js`,
  `R34/static/js/components/puzzleGame.js`,
  `R34/static/js/puzzle/puzzleDom.js`,
  `R34/static/js/features/galleryRuntime.js`, `R34/static/js/main.js`,
  `R34/index.html`, `handlers/storage_utils.py`, `tests/run_tests.py`,
  `tests/README.md`, `tests/README.en.md`
- Validation: тесты 74/74 (ru и en); в браузере смена акцента и
  «теги только при наведении» с немедленной перезагрузкой остаются
  после перезагрузки и на сервере; `settings.json` уменьшился с 1,7 МБ
  до 3,4 КБ (91 ключ), мёртвые ключи удалены из localStorage и файла.
- Evidence: ответы `/api/settings`, файл `settings.json`, вывод тестов.
- Known limitations: синхронизация между устройствами по-прежнему
  выбирает серверное значение, если локальных несохранённых правок нет.
- Дополнение (проверка в новом браузере): стартовые значения по умолчанию
  успевали пометить правки и отправить на сервер только часть ключей.
  Теперь флаг правок учитывается только с прошлой загрузки
  (`settingsDirtyAtStart`), отправка до первого ответа сервера не идёт,
  а серверные значения восстанавливаются. Добавлен тест на Node:
  «настройки: новый браузер не затирает сервер, быстрая перезагрузка
  сохраняет». Тесты 75/75.

### FIX-034 — Inline-стили карточки, итогов онлайн-пазла и отчёта (CH-010, этап 7)
- Date: 2026-12-15
- Area: CSS / карточка галереи, онлайн-пазл, служебная панель
- Problem: 56 inline-стилей: 41 в `puzzle/onlineUI.js` (итоги игры, полосы
  прогресса, фон превью, опции выбора), 13 в `cardComponent.js` (группы
  автора/персонажа, заголовок тегов, иконки), 1 в `devPanel.js`,
  1 в `puzzleLauncher.js`.
- Fix: стили перенесены в `gallery.css` (`.media-authors-group`,
  `.media-characters-group`, `.media-group-title--authors/--characters`,
  `.media-group-icon`, `.media-authors-list`, `.media-characters-list`,
  `.media-dimensions`, `.media-tags-title`, иконки бейджей) и `lobby.css`
  (`.pz-over-icon`, `.pz-over-title--coop/--winner/--stopped`, строки
  и кнопки итогов `.pz-over-row--winner/--surrendered`,
  `.pz-over-btn--amber/--sky/--blue/--green/--red`, `.pz-over-spinner`,
  `.pz-select option`, `.pz-id-pill--empty`). В `devPanel.js` отчёт
  в новом окне оформляется через `<style>`. Динамические значения
  (фон превью, ширина полос прогресса, прогресс продолжения пазла)
  оставлены в разметке — 4 атрибута.
  JS-строки `style=`: 149 → 97. `cardComponent.js` и `devPanel.js`: 0.
- Files: `R34/static/js/puzzle/onlineUI.js`,
  `R34/static/js/components/cardComponent.js`,
  `R34/static/js/components/devPanel.js`,
  `R34/static/js/components/puzzleLauncher.js`,
  `R34/static/js/components/gallery.js`,
  `R34/static/js/components/puzzleOnline.js`,
  `R34/static/js/features/gameLaunchers.js`,
  `R34/static/js/features/devPanel.js`,
  `R34/static/js/main.js`, `R34/index.html`,
  `R34/static/css/gallery.css`, `R34/static/css/lobby.css`,
  `docs/architecture/INLINE_BASELINE.json`
- Validation: тесты 75/75; в браузере computed style: `.media-dimensions`
  flex/gap 6px, `.media-authors-group` none → block после
  `recategorizeTags`, `.media-group-title--authors` teal,
  `.media-authors-list` flex/gap 6px; итоги онлайн-пазла: иконка 40px,
  заголовок coop `rgb(56, 189, 248)`, кнопка градиент и радиус 10px,
  строка победителя с рамкой `rgb(251, 191, 36)`, `.pz-select option`
  фон `rgb(17, 17, 17)`, `.pz-id-pill--empty` display none.
- Evidence: computed style через браузер, вывод тестов.
- Known limitations: осталось 97 строк `style=` (93 в
  `expertStylesEditor.js` — генератор редактора, 3 динамических
  в `onlineUI.js`, 1 в `puzzleLauncher.js`).

### FIX-035 — Inline-стили в избранном и настройках (CH-010, этап 8)
- Date: 2026-12-15
- Area: CSS / избранное, настройки
- Problem: 52 присваивания `.style.*` в `favoritesManager.js` (23),
  `settingsModal.js` (18), `appearanceSettings.js` (11).
- Fix: статические стили перенесены в CSS:
  `.favorites-subgrid` (display/grid/gaps/width), `.favorites-placeholder`,
  `.favorites-placeholder-label`; `.settings-control-disabled` (0.62/none),
  `.settings-combine-disabled` (0.6/none), `.duration-preset-btn.active`,
  `.settings-status-msg--accent/--success/--warning`, disabled-стиль Turso,
  `transform: scale(1.15)` для `.theme-color-dot.active`.
  Динамика (колонки избранного, ширина полосы) осталась.
- Files: `R34/static/js/components/favoritesManager.js`,
  `R34/static/js/modals/settingsModal.js`,
  `R34/static/js/settings/appearanceSettings.js`,
  `R34/static/css/gallery.css`, `R34/static/css/ui.css`,
  `R34/static/js/features/settingsRuntime.js`,
  `R34/static/js/modals/settingsModal.js` (импорт),
  `R34/index.html`
- Validation: тесты 75/75; в браузере computed style: preset
  background `rgb(255, 59, 107)`, color white, weight 600; точка
  transform `scale(1.15, 1.15)`, placeholder flex, status warning
  `rgb(242, 201, 76)`, disabled opacity 0.62/0.6.
- Evidence: computed style через браузер, вывод тестов.
- Known limitations: осталось 619 присваиваний `.style.*` (в основном
  геометрия пазла и полноэкранного просмотра); 58 атрибутов `style`
  в `index.html` (56 — `display: none`); 97 строк `style=` в JS.

### FIX-035 — Inline-стили в избранном и настройках (CH-010, этап 8)
- Date: 2026-12-15
- Area: CSS / избранное, настройки
- Problem: 52 присваивания `.style.*` в `favoritesManager.js` (23),
  `settingsModal.js` (18), `appearanceSettings.js` (11).
- Fix: статические стили перенесены в CSS:
  `.favorites-subgrid` (display/grid/gaps/width), `.favorites-placeholder`,
  `.favorites-placeholder-label`; `.settings-control-disabled` (0.62/none),
  `.settings-combine-disabled` (0.6/none), `.duration-preset-btn.active`,
  `.settings-status-msg--accent/--success/--warning`, disabled-стиль Turso,
  `transform: scale(1.15)` для `.theme-color-dot.active`.
  Динамика (колонки избранного, ширина полосы) осталась.
- Files: `R34/static/js/components/favoritesManager.js`,
  `R34/static/js/modals/settingsModal.js`,
  `R34/static/js/settings/appearanceSettings.js`,
  `R34/static/css/gallery.css`, `R34/static/css/ui.css`,
  `R34/static/js/features/settingsRuntime.js`,
  `R34/static/js/modals/settingsModal.js` (импорт),
  `R34/index.html`
- Validation: тесты 75/75; в браузере computed style: preset
  background `rgb(255, 59, 107)`, color white, weight 600; точка
  transform `scale(1.15, 1.15)`, placeholder flex, status warning
  `rgb(242, 201, 76)`, disabled opacity 0.62/0.6.
- Evidence: computed style через браузер, вывод тестов.
- Known limitations: осталось 619 присваиваний `.style.*` (в основном
  геометрия пазла и полноэкранного просмотра); 58 атрибутов `style`
  в `index.html` (56 — `display: none`); 97 строк `style=` в JS.

### FIX-036 — 58 inline-стилей в `index.html` (CH-010, этап 9)
- Date: 2026-12-15
- Area: HTML / CSS / настройки
- Problem: 58 атрибутов `style` в `R34/index.html` (57 — `display: none;`,
  1 — `display: flex;` на `settings-pane-search`).
- Fix: удалены все inline-атрибуты `style` из `index.html`; вместо них
  добавлены CSS-классы: `.r34-hidden { display: none; }` (56 элементов и
  `hidden` у `safeScreenFileInput`), `.settings-tab-pane { display: none; }`,
  `.info-help-box { display: none; }` в `ui.css`/`search.css`. Переключение
  состояния по-прежнему делает JS через `.style.display`.
- Files: `R34/index.html`, `R34/static/css/ui.css`, `R34/static/css/search.css`.
- Validation: тесты 75/75 (ru и en); в браузере: вкладки настроек
  переключаются, подсказки открываются/закрываются, `safeScreenFileInput`
  скрыт.
- Evidence: computed style через браузер, вывод тестов.
- Known limitations: осталось 97 строк `style=` в JS (93 —
  `expertStylesEditor.js`, 4 динамических), 619 присваиваний `.style.*`
  в JS, 647 `!important` в CSS.

### FIX-037 — Статические inline-стили полноэкранного просмотра (CH-010)
- Date: 2026-12-15
- Area: CSS / полноэкранный просмотр
- Problem: 16 присваиваний `.style.*` в `fullscreenViewer.js` дублировали
  уже существующие правила `.media-slide` и `.media-slide .media-content`
  в `fullscreen.css` (position/left/top/width/height/display/align/justify/
  background, width/height/objectFit) плюс `cursor: default` у HD-кнопки.
- Fix: удалены дублирующие присваивания; добавлено `cursor: default` в
  правило `.fullscreen-hd-btn.loaded` (оба варианта селектора).
  Динамика (opacity/transform при переходах) осталась.
- Files: `R34/static/js/components/fullscreenViewer.js`,
  `R34/static/css/fullscreen.css`, `R34/index.html`.
- Validation: тесты 75/75; в браузере полноэкранный просмотр открывается,
  слайды и медиа отображаются корректно.
- Evidence: computed style через браузер, вывод тестов.
- Known limitations: осталось 84 присваивания в `fullscreenViewer.js`
  (динамика переходов), 603 суммарно `.style.*` в JS, 647 `!important`
  в CSS.

### FIX-038 — Disabled-состояния и SVG-defs в пазле (CH-010)
- Date: 2026-12-15
- Area: CSS / пазл
- Problem: 29 присваиваний `.style.*` в `puzzleDom.js` для disabled-состояний
  (opacity/filter/cursor/pointer-events) и статических стилей `svgDefs`.
- Fix: добавлен класс `.pz-disabled` в `lobby.css` и `.pz-svg-defs`;
  в JS заменены группы присваиваний на `classList.add/remove('pz-disabled')`
  и `setAttribute('class', 'pz-svg-defs')`. Цветовые варианты completedBtn
  и валидация idInput остались инлайн.
- Files: `R34/static/js/puzzle/puzzleDom.js`, `R34/static/css/lobby.css`,
  `R34/index.html`.
- Validation: тесты 75/75; в браузере пазл открывается, консоли чистые,
  `.pz-svg-defs` computed 0×0, position absolute, pointer-events none.
- Evidence: computed style через браузер, вывод тестов.
- Known limitations: осталось 23 присваивания в `puzzleDom.js`, 580 суммарно
  `.style.*` в JS, 647 `!important` в CSS.

### FIX-039 — cssText-блоки пазла перенесены в CSS (CH-010)
- Date: 2026-12-15
- Area: CSS / пазл
- Problem: 3 блока cssText в puzzleDom.js (hintImg, trayDiv, statusIndicator).
- Fix: классы .puzzle-hint-img, .puzzle-tray, .puzzle-status-indicator в ui.css; cssText заменены на className. Динамика осталась.
- Files: R34/static/js/puzzle/puzzleDom.js, R34/static/css/ui.css, R34/index.html.
- Validation: тесты 75/75; в браузере пазл открывается, computed стили верны.
- Evidence: computed style через браузер, вывод тестов.
- Known limitations: 8 присваиваний в puzzleDom.js (динамика), 572 суммарно .style.* в JS, 647 !important в CSS.

### FIX-040 — !important в hover-демо CSS-переменных (CH-010)
- Date: 2026-12-15
- Area: CSS / настройки
- Problem: 6 !important в правилах .expert-hover-demo--* в ui.css.
- Fix: удалены !important; базовые правила имеют достаточную специфичность.
- Files: R34/static/css/ui.css, R34/index.html.
- Validation: тесты 75/75.
- Evidence: вывод тестов.
- Known limitations: 33 !important в ui.css, 641 суммарно в CSS.

### FIX-041 — блок «Версия приложения» в настройках APK (CH-013)
- Date: 2026-12-16
- Area: Android / настройки
- Problem: в APK пункт «Версия приложения» был виден, но строка версии и кнопка «Проверить обновления» не показывались: `appUpdate.js` снимал inline-стиль (`style.display = ''`), а класс `r34-hidden` (`display: none`) оставался на элементах.
- Fix: вместо `style.display = ''` удалять класс `r34-hidden` через `classList.remove('r34-hidden')` для секции и строки версии.
- Files: `R34/static/js/settings/appUpdate.js`.
- Validation: тесты 75/75; APK 0.1.3-dev пересобран, внутри новая `appUpdate.js` (проверено распаковкой APK). Проверка на устройстве не выполнялась.
- Test added: `INLINE-СТИЛИ › r34-hidden: показать через classList, а не style.display` + фикстуры (плохой пример со `style.display`, хороший с `classList.remove`, чистый пример без `r34-hidden`).
- Evidence: вывод тестов, вывод сборки Gradle, содержимое APK.
- Known limitations: обновления по-прежнему проверяются только в APK (в браузере блока нет); показ версии и кнопки на устройстве нужно проверить вручную.

### FIX-042 — Закрытие пробелов аудита
- Date: 2026-12-16
- Area: документация / Android / тесты
- Problem: после CH-010…CH-013 остались пункты: нет теста на показ r34-hidden, не описан остаток window.*, удалённые ux-audit-файлы, release-сборка не проверялась.
- Fix: добавлена проверка `r34-hidden` с фикстурами; описан остаток window.* в `LEGACY_GLOBALS.md` (CH-015) и целевая CSS-схема (CH-014); `docs/ux-audit-*` восстановлены; release-APK собран и проверен.
- Files: `tests/run_tests.py`, `docs/architecture/LEGACY_GLOBALS.md`, `CHANGE_REGISTER.md`, `PROJECT_MAP.md`, `COMPLETED_FIXES.md`.
- Validation: тесты 77/77 (`--strict`); release-APK: versionCode 22, versionName 0.1.3-dev, подпись `CN=Rule34 Gallery` (`apksigner verify`), `services/favorites.py` и `appUpdate.js` внутри assets; браузер: страница открывается, ошибок консоли нет.
- Evidence: вывод тестов, `apksigner verify --print-certs`, `unzip -l`, лог сервера.
- Known limitations: показ версии на устройстве не проверялся; CH-014/CH-015 остаются запланированными.

### FIX-043 — CH-015: legacy window.* перенесены в модуль appRefs
- Date: 2026-12-16
- Area: Frontend / архитектура
- Problem: после CH-006 оставались `window.*` присваивания и чтения вне запрещённого списка.
- Fix: создан `R34/static/js/state/refs.js` (`appRefs`); 28 модулей переведены на ES-импорт вместо `window.*`. Оставлены только `r34UpdateResult`/`r34UpdateStatus`, `Peer`, dev-патч `fetch`.
- Files: `R34/static/js/state/refs.js`, 28 JS-модулей, `docs/architecture/LEGACY_GLOBALS.md`, `PROJECT_MAP.md`, `CHANGE_REGISTER.md`.
- Validation: `run_tests.py --strict` 77/77; браузер (agent-browser): главная с галереей, закрытие обучения и окно настроек открываются, ошибок консоли и JS нет.
- Evidence: вывод тестов, снимок доступности страницы, пустые `errors`/`console`.
- Known limitations: общее состояние через `appRefs` — шаг вперёд по сравнению с `window.*`, но не полный DI; CH-014 (CSS-домены) остаётся запланированным.

### FIX-044 — Android-мосты: allowlist URL и безопасные пути (CH-016)
- Date: 2026-12-16
- Area: Android / безопасность
- Problem: `R34AppUpdate.downloadUpdate` проверял только схему `https://`; `R34Download.start` принимал путь и имя файла без проверки; `DownloadListener` и внешние ссылки WebView не имели ограничений.
- Fix: `UpdateManager.allowedUpdateUrl` пропускает только https и хосты GitHub Releases (`github.com`, `objects.githubusercontent.com`, `github-releases.githubusercontent.com`, `release-assets.githubusercontent.com`). `MediaDownloads.safeLocalPath/safeName` требуют локальный путь `/…` без `..` и разделителей в имени; `isDownloadAllowed` разрешает скачивание только с локального сервера. `WebViewHost` открывает во внешнем браузере только `http/https`.
- Files: `android/app/src/main/java/ru/rule34/gallery/UpdateManager.java`, `MediaDownloads.java`, `WebViewHost.java`.
- Validation: `gradlew assembleDebug assembleRelease` — BUILD SUCCESSFUL; тесты `--strict` 77/77.
- Evidence: вывод Gradle, вывод тестов.
- Known limitations: редиректы HttpURLConnection внутри `AppUpdate.download` отдельно не проверяются по хосту; на устройстве не проверялось.

### FIX-045 — Анимация кнопки «Скачать» и иконка «Игры»
- Date: 2026-12-16
- Area: CSS / JS / UI
- Problem: анимация ожидания зависала, прогресс дёргался. Кольцо добавляется в `body`, а CSS-правила состояний висели на `.r34-dl-btn .r34-dl-ring-bar` — селектор-потомок не срабатывал. Прогресс перерисовывался без сглаживания. Иконка «Игры» была кривой самодельной.
- Fix: состояния дублируются на SVG кольца (`setButtonState`, классы `.r34-dl-ring.is-*`); прогресс через `stroke-dashoffset` с CSS-переходом 0.3s и ограничением частоты обновлений; ожидание — бегущие штрихи; иконка «Игры» заменена на единый gamepad из `icons.js` в шапке, мобильной навигации и мини-баре.
- Files: `R34/static/css/downloadButton.css`, `R34/static/js/mediaDownload.js`, `R34/index.html`, `tests/run_tests.py`.
- Validation: тесты `--strict` 79/79 (добавлена проверка селекторов кольца с фикстурами); браузер: страница и полноэкранный просмотр открываются без ошибок консоли и JS, новая иконка в шапке видна на скриншоте.
- Evidence: вывод тестов, скриншот шапки, `errors`/`console` пусты.
- Known limitations: полный визуальный прогон анимации прогресса в браузере автоматически не подтверждён (кнопка скачивания в полноэкранном просмотре вне viewport автоматизации); на устройстве не проверялось.

### FIX-046 — Тонкий прогресс видео в одноколоночном режиме
- Date: 2026-12-16
- Area: CSS / видеоплеер
- Problem: в одноколоночном режиме при скрытии панели управления видео прогресс исчезал; тонкая полоса была только в многоколоночном режиме.
- Fix: `.card-ambient-progress` теперь видна во всех режимах; в одноколоночном режиме при видимой панели она скрыта, панель `.in-card-controls` поднимается снизу (`translateY`), а при скрытии уезжает вниз с fade и остаётся тонкая полоса прогресса.
- Files: `R34/static/css/controls.css`, `R34/index.html`.
- Validation: тесты `--strict` 79/79; сборка APK; браузерная проверка страницы без ошибок консоли.
- Evidence: вывод тестов и сборки.
- Known limitations: визуальную анимацию подъёма/спуска в одноколоночном режиме на видео не проверял вручную.

### FIX-047 — Плавное скрытие панели видео и отмена скачивания
- Date: 2026-12-16
- Area: CSS / JS / Android
- Problem: панель управления видео плавно поднималась, но при скрытии был рывок; во время скачивания нельзя было отменить загрузку.
- Fix: для одноколоночного режима у панели явные переходы в обе стороны, `visibility` переключается только после окончания `transform` (0.3 с); иконка кнопки скачивания на время загрузки меняется на крестик, повторный клик отменяет загрузку (`AbortController` в браузере, `R34Download.cancel(id)` в APK через `DownloadManager.remove`).
- Files: `R34/static/css/controls.css`, `R34/static/js/mediaDownload.js`, `R34/index.html`, `android/app/src/main/java/ru/rule34/gallery/MediaDownloads.java`.
- Validation: тесты `--strict` 79/79; debug и release APK собрались (`BUILD SUCCESSFUL`).
- Evidence: вывод тестов и Gradle.
- Known limitations: отмену скачивания и плавность скрытия панели вживую в браузере/на устройстве не проверял.

### FIX-048 — Плашка «Воспроизведение невозможно» вместо кнопки Play
- Date: 2026-12-16
- Area: JS / CSS / i18n
- Problem: некоторые видео на rule34.xxx отдают превью и длительность, но не воспроизводятся; пользователь видел обычную кнопку Play и ничего не происходило.
- Fix: `VideoPlayer` ловит событие `error` у `<video>` и отказ `play()` с `NotSupportedError`, ставит контейнеру класс `video-unplayable`: кнопка Play, панель управления, полоса прогресса и спиннер скрываются, по центру показывается плашка «Воспроизведение невозможно / Файл повреждён на стороне rule34.xxx». Работает в сетке и в полноэкранном режиме; клики по такому видео не запускают воспроизведение. Добавлен перевод на английский.
- Files: `R34/static/js/components/videoPlayer.js`, `R34/static/js/components/fullscreenViewer.js`, `R34/static/js/gallery/galleryMediaLoader.js`, `R34/static/css/controls.css`, `R34/static/js/i18n/locales/en.js`, `R34/static/js/i18n/i18n.js`, `R34/index.html`.
- Validation: тесты `--strict` 79/79; debug и release APK собраны.
- Evidence: вывод тестов и Gradle.
- Known limitations: вживую на битом видео и в APK не проверял (в браузере не удалось загрузить ленту видео для проверки).

### FIX-049 — Превью остаётся видимым у невоспроизводимого видео
- Date: 2026-12-16
- Area: JS / CSS
- Problem: при ошибке видео постер карточки пропадал.
- Fix: при ошибке `VideoPlayer` вставляет картинку постера (`preview_url`/`sample_url`) `.video-error-poster` поверх скрытого `<video>` (`.video-unplayable video { opacity: 0 }`); в полноэкранном режиме картинка показывается с `object-fit: contain`.
- Files: `R34/static/js/components/videoPlayer.js`, `R34/static/css/controls.css`, `R34/index.html`, `R34/static/js/gallery/galleryMediaLoader.js`, `R34/static/js/components/fullscreenViewer.js`.
- Validation: тесты `--strict` 79/79; debug и release APK собраны.
- Evidence: вывод тестов и Gradle.
- Known limitations: вживую на битом видео не проверял.

### FIX-050 — Английский перевод плашки и новая иконка геймпада
- Date: 2026-12-16
- Area: i18n / UI
- Problem: перевод плашки не применялся из-за кэша старой версии `i18n.js`; иконка геймпада оставалась кривой.
- Fix: версии импортов `i18n.js`, `en.js` и `main.js` подняты; путь иконки `gamepad` заменён на ровный симметричный геймпад в `icons.js` и в двух кнопках `index.html`.
- Files: `R34/index.html`, `R34/static/js/main.js`, `R34/static/js/icons.js`, `R34/static/js/features/galleryRuntime.js`, `R34/static/js/puzzle/puzzleUI.js`, `R34/static/js/settings/languageSettings.js`.
- Validation: тесты `--strict` 79/79; debug и release APK собраны; в браузере словарь отдаёт английские строки, в DOM новая иконка.
- Evidence: ответ eval из браузера, вывод тестов и Gradle.
- Known limitations: иконку глазами не проверял.

### FIX-051 — Резервная копия исключенных тегов и CSS, dev 0.1.3-1
- Date: 2026-12-16
- Area: Settings / Android / Gradle
- Problem: после переустановки APK приходилось заново вводить исключенные теги и CSS экспертного редактора; dev-версию нельзя было поставить поверх release без удаления.
- Fix: во вкладке «Система и отладка» добавлен раздел «Резервная копия настроек»: скачивание и загрузка JSON-файла исключенных тегов и JSON-файла CSS-токенов экспертного редактора; упомянуто в обучении (карточка 4). Для APK добавлен мост `R34Backup` (`BackupBridge.java`, системный выбор файла через SAF). Версия поднята до `0.1.3-1` (versionCode 23), dev-сборка подписывается тем же ключом, что и release; `ASSET_VERSION` увеличен до 5.
- Files: `R34/static/js/settings/backupSettings.js`, `R34/static/js/settings/systemSettings.js`, `R34/index.html`, `android/app/src/main/java/ru/rule34/gallery/BackupBridge.java`, `WebViewHost.java`, `MainActivity.java`, `android/app/build.gradle`, `R34/static/js/i18n/locales/en.js`.
- Validation: тесты `--strict` 79/79; debug и release APK собраны; `apksigner` подтвердил одинаковую подпись `CN=Rule34 Gallery` у обоих APK; `aapt` показал versionCode 23 / versionName 0.1.3-1; в браузере все 4 кнопки есть, модуль загружается.
- Evidence: вывод Gradle, apksigner, aapt и браузерного eval.
- Known limitations: импорт/экспорт файла на устройстве в APK и вживую в браузере не проверял (клики по кнопкам не выполнял).

### FIX-052 — Язык не возвращался на русский
- Date: 2026-12-16
- Area: i18n / ES-модули
- Problem: после переключения EN → RU большая часть интерфейса оставалась на английском.
- Cause: разные модули импортировали `i18n.js` с разными версиями `?v=`, из-за чего создавались отдельные экземпляры модуля; кнопка языка вызывала `setLanguage` в экземпляре без сохранённых оригиналов текстов. Плюс в кэше оставалась старая `languageSettings.js`, импортировавшая старую версию `i18n.js`.
- Fix: все импорты `i18n.js` переведены на единую версию `?v=1.0.7`; версии модулей `languageSettings.js`, `settingsModal.js`, `galleryRuntime.js`, `gallery.js`, `cardComponent.js`, `devPanel.js`, `puzzleUI.js`, `puzzleGame.js`, `main.js` подняты для сброса кэша.
- Files: `R34/static/js/**` (импорты i18n), `R34/index.html`.
- Validation: тесты `--strict` 79/79; в браузере переключение EN → RU и RU → EN возвращает заголовок обучения и вкладки настроек; debug/release APK собраны.
- Known limitations: не проверял все экраны вживую.

### FIX-053 — Перевод вкладок настроек и зелёная кнопка «Библиотека» в пазлах
- Date: 2026-12-16
- Area: i18n / CSS
- Problem: при английском языке названия вкладок настроек оставались русскими; кнопка «Библиотека» в пазлах стала тёмной вместо зелёной.
- Cause: в словаре были переводы только с двоеточием («Поиск и лента:»), а у вкладок текст без двоеточия. Кнопку перекрывало правило `.puzzle-badge` из динамически вставляемых стилей пазла (`puzzleStyles.js`) из-за равной специфичности.
- Fix: добавлены переводы пяти вкладок; версия словаря и импорты `i18n.js` подняты для сброса кэша. В `lobby.css` селектор усилен до `.puzzle-badge.puzzle-completed-btn` (и `.pz-disabled`), версия CSS поднята.
- Files: `R34/static/js/i18n/locales/en.js`, `R34/static/js/i18n/i18n.js`, `R34/static/css/lobby.css`, импорты модулей, `R34/index.html`.
- Validation: тесты `--strict` 79/79; в браузере вкладки переключаются RU ↔ EN; debug/release APK собраны.
- Known limitations: цвет кнопки «Библиотека» в самой игре вживую не проверял (проверено по специфичности CSS).

### FIX-054 — Модалка выбора игр и меню пазлов не сбрасывают прокрутку
- Date: 2026-12-16
- Area: JS / модалки
- Problem: после закрытия модалки выбора мини-игр страница возвращалась в самый верх; то же было при выходе из меню пазла и после выхода из самой игры.
- Cause: `html.modal-open` / `:has(.pz-overlay)` в `search.css` ставят `height: 100vh; overflow: hidden`, документ схлопывается и браузер обрезает `scrollY` до нуля; восстановления позиции не было.
- Fix: `syncModalScrollLock` в `modalManager.js` запоминает `scrollY` при открытии модалки и возвращает его через `restoreScroll` при закрытии. `puzzleLauncher.js` запоминает позицию под ключом `puzzleMenu` и возвращает её после закрытия меню; запуск игры и возврат к выбору игр закрывают меню сразу, чтобы `PuzzleGame.start()` запомнил правильную позицию ленты для выхода из игры.
- Files: `R34/static/js/modals/modalManager.js`, `R34/static/js/components/puzzleLauncher.js`, `R34/static/js/features/gameLaunchers.js`.
- Validation: тесты `--strict` 79/79; в браузере при `scrollY=3000`: закрытие выбора игр → 3000, меню пазла → назад → закрытие → 3000, запуск одиночного пазла и выход → 3000.
- Known limitations: на Android-устройстве не проверял.

### FIX-055 — Развёрнутые длинные изображения остаются развёрнутыми после выгрузки
- Date: 2026-12-16
- Area: JS / галерея
- Problem: развёрнутый длинный пост после прокрутки вниз выгружался (или заменялся заглушкой виртуализации) и при возврате снова показывался сжатым с кнопкой «Развернуть»; высота контейнера менялась и галерея прыгала.
- Fix: галерея хранит множество id развёрнутых длинных постов (`markLongPostExpanded` / `isLongPostExpanded`). Развёрнутый пост получает класс `long-expanded` и `--card-aspect` с настоящим соотношением сторон поста, поэтому высота контейнера сохраняется без картинки (при выгрузке медиа) и при пересоздании карточки из заглушки. При смене колонок `setColumns` не сбрасывает это соотношение. Версии импортов подняты (`cardComponent.js`, `gallery.js`, `galleryRuntime.js`, `puzzleLauncher.js`, `main.js`).
- Files: `R34/static/js/components/cardComponent.js`, `R34/static/js/components/gallery.js`, `R34/static/js/gallery/galleryLayout.js`, `R34/static/js/features/galleryRuntime.js`, `R34/static/js/features/gameLaunchers.js`, `R34/static/js/main.js`, `R34/index.html`.
- Validation: тесты `--strict` 79/79; в браузере на тестовом посте 800×4000: до разворота 400px, после — 2000px (`long-expanded`, без кнопки), пересозданная карточка без медиа — тоже 2000px и `long-expanded`.
- Known limitations: на реальной ленте с длинным постом и на Android-устройстве не проверял.

### FIX-056 — Релиз 0.1.3 и сравнение версий с суффиксом
- Date: 2026-12-16
- Area: Android / обновления / релиз
- Problem: версия `0.1.3` и `0.1.3-20` парсились одинаково (`[0, 1, 3]`), поэтому релиз без суффикса не считался новее версии с суффиксом; список изменений не был сохранён в репозитории.
- Fix: `AppUpdate.parse` теперь отделяет суффикс после `-`, а `AppUpdate.compare` считает версию без суффикса выше той же версии с суффиксом (`0.1.3 > 0.1.3-20`), с числовым сравнением суффиксов при их равенстве. `UpdateManager.checkDownloadedApk` сверяет имя версии скачанного APK с установленным. Версия поднята до `0.1.3` (versionCode 26); список изменений записан в сообщение коммита.
- Files: `android/app/src/main/java/ru/rule34/gallery/AppUpdate.java`, `UpdateManager.java`, `android/app/build.gradle`.
- Validation: тесты `--strict` 79/79; `assembleRelease` — `BUILD SUCCESSFUL`; `aapt`: versionCode 26, versionName 0.1.3; `apksigner`: `CN=Rule34 Gallery`, SHA-256 `dc36cb122b4c1a48c17a907312eb1c0c5a659b15ca6c4db58941f1f4ede21dea`; отдельная проверка `AppUpdate.compare`: `0.1.3 > 0.1.3-20`, `0.1.3 > 0.1.3-11-dev`, `0.1.2 < 0.1.3-20`.
- Known limitations: на Android-устройстве установка и обновление не проверялись.

### FIX-057 — Выделить CSS библиотеки пазлов в feature-модуль
- Date: 2026-12-16
- Area: frontend / architecture / responsive
- Problem: стили библиотеки пазлов, статистики и lightbox находились внутри
  общего `ui.css`, затрудняя изменение и проверку отдельного интерфейса.
- Fix: правила перенесены без изменения селекторов в
  `R34/static/css/features/puzzleLibrary.css`; файл подключён сразу после
  `ui.css`, cache key обновлён. Архитектурный тест и baseline `!important`
  закрепляют новый владелец стилей без увеличения общего числа overrides.
- Files: `R34/static/css/ui.css`,
  `R34/static/css/features/puzzleLibrary.css`, `R34/index.html`,
  `tests/run_tests.py`, `docs/architecture/INLINE_BASELINE.json`.
- Validation: `python tests/run_tests.py --strict` — 80/80; browser fixture
  loaded the module at 320×640, 390×844, 768×1024, 1024×768, 1440×900 and
  844×390; no horizontal overflow, stylesheet load failure or browser errors;
  mobile close target measured 44×44 px.
- Evidence: `CSS ownership: puzzle library feature`; live local CSS response
  and browser computed styles.
- Known limitations: full app is behind API-key login; only the isolated
  browser fixture was used to verify this CSS module.

### FIX-058 — Экранировать имена участников онлайн-пазла
- Date: 2026-12-16
- Area: frontend / security
- Problem: ник и имя победителя приходили от P2P-участника и вставлялись в
  HTML шаблоны через `innerHTML` без экранирования.
- Fix: `escapeHtml` применён во всех семи интерполяциях имени, включая lobby,
  race/co-op HUD и результаты; обновлены query cache keys по цепочке модулей.
  Добавлена проверка, ловящая небезопасную интерполяцию и содержащая безопасную
  и небезопасную фикстуры.
- Files: `R34/static/js/puzzle/onlineUI.js`,
  `R34/static/js/components/puzzleOnline.js`,
  `R34/static/js/components/puzzleLauncher.js`,
  `R34/static/js/features/gameLaunchers.js`,
  `tests/run_tests.py`,
  `android/app/src/main/java/ru/rule34/gallery/MainActivity.java`.
- Validation: `python tests/run_tests.py --strict` — 82/82; live browser
  проверил lobby, race/co-op HUD и окно результатов на строке с HTML-разметкой:
  разметка отображается текстом, внедрённых элементов нет, ошибок браузера 0.
  `:app:copyAppFiles` успешно; packaged assets совпадают с исходниками.
- Evidence: `online puzzle remote player names are HTML-escaped`; marker-элемент
  отсутствовал во всех четырёх отображениях.
- Known limitations: APK не собирался; полный вход в аккаунт и реальное P2P-
  соединение не тестировались.

### FIX-059 — Выделить стили выбора игры
- Date: 2026-12-16
- Area: frontend / architecture / responsive
- Problem: CSS модального выбора игры занимал около 500 строк в общем
  `ui.css`, вместе с unrelated UI и стилями других фич.
- Fix: модальное окно и его animation keyframes перенесены без изменения
  селекторов в `R34/static/css/features/gameChoice.css`; stylesheet подключён
  рядом с feature CSS. Добавлен guard на ownership; baseline `!important`
  не увеличился.
- Files: `R34/static/css/ui.css`,
  `R34/static/css/features/gameChoice.css`, `R34/index.html`,
  `tests/run_tests.py`, `docs/architecture/PROJECT_MAP.md`.
- Validation: strict suite 82/82; локальный браузер открыл реальный modal
  controller на 320/390/768/1024/1440 px и 844×390 landscape: внутренний
  overflow не найден, close работает; Android `copyAppFiles` успешен.
- Evidence: `CSS ownership: game choice feature`; modal measurements and
  browser interaction on the local server.
- Known limitations: full-page visual baseline comparison не выполнялся;
  CH-014 остаётся активным, так как другие shared CSS-файлы ещё смешаны.

### FIX-060 — Разделить стили Puzzle lobby по доменам
- Date: 2026-12-16
- Area: frontend / architecture / responsive
- Problem: `lobby.css` смешивал общий game shell с настройкой пазла, лобби,
  online status, результатами и breakpoint overrides.
- Fix: Puzzle UI извлечён в `features/puzzleSetup.css`,
  `features/puzzleLobby.css`, `features/puzzleOnline.css`,
  `features/puzzleResults.css` и `responsive/puzzle.css`. `lobby.css` оставляет
  общий игровой каркас; новые ссылки расположены после него для сохранения
  каскада. Mobile helper text and field labels use 16px text. Добавлена
  проверка владения селекторами.
- Files: `R34/static/css/lobby.css`, `R34/static/css/features/puzzleSetup.css`,
  `R34/static/css/features/puzzleLobby.css`,
  `R34/static/css/features/puzzleOnline.css`,
  `R34/static/css/features/puzzleResults.css`,
  `R34/static/css/responsive/puzzle.css`, `R34/index.html`,
  `tests/run_tests.py`, `docs/architecture/PROJECT_MAP.md`,
  `docs/architecture/INLINE_BASELINE.json`.
- Validation: strict suite 83/83; local browser at 320/390/768/1024/1440 px and
  844×390 landscape loaded all five modules without horizontal overflow or
  browser errors. At 320×640, setup content scrolls and the final hint remains
  reachable; online inputs use 16px text, controls meet 44px targets, and the
  online modal has no horizontal overflow. Android `copyAppFiles` succeeded and
  all six changed assets plus `index.html` match the source hashes.
- Evidence: `CSS ownership: Puzzle lobby features`.
- Known limitations: full-page visual baseline comparison и P2P session
  validation не выполнялись; CH-014 остаётся активным для остальных CSS-доменов.

### FIX-061 — Выделить стили инструктажа
- Date: 2026-12-16
- Area: frontend / architecture / responsive
- Problem: стили обучающего окна и кнопки инструктажа находились в общем
  `ui.css` вперемешку с настройками и другими компонентами.
- Fix: 253 строки стилей перенесены без изменения селекторов в
  `features/tutorial.css`, stylesheet подключён отдельно. На touch/mobile
  текст инструктажа и CTA увеличены до 16px, высота CTA — минимум 44px.
  Добавлен ownership guard, `!important` baseline не изменился.
- Files: `R34/static/css/ui.css`, `R34/static/css/features/tutorial.css`,
  `R34/index.html`, `tests/run_tests.py`,
  `docs/architecture/PROJECT_MAP.md`, `README.md`.
- Validation: strict suite 84/84; browser at 320×640 loaded the feature module,
  had no horizontal overflow or console errors, kept the footer CTA reachable
  by scrolling, and measured 16px body text / 44px touch targets. Android
  `copyAppFiles` succeeded; all affected stylesheets and `index.html` match the
  packaged assets by SHA-256.
- Evidence: `CSS ownership: tutorial feature`; live tutorial modal measurements.
- Known limitations: desktop full-page visual comparison was not performed;
  CH-014 remains active for the other mixed CSS domains.

### FIX-062 — Выделить стили live preview настроек
- Date: 2026-12-16
- Area: frontend / architecture / responsive
- Problem: мини-сайт предпросмотра оформления, полноэкранный режим и его
  адаптивная мобильная панель занимали около 680 строк в общем `ui.css`.
- Fix: preview rules перенесены в `features/settingsPreview.css`, включая
  sticky/mobile toggle и fullscreen rules. Связанные selectors удалены из
  `ui.css`; stylesheet загружается сразу после него, cache key обновлён.
  Добавлен ownership guard; `!important` baseline не вырос.
- Files: `R34/static/css/ui.css`,
  `R34/static/css/features/settingsPreview.css`, `R34/index.html`,
  `tests/run_tests.py`, `docs/architecture/PROJECT_MAP.md`, `README.md`.
- Validation: strict suite 85/85; live Appearance settings panel loaded the
  extracted CSS, collapsed/expanded preview worked at 320/390/768/844/1024/1440
  px, with no horizontal overflow or browser console errors. Android
  `copyAppFiles` and asset hash comparison succeeded.
- Evidence: `CSS ownership: settings preview feature`; live preview measurements.
- Known limitations: full-page pixel-diff was not captured; CH-014 remains
  active for other mixed stylesheets.

### FIX-063 — Выделить Puzzle HUD и управление
- Date: 2026-12-16
- Area: frontend / architecture / games
- Problem: стили лотка, статуса, индикатора загрузки и прогресса пазла
  находились в общем `ui.css`.
- Fix: Puzzle HUD, loader styles и `pzSpin` / `puzzle-progress-shine` keyframes
  перенесены в `features/puzzleHud.css`. Добавлен ownership guard, все
  `.puzzle-*` / `.pz-*` rules исключены из `ui.css`; `!important` baseline
  не изменился.
- Files: `R34/static/css/ui.css`, `R34/static/css/features/puzzleHud.css`,
  `R34/index.html`, `tests/run_tests.py`, `docs/architecture/PROJECT_MAP.md`.
- Validation: strict suite 85/85; browser loaded the feature stylesheet and
  confirmed `pzSpin`, loader size and tray overflow styles; no browser errors.
- Evidence: `CSS ownership: Puzzle lobby features`; computed styles.
- Known limitations: actual live Puzzle round and multiplayer session were not
  started; CH-014 remains active for other mixed CSS files.

### FIX-064 — Выделить стили Safe Screen
- Date: 2026-12-16
- Area: frontend / architecture / responsive
- Problem: Safe Screen overlay, toast, settings, file list, mobile handling
  and APK overrides were scattered through `ui.css`.
- Fix: all Safe Screen-specific selectors and keyframes consolidated in
  `features/safeScreen.css`; styles removed from `ui.css`. Seven
  `!important` declarations moved with the feature and the shared baseline
  decreased by the same amount.
- Files: `R34/static/css/ui.css`, `R34/static/css/features/safeScreen.css`,
  `R34/index.html`, `tests/run_tests.py`,
  `docs/architecture/INLINE_BASELINE.json`,
  `docs/architecture/PROJECT_MAP.md`, `README.md`.
- Validation: strict suite 86/86; browser confirmed the feature stylesheet
  loads, overlay is fixed and its close target is 44×44, with no console
  errors. Android `copyAppFiles` succeeded and all changed CSS plus `index.html`
  match packaged SHA-256 hashes.
- Evidence: `CSS ownership: Safe Screen feature`; live computed styles.
- Known limitations: full Safe Screen activation and APK launch were not
  exercised; CH-014 remains active for other mixed CSS files.

### FIX-065 — Выделить стили общих модальных компонентов
- Date: 2026-12-16
- Area: frontend / architecture / UI
- Problem: стили общего окна подтверждения и инструкции для API-ключа были
  встроены в общий settings stylesheet.
- Fix: стили подтверждения и API-key instruction вынесены без изменения
  селекторов в `components/confirmModal.css` и
  `components/instructionModal.css`. Оба модуля подключены отдельно,
  ownership guard проверяет их наличие, подключение и отсутствие их правил в
  `ui.css`; cache key общего stylesheet повышен.
- Files: `R34/static/css/ui.css`, `R34/static/css/components/confirmModal.css`,
  `R34/static/css/components/instructionModal.css`, `R34/index.html`,
  `tests/run_tests.py`, `docs/architecture/PROJECT_MAP.md`, `README.md`.
- Validation: strict suite 87/87; live browser opened the API-key instruction
  dialog and confirmed both component stylesheets load, modal styles apply,
  and there is no horizontal overflow or browser console error. Android
  `copyAppFiles` succeeded; source and packaged SHA-256 hashes match for 14/14
  changed HTML/CSS assets.
- Evidence: `CSS ownership: shared modal components`; live computed styles.
- Known limitations: the confirmation flow was not triggered to avoid changing
  user state; CH-014 remains active for other mixed CSS files.

### FIX-066 — Выделить компонент метаданных медиа
- Date: 2026-12-16
- Area: frontend / architecture / gallery
- Problem: метаданные, бейджи и like controls были распределены между
  `gallery.css` и `fullscreen.css`, включая overrides для инспектора и
  fullscreen-панели.
- Fix: shared rules и контекстные overrides собраны в
  `components/mediaMetadata.css`; оба исходных stylesheet очищены от этих
  селекторов. Удалены также неиспользуемые keyframes `shake` и
  `heart-pulse-glass` (ссылок на них в проекте нет). Ownership guard и
  `!important` baseline обновлены.
- Files: `R34/static/css/gallery.css`, `R34/static/css/fullscreen.css`,
  `R34/static/css/components/mediaMetadata.css`, `R34/index.html`,
  `tests/run_tests.py`, `docs/architecture/INLINE_BASELINE.json`,
  `docs/architecture/PROJECT_MAP.md`, `README.md`.
- Validation: strict suite 88/88; browser reload required the new component
  stylesheet and style checks for gallery/fullscreen metadata; no horizontal
  overflow or frontend console errors. Android `copyAppFiles` and 17/17
  packaged asset SHA-256 comparisons succeeded.
- Evidence: `CSS ownership: shared media metadata component`; live computed
  styles.
- Known limitations: a like action was not clicked to avoid changing user data;
  CH-014 remains active for other mixed CSS files.

### FIX-067 — Выделить панель информации fullscreen
- Date: 2026-12-16
- Area: frontend / architecture / media viewer / responsive
- Problem: настройки переключателя, выдвижной панели тегов/источника, мобильные
  переопределения и смещения fullscreen-контролов находились в `fullscreen.css`.
- Fix: панель и связанные open-state правила собраны в
  `components/fullscreenInfo.css`, включая desktop-позиционирование и mobile /
  landscape layout. `fullscreen.css` оставлен для оболочки и контролов; его
  размер уменьшен ниже порога 800 строк. Добавлен ownership guard, CSS
  cache key обновлён, `!important` baseline перенесён без роста.
- Files: `R34/static/css/fullscreen.css`,
  `R34/static/css/components/fullscreenInfo.css`, `R34/index.html`,
  `tests/run_tests.py`, `docs/architecture/INLINE_BASELINE.json`,
  `docs/architecture/PROJECT_MAP.md`, `README.md`.
- Validation: strict suite 89/89; browser verifies the component stylesheet,
  touch-sized close control and mobile layout without horizontal overflow.
  Android `copyAppFiles` and 18/18 packaged asset SHA-256 comparisons succeed.
- Evidence: `CSS ownership: fullscreen info component`; mobile computed styles.
- Known limitations: a live media viewer session was not opened; CH-014 remains
  active for other mixed CSS files.

### FIX-068 — Выделить базовые стили панели деталей карточки
- Area: frontend / architecture / gallery / responsive
- Problem: базовая панель подробностей карточки и её контент были частью
  смешанного `gallery.css`.
- Fix: базовые стили панели перенесены в `components/mediaDetails.css` с
  сохранением порядка загрузки. Responsive overrides остаются в `adaptive.css`,
  а shared hover/source-action rules — в `gallery.css`; их перенос потребует
  разделить правила, общие с `.media-extra-info` и другими source contexts.
  Добавлен ownership guard, обновлены cache key и `!important` baseline.
- Files: `R34/static/css/gallery.css`,
  `R34/static/css/components/mediaDetails.css`, `R34/index.html`,
  `tests/run_tests.py`, `docs/architecture/INLINE_BASELINE.json`,
  `docs/architecture/PROJECT_MAP.md`, `README.md`.
- Validation: strict suite 90/90; mobile и desktop computed styles и browser
  console проверены; Android `copyAppFiles` и packaged asset hashes проверены.
- Known limitations: responsive и shared hover/source-action rules пока
  распределены между `gallery.css` и `adaptive.css`; CH-014 остаётся активным.

### FIX-069 — Выделить инспектор карточки в многоколоночной галерее
- Area: frontend / architecture / gallery / responsive
- Problem: боковой инспектор, его адаптивное поведение и стили содержимого
  находились в общем файле галереи.
- Fix: базовая оболочка инспектора и контентные overrides перенесены в
  `features/galleryInspector.css`; responsive overrides остаются в
  `adaptive.css`. Сохранён порядок относительно остальных CSS-модулей и
  responsive stylesheet; добавлен ownership guard, обновлены cache key и
  `!important` baseline.
- Files: `R34/static/css/gallery.css`,
  `R34/static/css/features/galleryInspector.css`, `R34/index.html`,
  `tests/run_tests.py`, `docs/architecture/INLINE_BASELINE.json`,
  `docs/architecture/PROJECT_MAP.md`, `README.md`.
- Validation: strict suite 91/91; browser computed styles checked at mobile
  and desktop widths with no JS errors or horizontal overflow; Android
  `copyAppFiles` succeeded and 4/4 updated asset hashes match. `assembleDebug`
  remains blocked because no working Python 3.12 interpreter is available;
  `adb` is also unavailable for device installation.
- Known limitations: responsive overrides остаются в общем `adaptive.css`;
  CH-014 остаётся активным для других смешанных CSS-доменов.

### FIX-070 — Сгруппировать контролы громкости карточки
- Area: frontend / architecture / gallery / media controls
- Problem: базовые стили плавающего регулятора громкости медиа-карточки
  находились в `gallery.css`, хотя `controls.css` уже владел мобильными
  переопределениями этого компонента.
- Fix: базовые стили оболочки, ползунка и кнопки перемещены в начало
  `controls.css`, перед существующими responsive/container overrides.
  Пер-карточные state rules остаются в `gallery.css`; добавлен ownership guard,
  обновлены cache keys и `!important` baseline без увеличения общего числа.
- Files: `R34/static/css/gallery.css`, `R34/static/css/controls.css`,
  `R34/index.html`, `tests/run_tests.py`,
  `docs/architecture/INLINE_BASELINE.json`,
  `docs/architecture/PROJECT_MAP.md`, `README.md`.
- Validation: strict suite 92/92; browser computed styles checked on mobile
  and desktop; Android `copyAppFiles` succeeded and 5/5 updated asset hashes
  match.
- Known limitations: APK build remains blocked by missing Python 3.12; `adb`
  is unavailable for device installation.

### FIX-071 — Выделить общий блок источника медиа
- Area: frontend / architecture / gallery / media sources
- Problem: стили ссылки на источник и её responsive actions находились в
  `gallery.css`, несмотря на использование в карточках, drawer и inspector.
- Fix: shared `.media-source-block`, header/link/domain/row controls и правила
  ширины до 520px перенесены в `components/mediaSource.css`. Drawer и inspector
  сохраняют только контекстные overrides; модуль подключён перед ними, добавлен
  ownership guard и обновлён `!important` baseline без роста.
- Files: `R34/static/css/gallery.css`,
  `R34/static/css/components/mediaSource.css`, `R34/index.html`,
  `tests/run_tests.py`, `docs/architecture/INLINE_BASELINE.json`,
  `docs/architecture/PROJECT_MAP.md`, `README.md`.
- Validation: strict suite 93/93; mobile and desktop browser checks; Android
  `copyAppFiles` and 6/6 updated asset SHA-256 comparisons succeed. APK install
  remains blocked by unavailable Python 3.12 and `adb`.

### FIX-072 — Выделить стили карточки галереи
- Area: frontend / architecture / gallery
- Problem: оболочка карточки, virtualized-card states, multi-column layout,
  truncation and the GIF badge were part of the mixed gallery stylesheet.
- Fix: the card shell and its gallery-column states moved to
  `features/galleryCard.css`, loaded after `gallery.css` and before source /
  inspector modules. Ownership guard added; `!important` baseline moved without
  increasing the total.
- Files: `R34/static/css/gallery.css`,
  `R34/static/css/features/galleryCard.css`, `R34/index.html`,
  `tests/run_tests.py`, `docs/architecture/INLINE_BASELINE.json`,
  `docs/architecture/PROJECT_MAP.md`, `README.md`.
- Validation: strict suite 94/94; browser mobile and desktop computed styles
  and overflow checked with no JS errors; Android `copyAppFiles` succeeded and
  7/7 updated asset SHA-256 comparisons match.
- Known limitations: remaining gallery content/card controls and responsive
  overrides are still distributed across shared stylesheets; APK installation
  is unavailable in this environment.

### FIX-073 — Выделить общий компонент уведомлений
- Area: frontend / architecture / UI
- Problem: toast UI использовался настройками, Puzzle, Guess и fullscreen, но
  его позиционирование и состояния находились в смешанном `ui.css`.
- Fix: базовые состояния, варианты и мобильное размещение перенесены в
  `components/toast.css`; low-power override остаётся в `adaptive.css` как
  сквозное поведение. Добавлен ownership guard, CSS cache key и baseline
  обновлены без роста `!important`.
- Files: `R34/static/css/ui.css`,
  `R34/static/css/components/toast.css`, `R34/index.html`,
  `tests/run_tests.py`, `docs/architecture/INLINE_BASELINE.json`,
  `docs/architecture/PROJECT_MAP.md`, `README.md`.
- Validation: strict suite 95/95; browser checks of desktop/mobile toast layout;
  Android `copyAppFiles` and 3/3 updated asset SHA-256 comparisons succeed.

### FIX-074 — Выделить поиск по настройкам в feature-модуль
- Date: 2026-12-16
- Area: frontend / architecture / UI
- Problem: оформление заголовка и поиска настроек находилось в смешанном
  `ui.css`.
- Fix: стили шапки, поля и состояний поиска перенесены в
  `features/settingsSearch.css`; сохранён порядок каскада, добавлены ownership
  guard и отдельный cache key, `!important` baseline скорректирован без роста.
- Files: `R34/static/css/ui.css`,
  `R34/static/css/features/settingsSearch.css`, `R34/index.html`,
  `tests/run_tests.py`, `docs/architecture/INLINE_BASELINE.json`,
  `docs/architecture/PROJECT_MAP.md`, `README.md`,
  `docs/architecture/CHANGE_REGISTER.md`.
- Validation: `python tests/run_tests.py --strict` — 96/96; browser проверка
  desktop и 390px mobile, включая поиск без результатов и очистку; ошибок JS
  и горизонтального overflow нет. Android `:app:copyAppFiles` успешен;
  4/4 SHA-256 сравнения ресурсов совпадают.
- Evidence: CSS ownership test в `tests/run_tests.py`; live browser check на
  `127.0.0.1:3001`; source/Android assets SHA-256 verification.
- Known limitations: APK не устанавливался; CH-014 остаётся активным для
  остальных смешанных CSS-доменов.

### FIX-075 — Выделить оболочку вкладок настроек
- Date: 2026-12-17
- Area: frontend / architecture / UI
- Problem: header actions, reset control, tabs и settings shell находились в
  смешанном `ui.css`.
- Fix: стили оболочки и навигации настроек перенесены в
  `features/settingsShell.css`, подключён рядом с settings search и covered by
  ownership guard.
- Files: `R34/static/css/ui.css`,
  `R34/static/css/features/settingsShell.css`, `R34/index.html`,
  `tests/run_tests.py`, `docs/architecture/INLINE_BASELINE.json`,
  `docs/architecture/PROJECT_MAP.md`, `README.md`,
  `docs/architecture/CHANGE_REGISTER.md`.
- Validation: `python tests/run_tests.py --strict` — 97/97; browser check desktop
  and 390px mobile: shell/tabs render in their breakpoints, no JS errors or
  horizontal overflow. Android `:app:copyAppFiles` successful.
- Evidence: settings shell ownership test in `tests/run_tests.py`; live browser
  check on `127.0.0.1:3001`.
- Known limitations: APK installation not performed; remaining mixed CSS
  domains are tracked by CH-014.

### FIX-076 — Выделить общие строки и controls настроек
- Date: 2026-12-17
- Area: frontend / architecture / UI
- Problem: заголовки секций, строки настроек, статусные подписи, подсказки,
  range controls и мини-инпуты оставались в смешанном `ui.css`.
- Fix: общие settings rows/control стили перенесены в
  `features/settingsRows.css`, responsive override мини-инпута сохранён в том же
  модуле, добавлен ownership guard.
- Files: `R34/static/css/ui.css`,
  `R34/static/css/features/settingsRows.css`, `R34/index.html`,
  `tests/run_tests.py`, `docs/architecture/INLINE_BASELINE.json`,
  `docs/architecture/PROJECT_MAP.md`, `README.md`,
  `docs/architecture/CHANGE_REGISTER.md`.
- Validation: `python tests/run_tests.py --strict` — 98/98; browser check desktop
  and 390px mobile: settings rows/headings visible, mini-input mobile dimensions
  applied, no JS errors or horizontal overflow. Android `:app:copyAppFiles`
  successful.
- Evidence: settings rows ownership test in `tests/run_tests.py`; live browser
  check on `127.0.0.1:3001`.
- Known limitations: related settings option variants and expert editor styles
  remain tracked for subsequent CH-014 extraction steps.

### FIX-077 — Выделить фильтр длительности настроек
- Date: 2026-12-17
- Area: frontend / architecture / UI
- Problem: контейнер фильтра длительности, подписи и preset-кнопки были в
  смешанном `ui.css`.
- Fix: стили фильтра перенесены в `features/settingsDuration.css`, сохранены
  desktop/mobile размеры и active-состояние, добавлен ownership guard.
- Files: `R34/static/css/ui.css`,
  `R34/static/css/features/settingsDuration.css`, `R34/index.html`,
  `tests/run_tests.py`, `docs/architecture/INLINE_BASELINE.json`,
  `docs/architecture/PROJECT_MAP.md`, `README.md`,
  `docs/architecture/CHANGE_REGISTER.md`.
- Validation: `python tests/run_tests.py --strict` — 99/99; Android
  `:app:copyAppFiles` successful; browser check desktop and 390px mobile:
  preset visible, mobile minimum height 44px, no JS errors or horizontal
  overflow; 3/3 source/Android SHA-256 comparisons match.
- Evidence: duration ownership test in `tests/run_tests.py`; live browser check
  on `127.0.0.1:3001`.
- Known limitations: CH-014 remains active for remaining mixed settings and
  shared CSS domains.

### FIX-078 — Выделить advanced settings/perf-блоки
- Date: 2026-12-17
- Area: frontend / architecture / UI
- Problem: advanced options, color presets, perf-блоки и Turso/разметочные
  варианты settings были смешаны в `ui.css`.
- Fix: соответствующие стили перенесены в `features/settingsAdvanced.css`,
  добавлен ownership guard и cache key.
- Files: `R34/static/css/ui.css`,
  `R34/static/css/features/settingsAdvanced.css`, `R34/index.html`,
  `tests/run_tests.py`, `docs/architecture/INLINE_BASELINE.json`,
  `docs/architecture/PROJECT_MAP.md`, `README.md`,
  `docs/architecture/CHANGE_REGISTER.md`.
- Validation: `python tests/run_tests.py --strict` — 101/101; Android
  `:app:copyAppFiles` successful; browser desktop/mobile appearance tab checked,
  theme dots/picker rendered, no JS errors or horizontal overflow.
- Evidence: advanced settings ownership test; live browser check on
  `127.0.0.1:3001`.
- Known limitations: expert editor, remaining shared settings variants and
  full-page visual diff remain in CH-014 scope.

### FIX-079 — Настройки поведения шапки поиска при прокрутке
- Date: 2026-12-18
- Area: frontend / UI / mobile / Android WebView
- Problem: при обновлении до 0.1.3 шапка поиска раскрывалась от любого
  скролла вверх (порог 8px), что раздражало на телефоне и в APK.
- Fix: добавлены настройки «Шапка при прокрутке» (умная / только по нажатию /
  всегда компактная / всегда открыта), порог раскрытия (авто 24px ПК и 60px
  телефон, 16/60/120px), «Раскрывать только пальцем (без инерции)» и
  «Двухступенчатое раскрытие» (сначала строка поиска, потом полный блок по
  кнопке фильтров). Логика в `compactHeader.js`, стили в `search.css`,
  настройки в `appearanceSettings.js` и `settingsModal.js`.
- Files: `R34/static/js/features/compactHeader.js`,
  `R34/static/css/search.css`, `R34/index.html`,
  `R34/static/js/settings/appearanceSettings.js`,
  `R34/static/js/modals/settingsModal.js`,
  `R34/static/js/i18n/locales/en.js`.
- Validation: `python tests/run_tests.py --strict --no-pause` — 109/109.
- Known limitations: визуальная проверка на реальном телефоне/APK не
  выполнялась.

### FIX-080 — Исправления режима «Всегда компактная» и кнопки «Наверх»
- Date: 2026-12-18
- Area: frontend / UI / mobile
- Problem: режим «Всегда компактная» не применялся из-за кэша старых JS/CSS;
  кнопка «Наверх» на телефоне перекрывала нижнюю навигацию, потому что
  `settingsModal.css` загружается после `adaptive.css` и перебивал `bottom`.
- Fix: обновлены версии кэша (`compactHeader.js`, `appearanceSettings.js`,
  `settingsModal.js`, `search.css`, `settingsModal.css`), добавлено мобильное
  смещение кнопки «Наверх» в `settingsModal.css`, расширены описания настроек
  шапки и добавлены info-блоки для порога, инерции и двухступенчатого раскрытия.
- Validation: `python tests/run_tests.py --strict --no-pause` — 109/109;
  браузер 390×844: `is-compact` применяется, `#activeTags` скрыт, высота блока
  ~86px, кнопка фильтров видна; кнопка «Наверх» на 16px выше нижней навигации;
  режимы `smart`, `tap`, `always` и двухступенчатое раскрытие проверены.
- Known limitations: проверка на реальном Android-устройстве не выполнялась.

### FIX-081 — Описание защиты от длинных изображений, версия только в APK, подробности обновления
- Date: 2026-12-18
- Area: frontend / settings / Android update UI
- Problem: у «Защиты от длинных изображений» не было подробного описания;
  блок версии показывался на сайте из-за перекрытия `.r34-hidden` правилом
  `.settings-option { display: flex }`; в окне обновления не было описания патча.
- Fix: добавлен info-блок для защиты от длинных изображений; `.r34-hidden`
  усилен до `display: none !important`; в confirm-модалку добавлен
  раскрывающийся блок «Подробнее об обновлении» с текстом `notes` из релиза
  GitHub; обновлены версии кэша JS/CSS.
- Files: `R34/index.html`, `R34/static/css/ui.css`,
  `R34/static/css/components/confirmModal.css`,
  `R34/static/js/modals/confirmModal.js`,
  `R34/static/js/settings/appUpdate.js`, `R34/static/js/main.js`,
  `R34/static/js/features/settingsRuntime.js`, `R34/static/js/i18n/locales/en.js`.
- Validation: `python tests/run_tests.py --strict --no-pause` — 109/109;
  браузер: блок версии скрыт на сайте, info-блок длинных изображений есть,
  confirm-модалка раскрывает и скрывает описание обновления.
- Note: описание патча для релиза начинается с запроса пользователя придумать
  решение для шапки поиска.
- Known limitations: проверка на реальном Android-устройстве не выполнялась.

### FIX-082 — Синхронизация Android assets и проверки, которых не хватало тестам
- Date: 2026-12-18
- Area: Android assets / CSS cascade / tests
- Problem: изменения в `R34/` не попали в `android/app/src/main/assets/project`,
  поэтому в APK работали старые файлы; тесты не проверяли синхронизацию assets.
  Скрытие блока версии сделали через `!important`, что нарушает AUDIT_RULES п.6.
- Fix: `:app:copyAppFiles` выполнен, `ASSET_VERSION` поднят 6 → 7;
  `!important` убран, добавлено точечное правило `.settings-modal .r34-hidden`
  в `settingsModal.css` (специфичность выше `.settings-option` и
  `.settings-section-title`).
- New checks: `ANDROID` — сравнение файлов проекта с Android assets;
  `НАСТРОЙКИ UI` — описание длинных изображений, скрытие блока версии на сайте,
  передача `notes` в окно обновления. У каждой проверки есть фикстура
  «плохой код → ошибка» и «верный код → без ошибок».
- Files: `tests/run_tests.py`, `R34/static/css/ui.css`,
  `R34/static/css/features/settingsModal.css`, `R34/index.html`,
  `android/app/src/main/java/ru/rule34/gallery/MainActivity.java`,
  `android/app/src/main/assets/project/**`.
- Validation: `python tests/run_tests.py --strict --no-pause` — 117/117;
  браузер 390×844 и 1280×900: блок версии скрыт, info-блок длинных изображений
  открывается, окно обновления раскрывает «Подробнее об обновлении»;
  Android assets совпадают с проектом (160 файлов).
- Known limitations: проверка на реальном Android-устройстве не выполнялась.

### FIX-083 — Окно «Что нового» после обновления APK
- Date: 2026-12-18
- Area: Android / frontend modal / release notes
- Problem: после обновления APK пользователь не видел, какие изменения пришли в новой версии.
- Fix: добавлено окно «Что нового» в стиле инструктажа (`whats-new-modal`,
  `whatsNewModal.js`). Текст берётся из описания релиза на GitHub для
  установленной версии (`AppUpdate.forVersion`, тег `v<версия>`), разметка
  выводится безопасно через DOM без `innerHTML`. Android-класс `WhatsNew`
  отличает обновление от первой установки по `SharedPreferences` и
  `lastUpdateTime`/`firstInstallTime`; окно показывается один раз и только в
  APK. Версия поднята до `0.2.0` (versionCode 27), `ASSET_VERSION` — 8.
- Files: `R34/index.html`, `R34/static/js/modals/whatsNewModal.js`,
  `R34/static/js/settings/appUpdate.js`, `R34/static/js/modals/modalManager.js`,
  `R34/static/js/components/devPanel.js`, `R34/static/js/features/settingsRuntime.js`,
  `R34/static/js/main.js`, `android/app/src/main/java/ru/rule34/gallery/WhatsNew.java`,
  `android/app/src/main/java/ru/rule34/gallery/AppUpdate.java`,
  `android/app/src/main/java/ru/rule34/gallery/UpdateManager.java`,
  `android/app/src/main/java/ru/rule34/gallery/MainActivity.java`,
  `android/app/build.gradle`, `android/app/src/main/assets/project/**`.
- Validation: `python tests/run_tests.py --strict --no-pause` — 109/109;
  `javac` изменённых Java-файлов с `android.jar` — OK; в браузере без моста
  окно не открывается, с симуляцией `window.r34WhatsNew` открывается и
  выводит заголовки/списки/ссылки из markdown релиза, закрывается кнопкой;
  пустые notes и `ok:false` окно не открывают; 390×844 и десктоп.
- Known limitations: сборка APK не завершена в окружении (нет полного
  Python 3.12 с `ensurepip`/venv); проверка на устройстве не выполнялась.

### FIX-084 — Неточный счётчик при клиентских фильтрах и настройка длительности
- Date: 2026-12-18
- Area: frontend / search / settings
- Problem: фильтры GIF и минимальной длительности отсекают посты на клиенте,
  но счётчик показывал общее число без пояснения; в описаниях функций это не
  было сказано. В `appearanceSettings.js` обработчики длительности вызывали
  `updateDurationContainerUI` и `handleDurationChange`, которые в модуле не
  были определены, а `durationPresetBtns` брался из глобального id контейнера
  вместо списка кнопок — поэтому после переключения фильтра поле и пресеты
  оставались недоступны до повторного открытия настроек.
- Fix: описания GIF и длительности дополнены пояснением о клиентской
  фильтрации; при включённом фильтре рядом со счётчиком выводится пометка
  «неточно» с подсказкой (`updateCountDisplay` + стили в
  `searchSuggestions.css`). В `initAppearanceSettings` переданы
  `updateDurationContainerUI` и `handleDurationChange`, список пресетов
  ищется по `.duration-preset-btn`, после переключения/изменения фильтра
  обновляется счётчик.
- Files: `R34/index.html`, `R34/static/js/components/gallery.js`,
  `R34/static/js/settings/appearanceSettings.js`,
  `R34/static/js/modals/settingsModal.js`, `R34/static/css/features/searchSuggestions.css`,
  `R34/static/js/i18n/locales/en.js`, `R34/static/js/i18n/i18n.js`,
  `R34/static/js/features/galleryRuntime.js`, `R34/static/js/features/settingsRuntime.js`,
  `R34/static/js/main.js`, `android/app/src/main/assets/project/**`.
- Validation: `python tests/run_tests.py --strict --no-pause` — 109/109;
  браузер: включение/выключение фильтра сразу разблокирует и блокирует
  контролы, пресет «1м» и ввод «45» сохраняются, счётчик показывает «неточно»
  при GIF/длительности и скрывает пометку после выключения; тексты описаний
  содержат пояснение.
- Known limitations: проверка на реальном Android-устройстве не выполнялась.

### FIX-085 — Тонкая полоса прогресса видео в полноэкранном режиме
- Date: 2026-12-18
- Area: frontend / fullscreen video
- Problem: при скрытии пульта управления в полноэкранном видео не было тонкой полосы прогресса, как в карточках галереи.
- Fix: `VideoPlayer` создаёт `card-ambient-progress` и для `fullscreenMode`; в `fullscreen.css` добавлены правила показа/скрытия полосы по состоянию `.gallery-video-controls-wrapper.hide-controls` с той же плавной анимацией (opacity + translateY 0.24s), что в одноколоночном режиме. Полоса показывает заполнение и буфер через существующий `_updateProgress`.
- Files: `R34/static/js/components/videoPlayer.js`,
  `R34/static/css/fullscreen.css`, `R34/index.html`,
  `R34/static/js/components/fullscreenViewer.js`,
  `R34/static/js/gallery/galleryMediaLoader.js`,
  `android/app/src/main/assets/project/**`.
- Validation: `python tests/run_tests.py --strict --no-pause` — 109/109; браузер: в полноэкранном `VideoPlayer` полоса есть, при видимом пульте `opacity: 0`, при `.hide-controls` — `opacity: 1`, `bottom: 0`, высота 3px; заполнение и буфер обновляются (`scaleX`).
- Known limitations: проверка на реальном Android-устройстве не выполнялась.

### FIX-086 — Фильтры «Только GIF» и длительности взаимоисключающие
- Date: 2026-12-18
- Area: frontend / settings / filters
- Problem: «Только GIF» и «Фильтр мин. длительности видео» можно было включить одновременно, хотя оба отсекают ленту на клиенте и вместе дают пустую или непредсказуемую выдачу.
- Fix: в `appearanceSettings.js` включение «Только GIF» снимает фильтр длительности и блокирует его контролы, а включение фильтра длительности снимает «Только GIF» и перезагружает ленту без тега `gif`; при старте в `main.js` устаревшая пара из localStorage нормализуется в пользу «Только GIF». Версии импортов подняты по цепочке `appearanceSettings.js → settingsModal.js → settingsRuntime.js → main.js → index.html`, `ASSET_VERSION` в Android поднят до 9.
- Files: `R34/static/js/settings/appearanceSettings.js`, `R34/static/js/modals/settingsModal.js`, `R34/static/js/features/settingsRuntime.js`, `R34/static/js/main.js`, `R34/index.html`, `android/app/src/main/java/ru/rule34/gallery/MainActivity.java`, `android/app/src/main/assets/project/**`.
- Validation: `python tests/run_tests.py --strict --no-pause` — 109/109; браузер: включение GIF снимает длительность и блокирует её контролы, включение длительности снимает GIF и разблокирует контролы,   сохранённая пара `true/true` после перезагрузки нормализуется в GIF=true/duration=false; release APK собран.
- Known limitations: проверка на реальном Android-устройстве не выполнялась.

### FIX-087 — Стабилизация работы на телефонах и в APK
- Date: 2026-12-19
- Area: Android / frontend / backend / stability
- Problem: на слабых телефонах WebView-рендерер при нехватке памяти роняет всё
  приложение; на Android 15 (edge-to-edge) клавиатура перекрывает поле поиска;
  JS-мост скачивания зовёт `requestPermissions` не из главного потока; повторный
  тап «Скачать обновление» запускает вторую загрузку в тот же файл; при смене
  темы/шрифта/языка системы Activity пересоздаётся и теряет состояние страницы;
  видео и GIF продолжают играть при свёрнутом приложении; часть JSON-файлов в
  `.secrets` и `game_data` пишется без атомарной замены; при падении Python-сервера
  экран загрузки ждёт 60 секунд вместо показа причины; вход не ограничивает
  ожидание ответа по времени; WebView принимал любой `127.0.0.1`-порт и хранил
  резервную копию `.secrets` в облаке.
- Fix: `WebViewHost` обрабатывает `onRenderProcessGone` и пересоздаёт WebView;
  allowlist навигации ограничен точным адресом локального сервера; в манифесте
  `allowBackup=false`, `adjustResize`, расширен `configChanges`; `MainActivity`
  учитывает IME-инсеты на Android 15, безопасно чистит WebView и показывает
  причину падения сервера; `MediaDownloads` переносит запрос разрешений в UI-поток;
  `UpdateManager` блокирует параллельную загрузку; `storage_utils` пишет ключ,
  сессию, избранные теги, Turso, настройки и игровой кэш через временный файл;
  `backgroundPause.js` ставит медиа на паузу при уходе приложения в фон;
  `login.html/login.js` получили `viewport-fit=cover`, safe-area отступы и таймаут
  запроса; `ASSET_VERSION` поднят до 11.
- Files: `android/app/src/main/AndroidManifest.xml`,
  `android/app/src/main/java/ru/rule34/gallery/MainActivity.java`,
  `WebViewHost.java`, `MediaDownloads.java`, `UpdateManager.java`, `AppServer.java`,
  `handlers/storage_utils.py`, `R34/static/js/backgroundPause.js`,
  `R34/login.html`, `R34/static/js/login.js`,
  `docs/architecture/CHANGE_REGISTER.md`, `CHANGE_ARCHIVE.md`.
- Validation: `node --check`, `py_compile`, `python tests/run_tests.py --strict`,
  сборка Android-модуля.
- Known limitations: проверка на реальном Android-устройстве не выполнялась;
  Android 15 IME-отступы проверены только компиляцией и логикой инсетов.

### FIX-088 — Разделить Appearance Settings на модули
- Date: 2026-12-19
- Area: frontend / settings / architecture
- Problem: `appearanceSettings.js` содержал 1425 строк и смешивал акцент,
  фон, размеры, карточки, шапку, фильтры ленты, Turso, предпросмотр и сброс;
  часть DOM-элементов бралась через неявные глобальные имена.
- Fix: логика разделена на 8 модулей в `settings/appearance/`; главный
  `appearanceSettings.js` оставлен композицией и возвращает прежний API.
  Явные `document.getElementById`, общее состояние сортировки через
  `sortState`, версии кэша подняты по цепочке
  `appearanceSettings.js → settingsModal.js → settingsRuntime.js → main.js →
  index.html`, `ASSET_VERSION` поднят до 12.
- Files: `R34/static/js/settings/appearanceSettings.js`,
  `R34/static/js/settings/appearance/*.js`,
  `R34/static/js/modals/settingsModal.js`,
  `R34/static/js/features/settingsRuntime.js`, `R34/static/js/main.js`,
  `R34/index.html`, `android/app/src/main/java/ru/rule34/gallery/MainActivity.java`,
  `docs/architecture/INLINE_BASELINE.json`, `PROJECT_MAP.md`, `REFACTOR_PLAN.md`,
  `CHANGE_REGISTER.md`.
- Validation: `python tests/run_tests.py --strict --no-pause`, `node --check`,
  синхронизация ассетов и сборка release APK.
- Known limitations: поведение проверено тестами и сборкой; живой браузер и
  реальное Android-устройство не проверялись.

### FIX-089 — Разделить Expert Styles Editor и обновить дерево README
- Date: 2026-12-19
- Area: frontend / settings / architecture
- Problem: `components/expertStylesEditor.js` содержал 1382 строки и смешивал
  данные CSS-переменных, разбор значений, справку и рендер всего редактора.
  В README не было новых модулей `settings/appearance/`.
- Fix: данные, утилиты и рендер вынесены в `components/expert/`; главный файл
  стал классом на 76 строк с прежним API. Дерево проекта в `README.md` и
  `README.en.md` дополнено модулями `settings/appearance/` и
  `components/expert/`. Версии импортов подняты по цепочкам
  `expertStylesEditor.js → features/expertStylesEditor.js` и
  `appearanceSettings.js → appearanceReset.js`; `ASSET_VERSION` — до 13.
- Files: `R34/static/js/components/expertStylesEditor.js`,
  `R34/static/js/components/expert/*.js`, `R34/static/js/features/expertStylesEditor.js`,
  `R34/static/js/features/settingsRuntime.js`, `R34/static/js/modals/settingsModal.js`,
  `R34/static/js/settings/settingsTabs.js`, `backupSettings.js`, `systemSettings.js`,
  `appearanceSettings.js`, `appearance/appearanceReset.js`, `R34/static/js/main.js`,
  `R34/index.html`, `README.md`, `README.en.md`, `PROJECT_MAP.md`, `REFACTOR_PLAN.md`,
  `INLINE_BASELINE.json`, `MainActivity.java`.
- Validation: `python tests/run_tests.py --strict --no-pause`, `node --check`,
  синхронизация ассетов и сборка release APK.
- Known limitations: живой браузер и реальное Android-устройство не проверялись.

### FIX-090 — Разделить Fullscreen Viewer на модули
- Date: 2026-12-19
- Area: frontend / media viewer / architecture
- Problem: `components/fullscreenViewer.js` содержал 1728 строк и смешивал
  сборку слайдов, видео/фото, панель информации, экраны загрузки и конца ленты,
  жесты, клавиатуру и очистку просмотра.
- Fix: логика разделена на 6 модулей в `components/fullscreen/`: жесты
  (`fullscreenGestures.js`), панель информации (`fullscreenInfoPanel.js`),
  экраны загрузки/конца и loader (`fullscreenSlides.js`), сборка и анимация
  слайда (`fullscreenMedia.js`), видео-слайд (`fullscreenVideoSlide.js`) и
  фото-слайд (`fullscreenImageSlide.js`). Главный файл оставлен координатором
  на 525 строк и сохранил все публичные методы для `gallery.js`. Версии кэша
  подняты по цепочке `fullscreenViewer.js → gallery.js → galleryRuntime.js →
  main.js → index.html`; `ASSET_VERSION` поднят до 14.
- Files: `R34/static/js/components/fullscreenViewer.js`,
  `R34/static/js/components/fullscreen/*.js`,
  `R34/static/js/components/gallery.js`,
  `R34/static/js/features/galleryRuntime.js`, `R34/static/js/main.js`,
  `R34/index.html`, `MainActivity.java`, `README.md`, `README.en.md`,
  `docs/architecture/INLINE_BASELINE.json`, `PROJECT_MAP.md`,
  `REFACTOR_PLAN.md`.
- Validation: `node --check`, `python tests/run_tests.py --strict --no-pause`,
  синхронизация ассетов и сборка release APK. Проверка в браузере на живом
  сервере `127.0.0.1:3011`: открытие полноэкранного просмотра поста из ленты,
  фото/GIF-слайд, слайдшоу-панель, панель информации, закрытие панели по Esc и
  фону, листание стрелкой и свайпом, выход свайпом вправо, видео-слайд с
  `VideoPlayer`, очистка контейнера; вкладки «Оформление» и «CSS-редактор»
  настроек тоже открываются без ошибок.
- Known limitations: проверка на реальном Android-устройстве не выполнялась.
  При закрытии панели информации в консоли остаётся предупреждение браузера
  про `aria-hidden` у кнопки в фокусе (поведение перенесено из старого кода).

### FIX-091 — Разделить Puzzle Game и Puzzle UI на модули
- Date: 2026-12-19
- Area: frontend / puzzle / architecture
- Problem: `components/puzzleGame.js` содержал 2686 строк и смешивал загрузку,
  поле, рендер, действия, кооп и победу; `puzzle/puzzleUI.js` содержал 1210 строк
  и смешивал модалки библиотеки, статистики и полного просмотра.
- Fix: `puzzleGame.js` разделён на координатор (703 строки) и 8 модулей в
  `puzzle/`: `puzzleLoader.js`, `puzzleBoardSize.js`, `puzzleJigsaw.js`,
  `puzzleInit.js`, `puzzleBoardRender.js`, `puzzleBoardActions.js`,
  `puzzleCoop.js`, `puzzleWin.js`. `puzzleUI.js` стал фасадом (17 строк) для
  `puzzleLibraryModal.js`, `puzzleStatsModal.js`, `puzzleFullImage.js` и
  `puzzleModalUtils.js`. Состояние сессии, storage и online-sync не менялись.
  Версии кэша подняты: `puzzleUI.js?v=2.6.0`, `puzzleGame.js?v=2.6.0`,
  `puzzleLauncher.js?v=2.6.0`, `main.js?v=2.9.24`; `ASSET_VERSION` — до 15.
- Files: `R34/static/js/components/puzzleGame.js`,
  `R34/static/js/puzzle/puzzleLoader.js`, `puzzleBoardSize.js`, `puzzleJigsaw.js`,
  `puzzleInit.js`, `puzzleBoardRender.js`, `puzzleBoardActions.js`,
  `puzzleCoop.js`, `puzzleWin.js`, `puzzleUI.js`, `puzzleLibraryModal.js`,
  `puzzleStatsModal.js`, `puzzleFullImage.js`, `puzzleModalUtils.js`,
  `R34/static/js/components/puzzleLauncher.js`,
  `R34/static/js/features/gameLaunchers.js`, `R34/index.html`,
  `MainActivity.java`, `README.md`, `README.en.md`, `PROJECT_MAP.md`,
  `REFACTOR_PLAN.md`, `INLINE_BASELINE.json`.
- Validation: `node --check`, `python tests/run_tests.py --strict --no-pause`
  (109/109), сборка release APK. Проверка в браузере на живом сервере
  `127.0.0.1:3011`: пазл запускается из поста, поле 8x10 (80 деталей),
  вступление и таймер работают, клик по детали выбирает её; библиотека пазлов
  открывается (31 запись), статистика открывается, полный просмотр картинки
  открывается и закрывается по Esc, подсказка-исходник переключается, выход из
  пазла возвращает ленту; ошибок в консоли нет.
- Known limitations: проверка на реальном Android-устройстве не выполнялась;
  реальная победа и онлайн-кооп в браузере не проверялись, чтобы не менять
  сохранённые данные пользователя.

### FIX-092 — Вынести мобильные экраны из adaptive.css
- Date: 2026-12-19
- Area: frontend / CSS / architecture
- Problem: `adaptive.css` содержал 1464 строки и смешивал базовые breakpoints
  с мобильной навигацией, мультиколоночным режимом, малыми/большими экранами и
  low-power правилами.
- Fix: хвост файла (строки 773–1464) перенесён в
  `R34/static/css/responsive/adaptiveScreens.css` (698 строк). `adaptive.css`
  уменьшен до 771 строки. Новый файл подключён сразу после `adaptive.css`, поэтому
  порядок каскада не изменился. `adaptive.css?v=3.0.38`, `main.js?v=2.9.25`,
  `ASSET_VERSION = "16"`. `!important` перенесены в `INLINE_BASELINE.json` без
  роста общего числа: `adaptive.css` 256 → 176, `adaptiveScreens.css` 80.
- Files: `R34/static/css/adaptive.css`,
  `R34/static/css/responsive/adaptiveScreens.css`, `R34/index.html`,
  `MainActivity.java`, `README.md`, `README.en.md`, `PROJECT_MAP.md`,
  `INLINE_BASELINE.json`.
- Validation: `python tests/run_tests.py --strict --no-pause` — 109/109.
  Браузер на живом сервере `127.0.0.1:3011`: `adaptiveScreens.css` загружается
  сразу после `adaptive.css`, правило `.mobile-bottom-nav`, keyframes
  `navIconPop` и медиа-блоки применяются, нижняя навигация на мобильной ширине
  показана и оформлена, ошибок в консоли нет.
- Known limitations: проверка на реальном Android-устройстве не выполнялась.

### FIX-093 — Разделить base.css на base, forms и primitives
- Date: 2026-12-19
- Area: frontend / CSS / architecture
- Problem: `base.css` содержал 1516 строк: токены, reset, типографику, формы,
  кнопки, переключатели, loader/error, утилиты и анимации.
- Fix: `base.css` оставлен с токенами, reset, типографикой, табами и базовыми
  keyframes (529 строк). Формы (429 строк) вынесены в
  `R34/static/css/components/forms.css`, кнопки/переключатели/loader/эффекты
  (558 строк) — в `R34/static/css/primitives.css`. Новые файлы подключены сразу
  после `base.css` в исходном порядке: `base.css`, `forms.css`, `primitives.css`;
  каскад не изменился. `login.html` получает `primitives.css` для keyframes
  `springIn`. `base.css?v=3.0.27`. `!important` разделены в
  `INLINE_BASELINE.json` без роста: `base.css` 12 → 1, `forms.css` 4,
  `primitives.css` 7.
- Files: `R34/static/css/base.css`,
  `R34/static/css/components/forms.css`, `R34/static/css/primitives.css`,
  `R34/index.html`, `R34/login.html`, `README.md`, `README.en.md`,
  `PROJECT_MAP.md`, `INLINE_BASELINE.json`.
- Validation: `python tests/run_tests.py --strict --no-pause` — 109/109.
  Браузер на живом сервере `127.0.0.1:3011`: файлы загружаются в порядке
  `base.css`, `components/forms.css`, `primitives.css`; поля ввода (46 правил) и
  range-слайдер (53 правила) применяются, страница ленты и нижняя навигация
  отображаются как раньше, ошибок в консоли нет.
- Known limitations: проверка на реальном Android-устройстве не выполнялась.

### FIX-094 — Явные зависимости вместо appRefs в настройках и ModeController
- Date: 2026-12-19
- Area: frontend / settings / architecture
- Problem: `appearanceGalleryControls.js` читал `appRefs.gallery`,
  `appRefs.galleryController` и `appRefs.tagSearch`; `appearanceThemeControls.js`
  читал `appRefs.tagSearch`; `ModeController` читал
  `appRefs.galleryController`; `ExcludedTagsSync` держал запасной
  `appRefs.tagSearch`. Модули зависели от общего изменяемого объекта.
- Fix: `galleryRuntime` возвращает `gallery`, `galleryController`, `tagSearch`;
  `main.js` передаёт их как `galleryServices` через `settingsRuntime` →
  `settingsModal` → `appearanceSettings` → `appearanceGalleryControls` и
  `appearanceThemeControls`. `ModeController` получает `galleryController`
  параметром конструктора. `ExcludedTagsSync` по умолчанию возвращает `null`
  вместо `appRefs.tagSearch`. Импорты `appRefs` из этих модулей удалены.
  Версии: `main.js?v=2.9.26`, `settingsRuntime.js?v=1.0.9`,
  `settingsModal.js?v=2.7.15`, `appearanceSettings.js?v=2.0.8`,
  `galleryRuntime.js?v=1.0.10`, `ASSET_VERSION = "17"`.
- Files: `R34/static/js/settings/appearance/appearanceGalleryControls.js`,
  `appearanceThemeControls.js`, `R34/static/js/settings/appearanceSettings.js`,
  `R34/static/js/features/settingsRuntime.js`, `R34/static/js/modals/settingsModal.js`,
  `R34/static/js/main.js`, `R34/static/js/controllers/modeController.js`,
  `R34/static/js/features/galleryRuntime.js`,
  `R34/static/js/modals/excludedTagsSync.js`, `R34/index.html`,
  `MainActivity.java`, `PROJECT_MAP.md`, `REFACTOR_PLAN.md`.
- Validation: `node --check` всех изменённых файлов,
  `python tests/run_tests.py --strict --no-pause` — 109/109. Браузер на живом
  сервере `127.0.0.1:3011`: страница загружается без ошибок, окно настроек
  открывается, переключатель поведения клика по тегу сохраняет значение и
  вызывает обновление тегов, режимы «Избранное» и «Галерея» переключаются,
  ошибок в консоли нет.
- Known limitations: проверка на реальном Android-устройстве не выполнялась;
  остальные модули всё ещё используют `appRefs`.

### FIX-095 — Вынести строку поиска и шапку из search.css
- Date: 2026-12-19
- Area: frontend / CSS / architecture
- Problem: `search.css` содержал 922 строки и смешивал панель поиска и теги
  со строкой поиска, кнопкой режима тегов и поведением компактной шапки.
- Fix: хвост файла (строки 727–922) перенесён в
  `R34/static/css/features/searchBar.css` (202 строки). `search.css` уменьшен
  до 725 строк и стал ниже порога ~800. Новый файл подключён сразу после
  `search.css`, порядок каскада не изменился. `search.css?v=3.0.33`,
  `main.js?v=2.9.27`, `ASSET_VERSION = "18"`. В вынесенном файле нет
  `!important`, поэтому `INLINE_BASELINE.json` для него не менялся.
- Files: `R34/static/css/search.css`,
  `R34/static/css/features/searchBar.css`, `R34/index.html`,
  `MainActivity.java`, `README.md`, `PROJECT_MAP.md`, `REFACTOR_PLAN.md`.
- Validation: `python tests/run_tests.py --strict --no-pause` — 109/109.
  Браузер на живом сервере `127.0.0.1:3011`: `searchBar.css` загружается сразу
  после `search.css` (24 правила), строка поиска отображается (flex, 48px),
  кнопка режима тегов на месте, ошибок в консоли нет.
- Known limitations: проверка на реальном Android-устройстве не выполнялась.

### FIX-096 — Явные зависимости в appearanceBehaviorControls и devPanel
- Date: 2026-12-19
- Area: frontend / settings / architecture
- Problem: `appearanceBehaviorControls.js` читал `appRefs.gallery`,
  `appRefs.galleryApp`, `appRefs.galleryController`, `appRefs.tagSearch`,
  `appRefs.devPanel` и `appRefs.ensureDevPanel`.
- Fix: `features/devPanel.js` экспортирует `ensureDevPanel` и `getDevPanel`.
  `main.js` передаёт `gallery`, `galleryController`, `tagSearch`,
  `getDevPanel` и `ensureDevPanel` через `galleryServices` → `settingsRuntime` →
  `settingsModal` → `appearanceSettings` → `appearanceBehaviorControls`.
  Импорт `appRefs` из `appearanceBehaviorControls.js` удалён.
  Версии: `main.js?v=2.9.27`, `settingsRuntime.js?v=1.0.10`,
  `settingsModal.js?v=2.7.16`, `appearanceSettings.js?v=2.0.9`.
- Files: `R34/static/js/settings/appearance/appearanceBehaviorControls.js`,
  `R34/static/js/features/devPanel.js`, `R34/static/js/main.js`,
  `R34/static/js/features/settingsRuntime.js`, `R34/static/js/modals/settingsModal.js`,
  `R34/static/js/settings/appearanceSettings.js`, `PROJECT_MAP.md`,
  `REFACTOR_PLAN.md`.
- Validation: `node --check` изменённых файлов,
  `python tests/run_tests.py --strict --no-pause` — 109/109. Браузер на живом
  сервере `127.0.0.1:3011`: настройки открываются, тумблер режима разработчика
  монтирует панель, включает её (`display: flex`), выключает (`display: none`)
  и пишет `true`/`false` в localStorage; исходное состояние восстановлено,
  ошибок в консоли нет.
- Known limitations: проверка на реальном Android-устройстве не выполнялась.

### FIX-097 — TagSearch и CardComponent без appRefs
- Date: 2026-12-19
- Area: frontend / gallery / architecture
- Problem: `cardComponent.js` читал `appRefs.tagSearch` и
  `appRefs.addExcludedTag`; `tagSearch.js` читал `appRefs.addExcludedTag` и
  `appRefs.removeExcludedTag`. `galleryRuntime.js` создавал функции исключения
  после `TagSearch`, поэтому передать их сразу было нельзя.
- Fix: `Gallery` получил поля `tagSearch` и `addExcludedTag`, `galleryRuntime`
  заполняет их после создания галереи. `CardComponent.createExtraInfo` берёт
  `tagSearch` и `addExcludedTag` из параметра `gallery`. `TagSearch` принимает
  колбэки `addExcludedTag`/`removeExcludedTag` в конструкторе; `galleryRuntime`
  создаёт их до `TagSearch` и сохраняет legacy-поля `appRefs` для остальных
  модулей. Импорты `appRefs` из `cardComponent.js` и `tagSearch.js` удалены.
  Версии: `cardComponent.js?v=2.7.6`, `tagSearch.js?v=2.4.11`,
  `gallery.js?v=2.8.8`, `galleryRuntime.js?v=1.0.11`, `main.js?v=2.9.28`,
  `ASSET_VERSION = "19"`.
- Files: `R34/static/js/components/cardComponent.js`,
  `R34/static/js/components/tagSearch.js`, `R34/static/js/components/gallery.js`,
  `R34/static/js/features/galleryRuntime.js`, `R34/static/js/main.js`,
  `R34/index.html`, `MainActivity.java`, `README.md`, `PROJECT_MAP.md`,
  `REFACTOR_PLAN.md`.
- Validation: `node --check` изменённых файлов,
  `python tests/run_tests.py --strict --no-pause` — 109/109. Браузер на живом
  сервере `127.0.0.1:3011`: `gallery.tagSearch === appRefs.tagSearch`, колбэки
  исключения на месте, клик по тегу в `createExtraInfo` включает и выключает
  тег, активные теги отображаются в `#activeTags`, исходный список тегов
  восстановлен, ошибок в консоли нет. В `README.md` обновлены строки структуры
  для `controllers/`, `features/` и `modals/`.
- Known limitations: проверка на реальном Android-устройстве не выполнялась;
  реальная запись исключённых тегов на сервер не вызывалась.

### FIX-098 — VideoPlayer, Fullscreen, backgroundPause и SafeScreen без appRefs
- Date: 2026-12-19
- Area: frontend / gallery / architecture
- Problem: `videoPlayer.js` хранил активные плееры и флаг scroll-обработчика
  в `appRefs`; `fullscreenViewer.js` и `fullscreenGestures.js` читали
  `appRefs.reachedEnd` и `appRefs.safeScreen`; `backgroundPause.js` читал
  `appRefs.galleryController`; `initSafeScreen.js` повсюду обращался к
  `appRefs.safeScreen`.
- Fix: `videoPlayer.js` перенёс реестр плееров и флаг обработчика в модульные
  переменные. `Gallery` получил поля `galleryController` и `safeScreen`,
  `galleryRuntime({ safeScreen })` заполняет их; `main.js` передаёт Safe Screen
  из `initSafeScreen()` в `initGalleryRuntime`. `FullscreenViewer` и
  `fullscreenGestures` читают `g.galleryController.reachedEnd` и
  `g.safeScreen.isActive`. `backgroundPause.js` получает resume-handler через
  `setBackgroundResumeHandler`, его регистрирует `galleryRuntime`. Версии:
  `videoPlayer.js?v=2.6.42`, `fullscreenViewer.js?v=2.10.1`,
  `gallery.js?v=2.8.9`, `galleryRuntime.js?v=1.0.13`, `main.js?v=2.9.30`,
  `ASSET_VERSION = "20"`.
- Files: `R34/static/js/components/videoPlayer.js`,
  `R34/static/js/components/fullscreenVideoSlide.js`,
  `R34/static/js/gallery/galleryMediaLoader.js`,
  `R34/static/js/gallery/galleryVirtualization.js`,
  `R34/static/js/components/gallery.js`,
  `R34/static/js/components/fullscreenViewer.js`,
  `R34/static/js/components/fullscreen/fullscreenGestures.js`,
  `R34/static/js/backgroundPause.js`, `R34/static/js/init/initSafeScreen.js`,
  `R34/static/js/features/galleryRuntime.js`, `R34/static/js/main.js`,
  `R34/index.html`, `MainActivity.java`, `README.md`, `PROJECT_MAP.md`,
  `REFACTOR_PLAN.md`.
- Validation: `node --check` изменённых файлов,
  `python tests/run_tests.py --strict --no-pause` — 109/109. Браузер на живом
  сервере `127.0.0.1:3011`: загружены `galleryRuntime.js?v=1.0.13`,
  `gallery.js?v=2.8.9`, `fullscreenViewer.js?v=2.10.1`; `gallery.safeScreen` и
  `gallery.galleryController` связаны; снятие `modal-open` при видимой
  странице вызывает `resumeInfiniteScroll` (1 раз); тестовый `VideoPlayer`
  создаётся и очищается без ошибок; полноэкранный режим открывается,
  `prev` отключён на первом слайде, `next` на последнем включается только при
  `reachedEnd = true`; ошибок в консоли нет.
- Known limitations: проверка на реальном Android-устройстве не выполнялась;
  `initSafeScreen.js` пока сохраняет запись `appRefs.safeScreen` для старых
  читателей.

### FIX-099 — SafeScreen, GalleryController, PuzzleGame и онлайновый UI без appRefs
- Date: 2026-12-19
- Area: frontend / puzzle / architecture
- Problem: `safeScreen.js` читал и писал `appRefs.gallery`,
  `appRefs.activePuzzleGame` и `appRefs.puzzleGameActive`;
  `galleryController.js` читал `appRefs.puzzleGameActive`/`_forceLoadPosts` и
  хранил `_rateLimitInterval` в `appRefs`; `puzzleGame.js`, `puzzleLauncher.js`,
  `onlineUI.js` и `puzzleLoader.js` использовали `appRefs` для активного пазла,
  загрузчика постов и observer галереи.
- Fix: создан `R34/static/js/state/puzzleState.js` с явным API
  (`getActivePuzzleGame`, `setActivePuzzleGame`, `isPuzzleGameActive`,
  `setPuzzleGameActive`, `isForceLoadPosts`, `setForceLoadPosts`,
  `getLoadMorePostsForPuzzle`, `setLoadMorePostsForPuzzle`). `SafeScreen`
  получает галерею через `bindGallery`, `main.js` вызывает его после
  `initGalleryRuntime`. `PuzzleGame` принимает `{ gallery }` четвёртым
  параметром; `puzzleLauncher` передаёт галерею при создании игры,
  `puzzleLoader` и `destroy()` используют `game.gallery`/`this.gallery`.
  `GalleryController` хранит `_rateLimitInterval` в `this`. Версии:
  `puzzleGame.js?v=2.6.1`, `puzzleOnline.js?v=2.6.1`, `onlineUI.js?v=2.6.1`,
  `puzzleLauncher.js?v=2.6.1`, `gallery.js?v=2.8.10`,
  `galleryController.js?v=2.5.19`, `galleryRuntime.js?v=1.0.14`,
  `main.js?v=2.9.32`, `ASSET_VERSION = "21"`.
- Files: `R34/static/js/state/puzzleState.js`,
  `R34/static/js/components/safeScreen.js`, `R34/static/js/main.js`,
  `R34/static/js/controllers/galleryController.js`,
  `R34/static/js/components/gallery.js`, `R34/static/js/components/puzzleGame.js`,
  `R34/static/js/puzzle/puzzleLoader.js`,
  `R34/static/js/components/puzzleLauncher.js`, `R34/static/js/puzzle/onlineUI.js`,
  `R34/static/js/components/puzzleOnline.js`,
  `R34/static/js/features/galleryRuntime.js`, `R34/static/js/features/gameLaunchers.js`,
  `R34/index.html`, `MainActivity.java`, `README.md`, `README.en.md`,
  `PROJECT_MAP.md`, `REFACTOR_PLAN.md`.
- Validation: `node --check` изменённых файлов,
  `python tests/run_tests.py --strict --no-pause` — 109/109. Браузер на живом
  сервере `127.0.0.1:3011`: загружены новые версии модулей, старые поля
  `appRefs` для пазла отсутствуют, `safeScreen.gallery === appRefs.gallery`,
  Safe Screen открывается и закрывается без ошибок, `PuzzleGame` с
  `{ gallery }` запускает пазл (63 детали, статус `preview`), `destroy()`
  убирает оверлей, сбрасывает состояние пазла и возвращает ленту; ошибок в
  консоли нет.
- Known limitations: проверка на реальном Android-устройстве не выполнялась;
  `puzzleLauncher` и `onlineUI` ещё читают `appRefs.gallery`/`tagSearch` в
  остальных местах.

### FIX-100 — PuzzleOnline, onlineUI и backupSettings без appRefs
- Date: 2026-12-19
- Area: frontend / online puzzle / settings / architecture
- Problem: `puzzleOnline.js` (10), `onlineUI.js` (7) и
  `backupSettings.js` (3) читали галерею, поиск тегов и контроллер из
  `appRefs`.
- Fix: `PuzzleOnlineManager` получил геттер `gallery`, который возвращает
  `this.game.gallery`; `onlineUI.renderLobbyUI` берёт галерею из
  `onlineMgr.game.gallery`; импорты `appRefs` удалены. `backupSettings`
  получает `getTagSearch`/`getGalleryController` от `initSystemSettings`, а
  `settingsModal` передаёт их из `galleryServices`. Версии:
  `puzzleOnline.js?v=2.6.2`, `onlineUI.js?v=2.6.2`, `puzzleLauncher.js?v=2.6.2`,
  `backupSettings.js?v=1.0.2`, `systemSettings.js?v=1.0.3`,
  `settingsModal.js?v=2.7.17`, `settingsRuntime.js?v=1.0.11`,
  `main.js?v=2.9.33`, `ASSET_VERSION = "22"`.
- Files: `R34/static/js/components/puzzleOnline.js`,
  `R34/static/js/puzzle/onlineUI.js`, `R34/static/js/settings/backupSettings.js`,
  `R34/static/js/settings/systemSettings.js`, `R34/static/js/modals/settingsModal.js`,
  `R34/static/js/features/settingsRuntime.js`,
  `R34/static/js/components/puzzleLauncher.js`,
  `R34/static/js/features/gameLaunchers.js`, `R34/static/js/main.js`,
  `R34/index.html`, `MainActivity.java`, `README.md`, `README.en.md`,
  `PROJECT_MAP.md`, `REFACTOR_PLAN.md`.
- Validation: `node --check` изменённых файлов,
  `python tests/run_tests.py --strict --no-pause` — 109/109. Браузер на живом
  сервере `127.0.0.1:3011`: загружены новые версии `puzzleOnline`/`onlineUI`/
  `backupSettings`/`systemSettings`; `new PuzzleOnlineManager(game).gallery ===
  gallery`; кнопки импорта/экспорта в настройках найдены в DOM; ошибок в
  консоли нет.
- Known limitations: проверка на реальном Android-устройстве не выполнялась;
  реальная онлайн-комната и импорт файла не запускались, чтобы не менять
  данные пользователя.

### FIX-101 — puzzleLauncher без appRefs
- Date: 2026-12-19
- Area: frontend / games / architecture
- Problem: `puzzleLauncher.js` (20 упоминаний) читал `tagSearch`,
  `gallery` и `galleryController` из `appRefs`.
- Fix: `gameLaunchers.js` получил `setGameServices`; `galleryRuntime`
  регистрирует в нём галерею, поиск тегов и контроллер. `startPuzzleGame`
  передаёт эти сервисы в `puzzleLauncher`, который хранит их в
  `puzzleServices` и больше не импортирует `appRefs`. Версии:
  `puzzleLauncher.js?v=2.6.3`, `galleryRuntime.js?v=1.0.15`,
  `main.js?v=2.9.34`, `ASSET_VERSION = "23"`.
- Files: `R34/static/js/components/puzzleLauncher.js`,
  `R34/static/js/features/gameLaunchers.js`,
  `R34/static/js/features/galleryRuntime.js`, `R34/static/js/main.js`,
  `R34/index.html`, `MainActivity.java`, `README.md`, `README.en.md`,
  `PROJECT_MAP.md`, `REFACTOR_PLAN.md`.
- Validation: `node --check` изменённых файлов,
  `python tests/run_tests.py --strict --no-pause` — 109/109. Браузер на живом
  сервере `127.0.0.1:3011`: загружены `main.js?v=2.9.34` и
  `galleryRuntime.js?v=1.0.15`; `startPuzzleGame()` из `gameLaunchers` открыл
  меню, кнопка Solo запустила пазл (оверлей есть), `destroy()` убрал оверлей
  и вернул ленту. Ошибок в консоли нет (был только штатный лог
  «Fetch aborted by new load request»).
- Known limitations: проверка на реальном Android-устройстве не выполнялась;
  онлайн-режим и сохранение результата не запускались.

### FIX-102 — devPanel, Gallery и Safe Screen без appRefs
- Date: 2026-12-19
- Area: frontend / dev panel / gallery / safe screen / architecture
- Problem: `components/devPanel.js` (15), `features/devPanel.js` (7),
  `gallery.js` (3), `settingsModal.js`, `toast.js`, `modalManager.js` и
  `puzzleAudio.js` читали глобальные `appRefs`.
- Fix: `DevPanel` получает галерею через `getGallery`, а i18n берёт из
  именованных экспортов. `features/devPanel.js` хранит синглтон в переменной
  модуля. `Gallery` получает `getCountExpanded` и `getDevPanel` через
  конструктор. Новый `state/safeScreenState.js` хранит экземпляр Safe Screen;
  его используют `settingsModal`, `toast`, `modalManager` и `puzzleAudio`.
  Версии: `components/devPanel.js?v=1.8.5`, `gallery.js?v=2.8.11`,
  `galleryRuntime.js?v=1.0.16`, `settingsModal.js?v=2.7.18`,
  `settingsRuntime.js?v=1.0.12`, `puzzleAudio.js?v=2.5.4`,
  `main.js?v=2.9.35`, `ASSET_VERSION = "24"`.
- Files: `R34/static/js/components/devPanel.js`,
  `R34/static/js/features/devPanel.js`, `R34/static/js/components/gallery.js`,
  `R34/static/js/gallery/galleryVirtualization.js`,
  `R34/static/js/state/safeScreenState.js`, `R34/static/js/init/initSafeScreen.js`,
  `R34/static/js/utils/toast.js`, `R34/static/js/puzzle/puzzleAudio.js`,
  `R34/static/js/modals/modalManager.js`, `R34/static/js/modals/settingsModal.js`,
  `R34/static/js/features/galleryRuntime.js`,
  `R34/static/js/features/settingsRuntime.js`, `R34/static/js/main.js`,
  `R34/static/js/components/puzzleGame.js`, `R34/static/js/puzzle/*`,
  `R34/index.html`, `MainActivity.java`, `README.md`, `README.en.md`,
  `PROJECT_MAP.md`, `REFACTOR_PLAN.md`.
- Validation: `node --check` изменённых файлов,
  `python tests/run_tests.py --strict --no-pause` — 109/109. Браузер на живом
  сервере `127.0.0.1:3011`: новые версии `main`/`galleryRuntime`/
  `settingsRuntime`/`settingsModal`/`gallery`/`devPanel` загружены. Клик по
  счётчику меняет `768.5K` на `768 467` и возвращает обратно. При активном
  Safe Screen `showToast` не создаёт тост. `DevPanel` с тестовой галереей
  строит отчёт (`language: ru`, `posts: 2`). Ошибок в консоли нет.
- Known limitations: проверка на реальном Android-устройстве не выполнялась;
  панель DevPanel с реальной галереей не открывалась, чтобы не менять
  localStorage пользователя.

### FIX-103 — guessGame, i18n и settingsTabs без appRefs
- Date: 2026-12-19
- Area: frontend / guess game / i18n / settings / architecture
- Problem: `guessGame.js` (4), `i18n.js` (2) и `settingsTabs.js` (2) ещё
  использовали глобальный `appRefs`.
- Fix: `GuessGame` получает `getGallery`; `GuessUI.open` передаёт его в
  `GuessGame` и `GuessOnlineManager`, а `gameLaunchers.startGuessGame` берёт
  галерею из `gameServices`. `i18n.js` больше не пишет `appRefs.r34i18n`;
  `settingsTabs` импортирует `t` из `i18n.js`. Версии:
  `i18n.js?v=1.0.10`, `settingsTabs.js?v=2.0.2`, `settingsModal.js?v=2.7.19`,
  `languageSettings.js?v=2.0.9`, `settingsRuntime.js?v=1.0.13`,
  `gallery.js?v=2.8.12`, `cardComponent.js?v=2.7.7`,
  `galleryRuntime.js?v=1.0.17`, `devPanel.js?v=1.8.6`,
  `main.js?v=2.9.36`, `ASSET_VERSION = "25"`.
- Files: `R34/static/js/components/guessGame.js`,
  `R34/static/js/components/guessUI.js`, `R34/static/js/components/guessOnline.js`,
  `R34/static/js/features/gameLaunchers.js`, `R34/static/js/i18n/i18n.js`,
  `R34/static/js/settings/settingsTabs.js`, `R34/static/js/features/galleryRuntime.js`,
  `R34/static/js/main.js`, `R34/static/js/modals/settingsModal.js`,
  `R34/static/js/settings/languageSettings.js`,
  `R34/static/js/features/settingsRuntime.js`, `R34/static/js/components/gallery.js`,
  `R34/static/js/components/cardComponent.js`,
  `R34/static/js/components/devPanel.js`, `R34/static/js/features/devPanel.js`,
  `R34/static/js/puzzle/puzzleLibraryModal.js`,
  `R34/static/js/puzzle/puzzleStatsModal.js`, `R34/index.html`,
  `MainActivity.java`, `README.md`, `README.en.md`, `PROJECT_MAP.md`,
  `REFACTOR_PLAN.md`.
- Validation: `node --check` изменённых файлов,
  `python tests/run_tests.py --strict --no-pause` — 109/109. Браузер на живом
  сервере `127.0.0.1:3011`: загружены новые версии `main`/`i18n`/
  `settingsRuntime`/`settingsModal`/`gallery`/`cardComponent`/`settingsTabs`.
  `appRefs.r34i18n` теперь `undefined`, `t('Настройки')` возвращает
  «Настройки». `startGuessGame()` открыл окно Guess; `GuessGame` с тестовой
  галереей получает её через `getGallery`. Ошибок в консоли нет.
- Known limitations: проверка на реальном Android-устройстве не выполнялась;
  полный раунд Guess и онлайн-режим не запускались.

### FIX-104 — Удалён appRefs, этап 5 завершён
- Date: 2026-12-19
- Area: frontend / architecture
- Problem: `main.js` записывал общий фасад `appRefs`, а `galleryRuntime.js` —
  legacy-поля (`tagSearch`, `gallery`, `galleryController`, `modeController` и
  другие). Читателей в исходниках уже не было.
- Fix: записи `appRefs` удалены из `main.js` и `galleryRuntime.js`, файл
  `state/refs.js` удалён. Импорты `backgroundPause.js` получили версию
  `?v=2.5.7`; `puzzleLauncher`/`puzzleOnline`/`onlineUI`/`galleryRuntime` — свои
  версии. Версии: `main.js?v=2.9.38`, `galleryRuntime.js?v=1.0.19`,
  `puzzleLauncher.js?v=2.6.4`, `puzzleOnline.js?v=2.6.3`,
  `onlineUI.js?v=2.6.3`, `ASSET_VERSION = "27"`.
- Files: `R34/static/js/main.js`,
  `R34/static/js/features/galleryRuntime.js`,
  `R34/static/js/state/puzzleState.js`, `R34/static/js/state/refs.js` (удалён),
  `R34/static/js/backgroundPause.js` (импорты), `R34/static/js/components/puzzleLauncher.js`,
  `R34/static/js/components/puzzleOnline.js`, `R34/static/js/puzzle/onlineUI.js`,
  `R34/static/js/features/gameLaunchers.js`, `R34/index.html`,
  `MainActivity.java`, `README.md`, `README.en.md`, `PROJECT_MAP.md`,
  `REFACTOR_PLAN.md`.
- Validation: `node --check` изменённых файлов,
  `python tests/run_tests.py --strict --no-pause` — 109/109. Исходников с
  `appRefs` нет. Браузер на свежем origin `127.0.0.1:3012`: страница
  загрузилась без запроса `refs.js`, 4 карточки, счётчик `768.5K`,
  `startPuzzleGame()` открыл меню, Solo запустил пазл, `destroy()` вернул
  ленту. Ошибок JS нет; был только 429 от API из-за частых перезагрузок.
- Known limitations: на старом origin `3011` браузер держал старый модуль с
  импортом `refs.js` и получал 404. Для проверки использовал свежий origin.
  Android-устройство не проверялось.
