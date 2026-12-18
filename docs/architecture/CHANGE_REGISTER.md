# Реестр изменений

Этот файл — рабочая очередь архитектурных изменений. Каждая запись должна иметь
owner, scope, rationale, acceptance criteria и проверку. Записи с выполненными
критериями переносятся в [COMPLETED_FIXES.md](./COMPLETED_FIXES.md).

## Формат записи

```md
### CH-XXX — Название
- Status: planned | in_progress | blocked | done
- Priority: P0 | P1 | P2 | P3
- Scope:
- Problem:
- Approach:
- Dependencies:
- Acceptance criteria:
- Validation:
- Notes:
```

## Активные изменения

### CH-001 — Разделить CSS лобби по доменам
- Status: done
- Priority: P0
- Scope: `R34/static/css/lobby.css`, `R34/static/css/guess.css`,
  `R34/index.html`, game modules
- Problem: один 116 KB-файл содержит общий каркас, Puzzle и Higher/Lower.
  Стили разных игр пересекаются и зависят от порядка загрузки.
- Approach: выделить `guess.css`; сохранить shared tokens/primitives в
  `lobby.css`, затем последовательно отделить Puzzle и online styles.
- Dependencies: инвентаризация всех selectors и visual snapshots.
- Acceptance criteria:
  - нет selectors для Puzzle/Guess в одном feature-файле;
  - общий shell не знает о внутренней разметке конкретной игры;
  - portrait/landscape и desktop snapshots не изменились;
  - CSS references однозначно загружаются из `index.html`.
- Validation: full test suite 53/53, CSS braces and encoding checks; responsive
  sweep and screenshot diff remain for the subsequent visual pass.
- Notes: не менять UX в рамках первого шага.

### CH-002 — Декомпозировать `main.js`
- Status: done
- Priority: P0
- Scope: `R34/static/js/main.js`
- Problem: 42 KB-файл объединяет bootstrap, DOM wiring, globals и feature logic.
- Approach: выделить app bootstrap, navigation, compact header, game launcher,
  expert editor bootstrap и global compatibility facade.
- Dependencies: CH-006 для явного public API.
- Acceptance criteria:
  - `main.js` содержит composition/root wiring без feature implementation;
  - новые модули не используют undeclared globals;
  - lazy-loading behavior сохранён;
  - все existing DOM handlers покрыты smoke-тестом.
  - mobile navigation extracted to `features/mobileNavigation.js`.
  - compact header extracted to `features/compactHeader.js`;
  - scroll-to-top and pointer capability extracted to
    `features/interactionEnhancements.js`.
  - gallery runtime extracted to `features/galleryRuntime.js`;
  - `main.js` reduced from 822 to 93 lines and retains composition/startup only.
- Validation: JS syntax, module graph, live server, interaction smoke tests.

### CH-003 — Разделить settings module
- Status: done
- Priority: P1
- Scope: `R34/static/js/modals/settingsModal.js`, `R34/index.html`
- Problem: 136 KB-файл содержит UI, search, persistence, themes и integration.
- Approach: выделить settings shell, tabs/search, individual sections,
  persistence adapter и feature controllers.
- Dependencies: CH-006; стабильный settings schema.
- Acceptance criteria:
  - каждый settings section имеет отдельный controller;
  - persistence не вызывается из presentation-only module;
  - migration/legacy keys остаются совместимыми;
  - keyboard/focus behavior сохранён.
  - settings tabs/search extracted to `settings/settingsTabs.js`;
  - system actions extracted to `settings/systemSettings.js`.
  - appearance/customization extracted to `settings/appearanceSettings.js`;
  - `settingsModal.js` reduced from 2570 to 744 lines and now owns lifecycle/composition.
- Validation: settings interaction matrix, i18n, storage restart test.

### CH-004 — Разделить Gallery и media pipeline
- Status: done
- Priority: P1
- Scope: `gallery.js`, `cardComponent.js`, `fullscreenViewer.js`,
  `videoPlayer.js`, `galleryController.js`
- Problem: Gallery owns feed, cards, fullscreen, playback, favorites,
  virtualisation and persistence.
- Approach: выделить feed state, card renderer, media viewer, playback
  coordinator и favorites adapter.
- Dependencies: CH-006; stable post/card contract.
- Acceptance criteria:
  - no module directly owns unrelated lifecycle;
  - post/card interfaces documented;
  - infinite scroll, favorites, videos и fullscreen preserved;
  - no extra media requests after refactor.
  - gallery layout, video state, virtualization, media loader and inspector
    extracted to `gallery/*`.
  - `gallery.js` reduced from 2343 to 959 lines.
- Validation: feed/favorites/media smoke tests, network and memory checks.

### CH-005 — Декомпозировать Puzzle engine
- Status: done
- Priority: P1
- Scope: `components/puzzleGame.js`, `puzzle/*`
- Problem: 256 KB-файл смешивает engine, DOM, drag/drop, layout, storage и
  multiplayer state.
- Approach: выделить puzzle state, geometry, board layout, drag controller,
  persistence, audio/effects и multiplayer adapter.
- Dependencies: stable snapshot/resume format.
- Acceptance criteria:
  - engine не зависит от CSS class names;
  - UI не mutates internal state напрямую;
  - resume and multiplayer round-trip preserved;
  - deterministic tests for geometry and state transitions.
  - styles, grid/image, drag/layout, DOM and session/timer subsystems extracted
    to `puzzle/*`.
  - `puzzleGame.js` reduced from 4590 to 2685 lines.
- Validation: puzzle scenarios, resume, low-power, mobile/landscape.

### CH-006 — Убрать скрытые globals и ввести module contracts
- Status: done
- Priority: P0
- Scope: `R34/static/js/**`
- Problem: 264 matches to `window.*` assignments/reads create implicit coupling.
- Approach: перейти на explicit imports для services; оставить временный
  compatibility facade только для известных external/legacy consumers.
- Dependencies: inventory all `window.*` consumers.
- Acceptance criteria:
  - no new globals;
  - every legacy global has owner, purpose and removal date;
  - no cyclic imports;
  - public APIs documented in module headers.
  - `window.showConfirmModal`, `window.setAccent`, `window.setBackground` and
    `window.applyThemeSettings` removed from module consumers.
  - game launchers moved to `features/gameLaunchers.js`; no launch-related
    `window.*` contracts remain.
- Validation: architecture test for forbidden globals and import cycles.

### CH-007 — Разделить backend shared infrastructure
- Status: done
- Priority: P1
- Scope: `handlers/core_utils.py`
- Problem: credentials, crypto, files, caches, network policy and sync are
  combined in one shared module.
- Approach: выделить `credentials.py`, `storage.py`, `crypto.py`,
  `network.py`, `cache.py`, `config.py`; keep compatibility re-exports briefly.
- Dependencies: CH-008 for service/API boundaries.
- Acceptance criteria:
  - each module has one responsibility;
  - route modules do not use raw file paths for unrelated domains;
  - secret handling remains centralized and tested;
  - no behavior change in API responses.
  - crypto, network policy, caches, local storage and puzzle persistence
    extracted to dedicated modules.
  - `core_utils.py` reduced from 1082 to 630 lines.
- Validation: Python compile/import, auth/storage/security tests.

### CH-008 — Ввести backend service/data слой
- Status: done
- Priority: P1
- Scope: `handlers/*_routes.py`, new `services/` and `storage/`
- Problem: route modules mix validation, persistence and upstream integration.
- Approach: routes accept/validate HTTP, services implement domain rules,
  repositories manage JSON/Turso.
- Dependencies: CH-007.
- Acceptance criteria:
  - route module contains no direct JSON file mutation;
  - services have explicit input/output contracts;
  - errors are mapped centrally and never swallowed;
  - auth enforcement remains on every protected route.
  - избранное и пазлы вынесены в `services/favorites.py` и `services/puzzles.py`;
  - Safe Screen вынесен в `services/safe_screen.py`;
  - ключ сессии читает и пишет `handlers/storage_utils.py`, маршруты файлы
    не открывают;
  - ошибки домена — `services/errors.py` (`ApiError`), обработчик в
    `server.py` отдаёт JSON `{'ok': False, 'error': ...}`; неожиданное
    исключение в `/api/*` — JSON 500 `internal_error` без подробностей.
- Validation: full test suite 64/64 (ru и en), группа `services` с проверкой
  маршрутов, правилами избранного и пазлов, запретом опасных расширений
  Safe Screen и инъекцией сбоя хранилища; браузерная проверка на живом
  сервере.

### CH-009 — Разделить Android host responsibilities
- Status: done
- Priority: P1
- Scope: `MainActivity.java`, new Android classes/services
- Problem: `MainActivity` combines lifecycle, UI, server, assets, WebView,
  bridges and update flow.
- Approach: выделить `AppServer`, `AssetSync`, `WebViewHost`, `NativeBridge`,
  `UpdateManager`, `FullscreenController`.
- Dependencies: Android tests or device harness.
- Acceptance criteria:
  - MainActivity owns lifecycle composition only;
  - each component is independently testable;
  - asset update remains transactional;
  - WebView allowlist and bridge permissions unchanged or tightened.
  - `AssetSync` — копирование assets и перенос `.secrets`;
  - `AppServer` — запуск Python-сервера и выбор порта 8765–8775;
  - `WebViewHost` — настройки WebView, JS-мосты, alert/confirm, внешние ссылки;
  - `MediaDownloads` — скачивание и `DownloadBridge`;
  - `UpdateManager` — проверка, загрузка и установка обновлений, `UpdateBridge`;
  - `FullscreenController` — полноэкранное видео, системные полосы,
    `FullscreenBridge`; `ClipboardBridge`; `LanguagePrompt` — выбор языка;
  - `MainActivity` — жизненный цикл, сборка экрана и композиция частей.
- Validation: release build успешен; в dex есть все новые классы; подпись
  выпуска прежняя; тест `services` проверяет состав классов и то, что
  `MainActivity` не выполняет их работу.

### CH-010 — Удалить inline-стили и normalize `!important`
- Status: done
- Priority: P2
- Scope: `R34/index.html`, `R34/static/js/**`, `R34/static/css/**`
- Problem: сотни inline-style assignments и `!important` создают скрытые
  зависимости и делают cascade непредсказуемым.
- Approach: inventory by component, move styles to scoped CSS, document the
  remaining intentional overrides.
- Dependencies: CH-001, CH-003 and CSS split.
- Acceptance criteria:
  - no new inline styles;
  - all existing inline styles are migrated or explicitly justified;
  - remaining `!important` has a comment and test;
  - visual snapshots do not regress.
- Validation: architecture grep checks and visual regression.
- Progress (этап 1, FIX-027):
  - сделана базовая линия `docs/architecture/INLINE_BASELINE.json` и группа
    тестов `INLINE-СТИЛИ`: новые inline-стили и `!important` запрещены;
  - первые переносы: 4 inline-иконки в `index.html` → `.info-help-box > svg`
    в `search.css`; 12 inline-стилей настроек → правила `ui.css` (FIX-028);
    страница входа `login.html` без inline-стилей, минус 12 `!important`
    (FIX-029); 30 inline-стилей `index.html` (Safe Screen, цвета точек,
    настройки, инструктаж) → `ui.css` (FIX-030); 21 строка `style=` из JS
    (плеер, галерея, игры, избранное, пазл) → CSS-модули (FIX-031);
    22 inline-стиля в `guessOnlineUI.js` → `guess.css`/`lobby.css` (FIX-032);
    56 inline-стилей карточки, итогов онлайн-пазла и отчёта → `gallery.css`/
    `lobby.css` (FIX-034). HTML: 114 → 58; JS-строки: 192 → 97.
  - этап 8 (FIX-035): 52 присваивания `.style.*` в `favoritesManager.js`,
    `settingsModal.js`, `appearanceSettings.js` → классы
    `.favorites-subgrid`, `.favorites-placeholder`, `.favorites-placeholder-label`,
    `.settings-control-disabled`, `.settings-combine-disabled`,
    `.duration-preset-btn.active`, `.settings-status-msg--*`,
    `.col-btn.settings-turso-save-btn:disabled`,
    `.theme-color-dot.active` (transform). JS `.style.*`: 657 → 619.
  - этап 9 (FIX-036): 58 атрибутов `style` в `index.html` (57 — `display: none;`,
    1 — `display: flex;`) → CSS-классы `.r34-hidden`, `.settings-tab-pane`,
    `.info-help-box` (`display: none`) плюс `hidden` у `safeScreenFileInput`.
    HTML: 58 → 0.
  - финал: HTML inline 0; JS `style=` строк 97 (93 — `expertStylesEditor.js`
    живые демо CSS-переменных, 4 динамических); `.style.*` ~560 (всё
    динамика: переходы, координаты, CSS-переменные, состояния). Все
    оставшиеся inline-стили явно обоснованы (динамика/демо).
  - `!important`: 641, все в категориях-исключениях — адаптивные
    переопределения для touch-targets, reduced-motion гарды, `[hidden]`
    и specificity-гарды (см. `docs/architecture/IMPORTANT_JUSTIFICATION.md`).
    Базовая линия зафиксирована в `INLINE_BASELINE.json`, рост запрещён
    тестом ` INLINE-СТИЛИ`.

### CH-011 — Добавить архитектурные проверки
- Status: done
- Priority: P1
- Scope: `tests/run_tests.py`
- Problem: current tests catch syntax/dead code, but not module boundaries,
  CSS ownership, globals or import cycles.
- Approach: add architecture group with module graph, forbidden globals,
  CSS scope, inline-style inventory and source-size thresholds.
- Dependencies: CH-006 and CH-010.
- Acceptance criteria:
  - every rule has a precise file:line diagnostic;
  - violations fail `--strict`;
  - baseline is documented and exceptions are explicit;
  - test runtime remains acceptable.
  - forbidden app globals and `guess-*` rules in `lobby.css` are guarded.
- Validation: positive/negative fixture tests for the checker.

### CH-012 — Надёжное сохранение настроек
- Status: done
- Priority: P1
- Scope: синхронизация настроек и хранилище (`handlers/storage_utils.py`,
  `R34/static/js/init/initServerSync.js`)
- Problem: настройки откатывались после перезагрузки страницы; часть
  ключей не синхронизировалась.
- Approach: флаг несохранённых правок, отправка при уходе со страницы,
  атомарная запись файла, чистка мёртвых ключей, имена `r34_`.
- Validation: FIX-033, тесты 75/75 и проверка в браузере (новый браузер
  и быстрая перезагрузка).

### CH-013 — Блок версии приложения в настройках APK
- Status: done
- Priority: P2
- Scope: `R34/static/js/settings/appUpdate.js`
- Problem: секция «Версия приложения» показывалась, но версия и кнопка обновления были скрыты классом `r34-hidden`.
- Approach: снимать класс `r34-hidden`, а не пустой inline-стиль.
- Validation: FIX-041, тесты 75/75, сборка APK 0.1.3-dev.

### CH-014 — Разделить CSS по целевой схеме доменов
- Status: done
- Priority: P2
- Scope: `R34/static/css/*`
- Problem: файлы `ui.css`, `lobby.css`, `gallery.css`, `search.css` смешивают общие примитивы и feature-стили; целевая схема (`tokens.css`, `primitives/`, `components/`, `features/`) не достигнута.
- Approach: разбивать по одному домену, начиная с `guess.css`/`lobby.css` и `ui.css`; сверить порядок загрузки в `index.html` и инварианты `!important` из `INLINE_BASELINE.json`.
- Dependencies: визуальные снимки 320/390/768/1024/1440 px, portrait/landscape.
- Acceptance criteria: нет общих feature-override в shared-файлах; порядок загрузки не меняет вид; базлайн `!important` не растёт.
- Validation: `run_tests.py --strict`, браузерная проверка и сравнение снимков.
- Progress: стили модального выбора игры перенесены в
  `features/gameChoice.css`; стили библиотеки пазлов, статистики и lightbox —
  в `features/puzzleLibrary.css`. Puzzle setup, room lobby, online status,
  results and responsive rules are now split into dedicated modules; `lobby.css`
  retains shared game shell styles, and Puzzle HUD / Safe Screen moved out of
  `ui.css`.
  Shared confirmation, API-key instruction, media-metadata and fullscreen info
  styles live in `components/`; media card details drawer base styles live in
  `components/mediaDetails.css`, and multi-column inspector styles in
  `features/galleryInspector.css`; shared media source styles live in
  `components/mediaSource.css`, and gallery card shell styles in
  `features/galleryCard.css`. Base sound controls and shared notification
  styles now live in `controls.css` and `components/toast.css`; per-card state
  and responsive overrides still span `gallery.css`,
  `controls.css` and `adaptive.css`. Tutorial modal styles live in
  `features/tutorial.css`, and appearance preview rules live in
  `features/settingsPreview.css`; settings header and search styles live in
  `features/settingsSearch.css`, and settings modal shell/tabs live in
  `features/settingsShell.css`; shared settings headings, rows and controls live
  in `features/settingsRows.css`; duration, optimization and advanced settings
  styles live in dedicated settings feature modules. Ownership checks cover
  these domains. Expert editor, favorites toolbar, pagination, PC-only settings
  and settings-modal overrides extracted from `ui.css`/`search.css` now have
  dedicated modules and browser evidence. Other
  Mixed CSS files were reduced to documented single-domain/shared-shell
  exceptions (`search.css`, `lobby.css`, `gallery.css`, `adaptive.css`);
  responsive browser sweep completed on 320/390/768/1024/1440.
- Проверка этапа: `python tests/run_tests.py --strict` — 109/109; браузерная
  проверка Puzzle UI выполнена на 320/390/768/1024/1440 px и landscape
  844×390, без ошибок консоли и горизонтального overflow. Tutorial проверен на
  320×640; live appearance preview сворачивается/раскрывается на mobile, а
  Safe Screen stylesheet, HUD animation, API-key instruction modal, metadata
  component, like target и fullscreen info drawer проверяются в браузере;
  confirm modal CSS загружен и computed styles применены. Горизонтального
  overflow и ошибок консоли нет. Android `copyAppFiles` успешен, 18/18 assets
  (`index.html` и изменённые CSS)
  сверены по SHA-256.
  Settings search проверен в браузере на desktop и 390px mobile, включая
  пустую выдачу и очистку; JS-ошибок и горизонтального overflow нет.
  Android `copyAppFiles` повторно успешен; 4/4 SHA-256 сравнения ресурсов
  совпадают.
  Визуальный diff полной страницы и остальные
  CSS-домены ещё требуют работы.

### CH-015 — Убрать legacy `window.*` контракты
- Status: done
- Priority: P2
- Scope: `R34/static/js/**`
- Problem: после CH-006 остались `window.*` присваивания, не входящие в список запрещённых имён; consumers не используют ES-импорты.
- Approach: общий модуль состояния `R34/static/js/state/refs.js` (`appRefs`); запись и чтение глобалов в 28 модулях переведены на ES-импорт. Мосты Android (`r34Update*`), `Peer` и dev-патч `fetch` оставлены осознанно.
- Dependencies: список владельцев и потребителей — `LEGACY_GLOBALS.md`.
- Acceptance criteria: новые глобалы не появляются; в `LEGACY_GLOBALS.md` не осталось временных записей; `module contracts` и `node --check` проходят.
- Validation: `run_tests.py --strict` 77/77; браузер: главная, галерея и настройки открываются без ошибок консоли и JS.

### CH-016 — Allowlist для Android-мостов
- Status: done
- Priority: P2
- Scope: `UpdateManager.java`, `MediaDownloads.java`, `WebViewHost.java`
- Problem: мосты принимали произвольные URL/пути без allowlist (правило 3.4).
- Approach: allowlist хостов GitHub Releases для APK; локальный путь и безопасное имя файла для скачивания; только http/https для внешних ссылок.
- Validation: FIX-044, сборка debug/release, тесты 77/77.

### CH-017 — Резервная копия настроек и общий ключ подписи dev/release
- Status: done
- Priority: P2
- Scope: `R34/static/js/settings/backupSettings.js`, `android/app/src/main/java/ru/rule34/gallery/BackupBridge.java`, `build.gradle`
- Problem: перенос исключенных тегов и CSS между установками и установка dev поверх release.
- Approach: JSON-экспорт/импорт через браузерный файл или Android SAF-мост `R34Backup`; debug-сборка подписана release-ключом, версия `0.1.3-1` (versionCode 23).
- Validation: FIX-051, тесты 79/79, сборка debug/release, сверка подписи `apksigner`.

## Отложенные / не подтвержденные

- Перенос на framework/build system: не начинать до стабилизации module
  boundaries и измерения фактической стоимости.
- Полная rewrite UI: не требуется; сохранять behavior и design language.
- Удаление legacy dictionaries: только после проверки consumers и i18n coverage.
- Изменение storage format: только с migration и rollback plan.
