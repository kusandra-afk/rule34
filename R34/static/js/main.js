import { TagSearch } from './components/tagSearch.js?v=2.4.10';
import { Gallery } from './components/gallery.js?v=2.8.0';
import { SafeScreen } from './components/safeScreen.js';
import { ExcludedTagsSync } from './modals/excludedTagsSync.js';
import { initTutorialModal, checkAndRemoveModalOpenClass } from './modals/tutorialModal.js';
import { showConfirmModal } from './modals/confirmModal.js';
import { initSettingsModal } from './modals/settingsModal.js?v=2.7.3';
import { initR34SelectDropdowns } from './components/customDropdown.js';
import { ApiSettingsManager } from './settings/apiSettings.js';
import { applyThemeSettings, debouncedApplyThemeSettings, applyAdaptiveText, setAccent, setBackground } from './theme/themeManager.js?v=2.0.1';
import { colorPresets, bgPresets, hoverPresets, fontPresets, getContrastYIQ, getBgLuminance, getAccentGlow, getAccentAlt } from './theme/themePresets.js';
import { GalleryController } from './controllers/galleryController.js?v=2.5.18';
import { ModeController } from './controllers/modeController.js?v=2.5.6';
import { initServerSync, getSavedExcludedTags, saveSavedExcludedTags, loadSettingsFromServer, saveSettingsToServer, loadTursoConfigFromServer, loadExcludedTagsFromServer } from './init/initServerSync.js?v=2.5.1';
import { initSafeScreen } from './init/initSafeScreen.js';
import { setRangeGradient } from './utils.js';
import { tursoSync } from './tursoSync.js';
import { initEffects } from './effects/ripple.js';
import { initI18n } from './i18n/i18n.js?v=1.0.4';
import { initLanguageSettings } from './settings/languageSettings.js?v=2.0.4';
import { initBackgroundPause } from './backgroundPause.js';
import { initAppUpdate } from './settings/appUpdate.js';
import { DevPanel } from './components/devPanel.js?v=1.8.0';

let _gameChoicePromise = null;
const loadGameChoiceModal = () => {
    if (!_gameChoicePromise) _gameChoicePromise = import('./modals/gameChoiceModal.js');
    return _gameChoicePromise;
};

let _puzzleLauncherPromise = null;
const loadPuzzleLauncher = () => {
    if (!_puzzleLauncherPromise) _puzzleLauncherPromise = import('./components/puzzleLauncher.js?v=2.5.19');
    return _puzzleLauncherPromise;
};

let _guessUIPromise = null;
const loadGuessUI = () => {
    if (!_guessUIPromise) _guessUIPromise = import('./components/guessUI.js');
    return _guessUIPromise;
};

let _expertEditorPromise = null;
const ensureExpertStylesEditor = async (openIfNotOpen = false) => {
    if (!window.expertStylesEditor && !_expertEditorPromise) {
        _expertEditorPromise = import('./components/expertStylesEditor.js?v=2.0.2')
            .then(({ ExpertStylesEditor }) => {
                if (!window.expertStylesEditor) {
                    const editor = new ExpertStylesEditor({
                        applyAdaptiveText: (varName, val) => applyAdaptiveText(varName, val)
                    });
                    editor.init();
                    window.expertStylesEditor = editor;
                }
                return window.expertStylesEditor;
            })
            .catch((err) => {
                _expertEditorPromise = null;
                throw err;
            });
    }
    const editor = window.expertStylesEditor || await _expertEditorPromise;
    if (openIfNotOpen && editor) {
        if (typeof editor.open === 'function') {
            editor.open();
        } else if (editor.container) {
            editor.container.style.display = 'block';
            if (editor.toggleBtn) editor.toggleBtn.textContent = 'Свернуть';
            if (editor.variablesList && editor.variablesList.children.length === 0) {
                editor.renderEditor();
            }
        }
    }
    return editor;
};

const openGameChoiceModal = async (...args) => {
    const { openGameChoiceModal: fn } = await loadGameChoiceModal();
    return fn(...args);
};

const startPuzzleGame = async (...args) => {
    const { startPuzzleGame: fn } = await loadPuzzleLauncher();
    return fn(...args);
};

// Export globally for backwards compatibility and inline handlers
window.applyThemeSettings = applyThemeSettings;
// Единая точка смены акцента — её же используют пресеты в редакторе стилей.
window.setAccent = setAccent;
window.setBackground = setBackground;
window.debouncedApplyThemeSettings = debouncedApplyThemeSettings;
window.applyAdaptiveText = applyAdaptiveText;
window.getContrastYIQ = getContrastYIQ;
window.getBgLuminance = getBgLuminance;
window.getAccentGlow = getAccentGlow;
window.getAccentAlt = getAccentAlt;
window.colorPresets = colorPresets;
window.bgPresets = bgPresets;
window.hoverPresets = hoverPresets;
window.fontPresets = fontPresets;
window.showConfirmModal = showConfirmModal;
window.openGameChoiceModal = openGameChoiceModal;
window.startPuzzleGame = startPuzzleGame;
window.openPuzzleMenu = startPuzzleGame;
window.startGuessGame = async () => {
    const { GuessUI } = await loadGuessUI();
    return GuessUI.open();
};
window.ensureExpertStylesEditor = (openIfNotOpen = false) => ensureExpertStylesEditor(openIfNotOpen);
window.getSavedExcludedTags = getSavedExcludedTags;
window.saveSavedExcludedTags = saveSavedExcludedTags;

// Язык интерфейса: берём сохранённый выбор (в браузере или на сервере)
// и, если это английский, переводим страницу до отрисовки контента.
initI18n();
localStorage.removeItem('r34_viewed_posts');

// Галерея под полноэкранными окнами (игра, лобби, настройки, библиотека)
// перестаёт догружать страницы и крутить видео — см. backgroundPause.js.
initBackgroundPause();

// Initialize server sync before DOM ready
initServerSync();

// Apply theme settings on load
applyThemeSettings();

document.addEventListener('DOMContentLoaded', () => {
    // 1. Инициализация SafeScreen
    initSafeScreen();

    // 2. Инициализация UI элементов
    const tagInput = document.getElementById('tagInput');
    const arrowButton = document.getElementById('arrowButton');
    const tagModeToggle = document.getElementById('tagModeToggle');
    const r34ResultsCount = document.getElementById('r34ResultsCount');
    const activeTagsContainer = document.getElementById('activeTags');
    const suggestionsContainer = document.getElementById('suggestions');
    const resultsDiv = document.getElementById('results');
    const loader = document.getElementById('loader');
    const paginationLoader = document.getElementById('pagination-loader');
    const errorEl = document.getElementById('error');

    // Клик по счетчику результатов
    window.isCountExpanded = false;
    if (r34ResultsCount) {
        r34ResultsCount.style.cursor = 'pointer';
        r34ResultsCount.style.userSelect = 'none';
        r34ResultsCount.style.webkitUserSelect = 'none';
        r34ResultsCount.addEventListener('click', () => {
            window.isCountExpanded = !window.isCountExpanded;
            if (window.gallery) {
                window.gallery.updateCountDisplay();
            }
        });
    }

    // Панель поиска: ручного сворачивания стрелкой больше нет — панель
    // сама уезжает при прокрутке вниз и возвращается при прокрутке вверх
    // (см. «Умная шапка» ниже). Осталось только найти контейнер и панель.
    const searchContainer = document.getElementById('searchContainer');
    const searchBlock = document.getElementById('searchBlock');

    // ── Умная шапка по направлению скролла (ПК и телефоны) ──────────
    // Вниз по ленте — полная панель уезжает, вместо неё узкая полоска
    // с лупой и активными тегами. Вверх — панель возвращается.
    // Клик по полоске, фокус на поиске или Esc-очистка — раскрывают сразу.
    // Работает одинаково на ПК и на телефоне.
    if (searchContainer && searchBlock) {
        const miniBar = document.getElementById('searchMiniBar');
        const miniTags = document.getElementById('searchMiniTags');
        const miniWrap = document.getElementById('searchMiniBarWrap');
        const miniActions = document.getElementById('miniActions');
        const SCROLL_DELTA = 8;    // порог, чтобы не дёргать на микроскролле
        const HIDE_AFTER = 120;    // ниже этого от верха не прячем вовсе

        // ── Быстрый доступ к режимам в свёрнутой шапке (ПК) ─────────────
        // Табы «Галерея / Избранное / Настройки» уезжают вместе с шапкой,
        // поэтому при скролле их иконки показываются рядом с полоской поиска.
        // Кнопки не дублируют разметку: иконка берётся из существующего таба,
        // клик прокидывается в него же, а состояние .active подхватывается.
        const miniActionButtons = [];

        const syncMiniActions = () => {
            miniActionButtons.forEach(({ btn, source }) => {
                btn.classList.toggle('active', source.classList.contains('active'));
            });
        };

        if (miniActions) {
            [
                { id: 'modeGalleryBtn', label: 'Галерея' },
                { id: 'modeProfileBtn', label: 'Избранное' },
                { id: 'openGamesBtn', label: 'Игры' },
                { id: 'settingsBtn', label: 'Настройки' }
            ].forEach(({ id, label }) => {
                const source = document.getElementById(id);
                if (!source) return;

                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'r34-mini-action';
                btn.title = label;
                btn.setAttribute('aria-label', label);

                const svg = source.querySelector('svg');
                btn.innerHTML = svg ? svg.outerHTML : label;

                btn.addEventListener('click', (e) => {
                    // Клик не должен доходить до document: глобальный обработчик
                    // «клик вне окна» иначе сразу закроет только что открытые
                    // настройки (кнопка-дубль находится вне модалки).
                    e.stopPropagation();
                    source.dispatchEvent(new MouseEvent('click', { bubbles: false, cancelable: true }));
                    requestAnimationFrame(syncMiniActions);
                });

                miniActions.appendChild(btn);
                miniActionButtons.push({ btn, source });
            });

            // Если режим поменяли не отсюда (нижняя навигация, хоткеи, профиль),
            // подсветка в полоске должна остаться правдивой.
            if (typeof MutationObserver !== 'undefined') {
                const observer = new MutationObserver(syncMiniActions);
                ['modeGalleryBtn', 'modeProfileBtn'].forEach(id => {
                    const el = document.getElementById(id);
                    if (el) observer.observe(el, { attributes: true, attributeFilter: ['class'] });
                });
            }
            syncMiniActions();
        }

        let lastScrollY = window.scrollY;
        let ticking = false;
        let hidden = false;
        let accumulatedScrollDelta = 0;

        const readActiveTagsText = () => {
            if (!miniTags) return;
            const tags = document.querySelectorAll('#activeTags .tag');
            if (!tags.length) {
                miniTags.textContent = 'Все посты';
                return;
            }
            const parts = [];
            tags.forEach(t => {
                const label = (t.textContent || '').trim().replace(/\s+/g, ' ');
                if (!label) return;
                const excluded = t.classList.contains('inactive') || t.classList.contains('tag-exclude');
                parts.push((excluded ? '-' : '') + label);
            });
            miniTags.textContent = parts.join(' · ');
        };

        // «Плавающая» шапка: контейнер прилип к верху вьюпорта (position:
        // sticky сработал). Только в этом состоянии список тегов ограничен по
        // высоте и скроллится внутри себя — иначе панель уходила бы за экран.
        // Пока шапка на своём месте в потоке, теги могут занимать сколько
        // угодно места: они просто раздвигают ленту, ничего не перекрывая.
        //
        // Порог «прилип» считаем по положению контейнера в документе (offsetTop),
        // пока он ещё не прилип: после этого offsetTop следует за прокруткой.
        // Ограничение тегов уменьшает панель. При включении класса сохраняем
        // исходную высоту контейнера, чтобы контент галереи не подпрыгивал.
        let floatingThreshold = Infinity;

        const docTop = (el) => {
            let y = 0;
            let node = el;
            while (node) {
                y += node.offsetTop || 0;
                node = node.offsetParent;
            }
            return y;
        };

        let cachedStickyOffset = parseFloat(getComputedStyle(searchContainer).top) || 0;

        const updateFloatingState = () => {
            // offsetParent === null — контейнер скрыт (режим «Избранное»):
            // оставляем прежний порог, чтобы возврат в галерею не мигал.
            // После прилипания offsetTop уже меняется вместе с scrollY,
            // поэтому порог обновляется только до достижения sticky-позиции.
            if (searchContainer.offsetParent && window.scrollY <= floatingThreshold + 0.5) {
                floatingThreshold = Math.max(0, docTop(searchContainer) - cachedStickyOffset);
            }
            const stuck = window.scrollY > floatingThreshold + 0.5;
            const isFloating = searchContainer.classList.contains('is-floating');
            if (stuck && !isFloating) {
                searchContainer.style.minHeight = `${searchContainer.getBoundingClientRect().height}px`;
                searchContainer.classList.add('is-floating');
            } else if (!stuck && isFloating) {
                searchContainer.classList.remove('is-floating');
                searchContainer.style.removeProperty('min-height');
            }
        };

        const refreshStickyMetrics = () => {
            cachedStickyOffset = parseFloat(getComputedStyle(searchContainer).top) || 0;
            updateFloatingState();
        };

        const setHidden = (next) => {
            if (hidden === next) return;
            hidden = next;
            searchContainer.classList.toggle('is-scrolled-away', next);
            if (miniWrap) {
                miniWrap.classList.toggle('is-visible', next);
            }
            if (miniBar) {
                if (next) readActiveTagsText();
                miniBar.classList.toggle('is-visible', next);
                miniBar.setAttribute('aria-hidden', String(!next));
            }
            if (miniActions) {
                miniActions.setAttribute('aria-hidden', String(!next));
            }
        };

        const revealBlock = () => {
            setHidden(false);
            lastScrollY = window.scrollY;
            accumulatedScrollDelta = 0;
            updateFloatingState();
        };

        // Пока пользователь работает с самой панелью, «умная шапка» не должна
        // её прятать. Клик внутри панели и сворачивание группы тегов меняют
        // высоту документа (список тегов схлопывается анимацией ~0.4s), и
        // браузер подтягивает прокрутку — для обработчика ниже это выглядит
        // как рывок вниз на десятки пикселей, и панель уезжала прямо из-под
        // курсора. holdPanelOpen() гасит ровно это окно, а жест пользователя
        // (колесо, свайп) снова прячет панель, как только оно истечёт.
        let suppressHideUntil = 0;

        const holdPanelOpen = () => {
            suppressHideUntil = performance.now() + 800;
            lastScrollY = window.scrollY;
            accumulatedScrollDelta = 0;
        };

        const onScroll = () => {
            if (ticking) return;
            ticking = true;
            requestAnimationFrame(() => {
                ticking = false;

                const y = window.scrollY;
                const delta = y - lastScrollY;

                // Панель только что трогали: прокрутка ниже — не жест
                // пользователя, а подстройка после смены высоты панели.
                // Просто выравниваем отсчёт, чтобы следующий настоящий скролл
                // считался от нового положения.
                if (performance.now() < suppressHideUntil) {
                    accumulatedScrollDelta = 0;
                    lastScrollY = y;
                    updateFloatingState();
                    return;
                }

                // В самом верху страницы панель всегда видна
                if (y <= HIDE_AFTER) {
                    if (hidden) setHidden(false);
                    accumulatedScrollDelta = 0;
                    lastScrollY = y;
                    updateFloatingState();
                    return;
                }

                // Пока пользователь печатает (особенно на телефоне, когда
                // открыта клавиатура), панель не прячем — иначе поле ввода
                // уезжает из-под пальца. Обратное раскрытие работает всегда.
                const inputFocused = tagInput && document.activeElement === tagInput;

                if (inputFocused && delta > 0) {
                    accumulatedScrollDelta = 0;
                } else if (delta !== 0) {
                    // Суммируем мелкие шаги одного направления — при медленном скролле
                    // движение за кадр часто меньше порога переключения.
                    if (Math.sign(delta) !== Math.sign(accumulatedScrollDelta)) {
                        accumulatedScrollDelta = delta;
                    } else {
                        accumulatedScrollDelta += delta;
                    }
                }

                if (accumulatedScrollDelta > SCROLL_DELTA && !hidden && !inputFocused) {
                    // Скролл вниз — прячем
                    setHidden(true);
                    accumulatedScrollDelta = 0;
                } else if (accumulatedScrollDelta < -SCROLL_DELTA && hidden) {
                    // Скролл вверх — показываем
                    setHidden(false);
                    accumulatedScrollDelta = 0;
                }

                lastScrollY = y;
                updateFloatingState();
            });
        };

        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', refreshStickyMetrics, { passive: true });
        updateFloatingState();

        // Любое взаимодействие с панелью (клик по тегу, по полю, по шапке
        // группы, фокус в поле) держит её раскрытой — см. holdPanelOpen.
        if (searchContainer) {
            searchContainer.addEventListener('pointerdown', holdPanelOpen, { passive: true });
            searchContainer.addEventListener('click', holdPanelOpen, { passive: true });
            searchContainer.addEventListener('focusin', holdPanelOpen);
        }

        // Клик по полоске — просто раскрыть панель, фокус пользователь поставит сам
        if (miniBar) {
            miniBar.addEventListener('click', () => {
                revealBlock();
                // tagInput.focus() намеренно не вызываем: на телефоне это сразу
                // открывает клавиатуру и сдвигает экран, хотя пользователь мог
                // хотеть просто посмотреть, что в поиске. Тап по самому полю —
                // его дело.
            });
        }

        // Фокус в поле поиска всегда возвращает панель
        if (tagInput) {
            tagInput.addEventListener('focus', revealBlock);
        }

        // Esc в поле — снять фокус и вернуть панель
        if (tagInput) {
            tagInput.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    tagInput.blur();
                    revealBlock();
                }
            });
        }

        // Держим текст в полоске в актуальном состоянии: теги добавляются,
        // удаляются и переключаются включ/исключ — обновляем по факту.
        const activeTagsEl = document.getElementById('activeTags');
        if (activeTagsEl && miniTags) {
            const refreshMiniTags = () => { if (hidden) readActiveTagsText(); };
            if (typeof MutationObserver !== 'undefined') {
                new MutationObserver(refreshMiniTags).observe(activeTagsEl, {
                    childList: true,
                    subtree: true,
                    characterData: true,
                    attributes: true,
                    attributeFilter: ['class']
                });
            }
        }
    }

    // 3. Инициализация Turso Sync
    tursoSync.init();

    // 4. Инициализация поиска по тегам
    const tagSearch = new TagSearch({
        tagInput,
        arrowButton,
        tagModeToggle,
        activeTagsContainer,
        suggestionsContainer,
        r34ResultsCount
    });
    window.tagSearch = tagSearch;

    window.addExcludedTag = async (tag) => {
        const saved = getSavedExcludedTags();
        if (!saved.includes(tag)) {
            saved.push(tag);
            await saveSavedExcludedTags(saved);
        }
    };
    window.removeExcludedTag = async (tag) => {
        const saved = getSavedExcludedTags();
        const updated = saved.filter(t => t !== tag);
        await saveSavedExcludedTags(updated);
    };

    if (tagInput) {
        tagInput.placeholder = 'Поиск по тегам...';
    }
    localStorage.removeItem('r34_search_mode');

    // Загрузка настроек с сервера
    // Разовая миграция: тумблер «Игнорировать» для исключённых/
    // включённых тегов должен быть выключен по умолчанию. Старые
    // сохранённые значения true сбрасываем один раз.
    try {
        if (!localStorage.getItem('r34_ignore_toggle_migration_v1')) {
            localStorage.removeItem('r34_ignore_excluded_tags');
            localStorage.removeItem('r34_ignore_included_tags');
            localStorage.setItem('r34_ignore_toggle_migration_v1', '1');
        }
    } catch (e) {}

    // VR-просмотр удалён из приложения. Убираем его следы из настроек: в APK
    // старые ключи лежат и в localStorage, и в settings.json на телефоне,
    // поэтому чистим после загрузки с сервера и сохраняем список обратно.
    const removeVrSettings = () => {
        try {
            if (localStorage.getItem('r34_feature_vr_removed_v1')) return;
            let removed = 0;
            for (let i = localStorage.length - 1; i >= 0; i--) {
                const key = localStorage.key(i);
                if (key && key.indexOf('r34_vr_') === 0) {
                    localStorage.removeItem(key);
                    removed++;
                }
            }
            localStorage.setItem('r34_feature_vr_removed_v1', '1');
            if (removed > 0) saveSettingsToServer();
        } catch (e) {}
    };

    loadSettingsFromServer().then(() => {
        removeVrSettings();
        applyThemeSettings();
        // Настройки с сервера могли принести язык, выбранный на другом
        // устройстве, — повторно применяем его, чтобы интерфейс совпадал.
        initI18n();
    });
    loadTursoConfigFromServer();

    // 5. Инициализация галереи
    const gallery = new Gallery({
        resultsDiv,
        loader,
        r34ResultsCount
    });
    window.gallery = gallery;

    // Служебная панель (DEV): метрики ленты и сети прямо на странице. На
    // телефоне DevTools нет вообще — там она и нужна. Включается переключателем
    // в настройках или по Ctrl+Shift+D, состояние помнится в localStorage.
    // Монтируется лениво, чтобы не строить скрытый DOM и не оборачивать fetch
    // у обычных пользователей.
    const ensureDevPanel = () => {
        if (!window.devPanel) {
            window.devPanel = new DevPanel();
            window.devPanel.mount();
        }
        return window.devPanel;
    };
    window.ensureDevPanel = ensureDevPanel;
    if (localStorage.getItem('r34_dev_mode') === 'true') {
        ensureDevPanel();
    } else {
        const lazyDevHotkey = (event) => {
            if (!event.ctrlKey || !event.shiftKey) return;
            if (event.code !== 'KeyD' && String(event.key).toLowerCase() !== 'd') return;
            const tag = (event.target?.tagName || '').toLowerCase();
            if (tag === 'input' || tag === 'textarea' || event.target?.isContentEditable) return;
            event.preventDefault();
            document.removeEventListener('keydown', lazyDevHotkey);
            ensureDevPanel().toggle();
        };
        document.addEventListener('keydown', lazyDevHotkey);
    }
    window.galleryApp = gallery;

    // 6. Секретный триггер на заголовок (5 кликов для выбора игры)
    let headerClicks = 0;
    let headerClickTimeout = null;
    const header = document.querySelector('h1');
    if (header) {
        header.style.cursor = 'pointer';
        header.title = '(Нажми 5 раз)';
        header.addEventListener('click', () => {
            headerClicks++;
            if (headerClickTimeout) clearTimeout(headerClickTimeout);
            if (headerClicks >= 5) {
                headerClicks = 0;
                openGameChoiceModal(startPuzzleGame);
            } else {
                headerClickTimeout = setTimeout(() => {
                    headerClicks = 0;
                }, 1500);
            }
        });
    }

    // 7. Контроллер галереи (загрузка постов, пагинация, фильтрация)
    let currentSort = localStorage.getItem('r34_current_sort') || 'new';

    const galleryController = new GalleryController({
        gallery,
        tagSearch,
        loader,
        paginationLoader,
        resultsDiv,
        errorEl,
        arrowButton,
        getCurrentSort: () => currentSort,
        isProfileMode: () => modeController.isProfileMode()
    });
    galleryController.init();
    window.galleryController = galleryController;

    // Глобальные прокси-функции для совместимости
    function immediateLoadPosts(tagsQuery, append) {
        galleryController.immediateLoadPosts(tagsQuery, append);
    }
    function debouncedLoadPosts(tagsQuery, append) {
        galleryController.debouncedLoadPosts(tagsQuery, append);
    }
    window.immediateLoadPosts = immediateLoadPosts;
    window.debouncedLoadPosts = debouncedLoadPosts;

    // 8. Контроллер режимов (Галерея / Профиль)
    const modeController = new ModeController({
        gallery,
        tagSearch,
        loadGalleryPosts: () => immediateLoadPosts(tagSearch.getTagsQuery(), false)
    });
    modeController.init();
    window.modeController = modeController;

    // 9. Связываем события между компонентами
    tagSearch.onTagsChange = (tagsQuery) => {
        const searchContainer = document.getElementById('searchContainer');
        if (searchContainer?.classList.contains('is-floating')) {
            window.scrollTo({ top: 0, behavior: 'instant' });
        }
        galleryController.resetAndLoad(tagsQuery);
    };

    gallery.onMediaClick = (index) => {
        gallery.openFullscreen(index);
    };

    gallery.onLoadMore = () => {
        if (!galleryController.loading && !galleryController.reachedEnd) {
            galleryController.page++;
            galleryController.immediateLoadPosts(tagSearch.getTagsQuery(), true);
        }
    };

    gallery.onTagClick = (tag) => {
        if (!tagSearch.activeTags.some(t => t.value === tag)) {
            tagSearch.activeTags.push({ value: tag, active: true });
            tagSearch.updateActiveTagsDisplay();
            galleryController.resetAndLoad(tagSearch.getTagsQuery());
        }
    };

    // 10 & 11. Синхронизация исключённых тегов с поиском и первоначальная загрузка
    const excludedTagsSync = new ExcludedTagsSync({
        getSavedExcludedTags: () => getSavedExcludedTags(),
        saveSavedExcludedTags: async (tags) => saveSavedExcludedTags(tags),
        getTagSearch: () => tagSearch,
        onReloadSearch: () => {
            galleryController.resetAndLoad(tagSearch.getTagsQuery());
        }
    });
    excludedTagsSync.init();
    window.excludedTagsSync = excludedTagsSync;

    // Первоначальная загрузка: ждем синхронизации тегов с сервера, чтобы не спамить
    // двойным запросом в API, но с таймаутом безопасности на случай медленного ответа
    let initialLoaded = false;
    const executeInitialLoad = () => {
        if (initialLoaded) return;
        initialLoaded = true;
        if (!modeController.isProfileMode()) {
            immediateLoadPosts(tagSearch.getTagsQuery(), false);
        }
    };

    const safetyLoadTimeout = setTimeout(executeInitialLoad, 350);

    // Загрузка исключенных тегов с сервера и синхронизация с поиском
    loadExcludedTagsFromServer().then(tags => {
        clearTimeout(safetyLoadTimeout);
        if (excludedTagsSync) {
            excludedTagsSync.syncInitialTagsToSearch();
        }
        executeInitialLoad();
    }).catch(() => {
        clearTimeout(safetyLoadTimeout);
        executeInitialLoad();
    });

    // 13. Экспертный редактор CSS переменных (ленивая загрузка при открытии расширенных настроек)
    const toggleExpertBtn = document.getElementById('toggleExpertBtn');
    if (toggleExpertBtn) {
        const preloadExpertOnFirstClick = () => {
            if (window.expertStylesEditor) {
                toggleExpertBtn.removeEventListener('click', preloadExpertOnFirstClick);
                return;
            }
            ensureExpertStylesEditor(true);
        };
        toggleExpertBtn.addEventListener('click', preloadExpertOnFirstClick);
    }

    // 15. Менеджер настроек API
    const apiSettingsManager = new ApiSettingsManager();
    apiSettingsManager.init();
    window.apiSettingsManager = apiSettingsManager;

    // 17. Модальное окно настроек (шестерёнка)
    initSettingsModal({
        getCurrentSort: () => currentSort,
        setCurrentSort: (val) => { currentSort = val; },
        applyThemeSettings: () => applyThemeSettings(),
        debouncedApplyThemeSettings: () => debouncedApplyThemeSettings(),
        rebuildExcludedTagsInTagSearch: () => excludedTagsSync && excludedTagsSync.syncInitialTagsToSearch(),
        showConfirmModal: (title, msg) => showConfirmModal(title, msg)
    });

    // Блок «Версия приложения» — только в APK, в браузере скрыт
    initAppUpdate();

    // Переключатель языка в настройках (RU / EN)
    initLanguageSettings();

    // Заменяем нативные <select> настроек на кастомные стилизованные дропдауны
    initR34SelectDropdowns();

    // 18. Инициализация всех градиентов range слайдеров
    function initAllRangeGradients() {
        document.querySelectorAll('input[type="range"].r34-range-gradient, input[type="range"].photo-progress').forEach(range => {
            if (!range._gradientInit) {
                setRangeGradient(range);
                range.addEventListener('input', () => setRangeGradient(range));
                range._gradientInit = true;
            }
        });
    }
    initAllRangeGradients();

    // 19. Эффекты: ripple, scroll-to-top, smooth entrance
    initEffects();

    // 21. Мобильная нижняя навигация — синхронизация с табами режимов
    const mobileNavGallery = document.getElementById('mobileNavGallery');
    const mobileNavFavorites = document.getElementById('mobileNavFavorites');
    const mobileNavGames = document.getElementById('mobileNavGames');
    const mobileNavSettings = document.getElementById('mobileNavSettings');
    const modeGalleryBtn = document.getElementById('modeGalleryBtn');
    const modeProfileBtn = document.getElementById('modeProfileBtn');
    const openGamesBtn = document.getElementById('openGamesBtn');
    const settingsBtn = document.getElementById('settingsBtn');

    const mobileNavItems = [mobileNavGallery, mobileNavFavorites, mobileNavSettings].filter(Boolean);

    // Единственное место, где решается «кто активен». Смена класса и
    // запускает анимации пункта (прорастающая чёрточка + подскок иконки
    // в adaptive.css).
    function setMobileNavActive(activeBtn) {
      mobileNavItems.forEach(btn => btn.classList.toggle('active', btn === activeBtn));
    }

    // Источник правды — табы режимов: и клики отсюда прокидываются в них,
    // и класс .active выставляет общий ModeController. Поэтому читаем
    // состояние табов, а не запоминаем его у себя. Иначе подсветка
    // «Избранного» никогда не включалась: раньше обновление слушало
    // только таб галереи.
    function syncMobileNavFromTabs() {
      const profileActive = modeProfileBtn && modeProfileBtn.classList.contains('active');
      setMobileNavActive(profileActive ? mobileNavFavorites : mobileNavGallery);
    }

    // Синхронизация: мобильные кнопки -> десктоп табы.
    // Клик отправляем без всплытия (как в свёрнутой шапке): обычный .click()
    // всплывал до document, глобальный обработчик «клик вне окна» принимал
    // его за клик снаружи и сразу закрывал только что открытые настройки —
    // на телефоне шестерёнка мигала и ничего не открывала.
    const clickTab = (source) => {
      if (!source) return;
      source.dispatchEvent(new MouseEvent('click', { bubbles: false, cancelable: true }));
    };

    if (mobileNavGallery && modeGalleryBtn) {
      mobileNavGallery.addEventListener('click', () => clickTab(modeGalleryBtn));
    }
    if (mobileNavFavorites && modeProfileBtn) {
      mobileNavFavorites.addEventListener('click', () => clickTab(modeProfileBtn));
    }
    if (mobileNavSettings && settingsBtn) {
      mobileNavSettings.addEventListener('click', () => clickTab(settingsBtn));
    }

    const openGames = (event) => {
      event.stopPropagation();
      openGameChoiceModal(startPuzzleGame);
    };
    [openGamesBtn, mobileNavGames].filter(Boolean).forEach(btn => {
      btn.addEventListener('click', openGames);
    });

    // Переключили режим не с нижней панели (свёрнутая шапка, хоткей,
    // профиль) — подсветка и капсула всё равно должны переехать.
    const mobileNavObserver = new MutationObserver(syncMobileNavFromTabs);
    [modeGalleryBtn, modeProfileBtn].forEach(el => {
      if (el) mobileNavObserver.observe(el, { attributes: true, attributeFilter: ['class'] });
    });
    syncMobileNavFromTabs();

    // 22. Кнопка "Наверх" (если есть в HTML)
    const scrollToTopBtn = document.getElementById('scrollToTopBtn');
    if (scrollToTopBtn) {
        let isScrollTopVisible = false;
        let scrollTopTicking = false;
        const updateScrollTopBtn = () => {
            scrollTopTicking = false;
            const shouldShow = (window.scrollY || window.pageYOffset) > 400;
            if (shouldShow !== isScrollTopVisible) {
                isScrollTopVisible = shouldShow;
                scrollToTopBtn.classList.toggle('visible', shouldShow);
            }
        };
        window.addEventListener('scroll', () => {
            if (!scrollTopTicking) {
                scrollTopTicking = true;
                requestAnimationFrame(updateScrollTopBtn);
            }
        }, { passive: true });
        updateScrollTopBtn();
        scrollToTopBtn.addEventListener('click', () => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    }

    const setHoverCapability = enabled => {
        document.body.classList.toggle('can-hover', Boolean(enabled));
    };
    const fineHoverMq = window.matchMedia?.('(hover: hover) and (pointer: fine)');
    const anyFineHoverMq = window.matchMedia?.('(any-hover: hover) and (any-pointer: fine)');
    const isCoarseOnlyTouch = () => {
        const hoverNone = window.matchMedia?.('(hover: none)')?.matches;
        const anyFine = anyFineHoverMq?.matches;
        return Boolean(hoverNone && !anyFine);
    };
    setHoverCapability(Boolean(fineHoverMq?.matches));

    document.addEventListener('pointerdown', event => {
        if (event.pointerType === 'touch' || isCoarseOnlyTouch()) {
            setHoverCapability(false);
        } else {
            setHoverCapability(true);
        }
    }, { passive: true, capture: true });
    document.addEventListener('pointermove', event => {
        if (event.pointerType === 'touch' || isCoarseOnlyTouch()) {
            setHoverCapability(false);
        } else if (event.pointerType === 'mouse' || event.pointerType === 'pen') {
            setHoverCapability(true);
        }
    }, { passive: true, capture: true });
    document.addEventListener('touchstart', () => setHoverCapability(false), {
        passive: true,
        capture: true
    });
});
