import { TagSearch } from '../components/tagSearch.js?v=2.4.11';
import { Gallery } from '../components/gallery.js?v=2.8.13';
import { ExcludedTagsSync } from '../modals/excludedTagsSync.js';
import { GalleryController } from '../controllers/galleryController.js?v=2.5.19';
import { ModeController } from '../controllers/modeController.js?v=2.5.6';
import { applyThemeSettings } from '../theme/themeManager.js?v=2.0.1';
import { initI18n } from '../i18n/i18n.js?v=1.0.10';
import { getSavedExcludedTags, saveSavedExcludedTags, loadSettingsFromServer, saveSettingsToServer, loadTursoConfigFromServer, loadExcludedTagsFromServer } from '../init/initServerSync.js';
import { tursoSync } from '../tursoSync.js';
import { initCompactHeader } from './compactHeader.js?v=1.0.1';
import { initDevPanel, getDevPanel } from './devPanel.js';
import { initGameTrigger } from './gameTrigger.js';
import { openGameChoiceModal, startPuzzleGame, setGameServices } from './gameLaunchers.js';
import { setBackgroundResumeHandler } from '../backgroundPause.js?v=2.5.7';

export function initGalleryRuntime(options = {}) {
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
let isCountExpanded = false;
if (r34ResultsCount) {
    r34ResultsCount.style.cursor = 'pointer';
    r34ResultsCount.style.userSelect = 'none';
    r34ResultsCount.style.webkitUserSelect = 'none';
    r34ResultsCount.addEventListener('click', () => {
        isCountExpanded = !isCountExpanded;
        if (gallery) {
            gallery.updateCountDisplay();
        }
    });
}

initCompactHeader({ tagInput });

// 3. Инициализация Turso Sync
tursoSync.init();

// 4. Инициализация поиска по тегам
const addExcludedTag = async (tag) => {
    const saved = getSavedExcludedTags();
    if (!saved.includes(tag)) {
        saved.push(tag);
        await saveSavedExcludedTags(saved);
    }
};
const removeExcludedTag = async (tag) => {
    const saved = getSavedExcludedTags();
    const updated = saved.filter(t => t !== tag);
    await saveSavedExcludedTags(updated);
};
const tagSearch = new TagSearch({
    tagInput,
    arrowButton,
    tagModeToggle,
    activeTagsContainer,
    suggestionsContainer,
    r34ResultsCount,
    addExcludedTag,
    removeExcludedTag
});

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
    r34ResultsCount,
    getCountExpanded: () => isCountExpanded,
    getDevPanel
});
gallery.tagSearch = tagSearch;
gallery.addExcludedTag = addExcludedTag;
gallery.safeScreen = options.safeScreen || null;

initDevPanel({ getGallery: () => gallery });

// 6. Секретный триггер на заголовок (5 кликов для выбора игры)
initGameTrigger({ openGameChoiceModal, startPuzzleGame });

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
gallery.galleryController = galleryController;
setGameServices({ gallery, tagSearch, galleryController });
setBackgroundResumeHandler(() => {
    if (typeof galleryController.resumeInfiniteScroll === 'function') {
        galleryController.resumeInfiniteScroll();
    }
});

// Глобальные прокси-функции для совместимости
function immediateLoadPosts(tagsQuery, append) {
    galleryController.immediateLoadPosts(tagsQuery, append);
}
function debouncedLoadPosts(tagsQuery, append) {
    galleryController.debouncedLoadPosts(tagsQuery, append);
}

// 8. Контроллер режимов (Галерея / Профиль)
const modeController = new ModeController({
    gallery,
    tagSearch,
    galleryController,
    loadGalleryPosts: () => immediateLoadPosts(tagSearch.getTagsQuery(), false)
});
modeController.init();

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
    return {
        tagSearch,
        gallery,
        galleryController,
        modeController,
        excludedTagsSync,
        getCurrentSort: () => currentSort,
        setCurrentSort: value => { currentSort = value; },
        rebuildExcludedTags: () => excludedTagsSync.syncInitialTagsToSearch()
    };
}
