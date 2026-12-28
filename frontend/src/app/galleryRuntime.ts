import { refreshFestive } from '../features/festive/festiveLoader';
import { TagSearch } from '../features/search/tagSearch';
import { Gallery, type DevPanelHandle } from '../features/gallery/gallery';
import { ExcludedTagsSync } from '../features/settings/modal/excludedTagsSync';
import { GalleryController } from '../features/gallery/galleryController';
import { ModeController } from '../features/navigation/modeController';
import { applyThemeSettings } from '../shared/theme/themeManager';
import { initI18n } from '../shared/i18n/i18n';
import {
    getSavedExcludedTags,
    saveSavedExcludedTags,
    loadSettingsFromServer,
    saveSettingsToServer,
    loadSyncConfigFromServer,
    loadExcludedTagsFromServer,
} from '../shared/services/serverSync';
import { dbSync } from '../shared/services/dbSync';
import { initCompactHeader } from '../features/navigation/compactHeader';
import { initGameTrigger } from '../features/games/gameTrigger';
import { openGameChoiceModal } from '../features/games/gameLaunchers';
import { setBackgroundResumeHandler } from '../shared/utils/backgroundPause';
import type { AppMode } from '../shared/types/index';

export interface GalleryRuntimeOptions {
    safeScreen?: { isActive?: boolean; bindGallery?(gallery: Gallery): void } | null;
    onModeChange?: (mode: AppMode) => void;
    getDevPanel?: () => DevPanelHandle | null;
    initDevPanel?: (opts: { getGallery: () => Gallery }) => void;
    startPuzzleGame?: () => void;
    startGuessGame?: () => void;
    setGameServices?: (services: {
        gallery: Gallery;
        tagSearch: TagSearch;
        galleryController: GalleryController;
    }) => void;
}

export interface GalleryRuntimeHandle {
    tagSearch: TagSearch | null;
    gallery: Gallery;
    galleryController: GalleryController;
    modeController: ModeController;
    excludedTagsSync: ExcludedTagsSync;
    getCurrentSort: () => string;
    setCurrentSort: (value: string) => void;
    rebuildExcludedTags: () => void;
    destroy: () => void;
}

export function initGalleryRuntime(options: GalleryRuntimeOptions = {}): GalleryRuntimeHandle {
    const tagInput = document.getElementById('tagInput') as HTMLInputElement | null;
    const arrowButton = document.getElementById('arrowButton') as HTMLButtonElement | null;
    const tagModeToggle = document.getElementById('tagModeToggle') as HTMLButtonElement | null;
    const r34ResultsCount = document.getElementById('r34ResultsCount');
    const activeTagsContainer = document.getElementById('activeTags');
    const suggestionsContainer = document.getElementById('suggestions');
    const resultsDiv = document.getElementById('results');
    const loader = document.getElementById('loader');
    const paginationLoader = document.getElementById('pagination-loader');
    const errorEl = document.getElementById('error');

    let isCountExpanded = false;
    let gallery: Gallery | null = null;
    const handleCountClick = () => {
        isCountExpanded = !isCountExpanded;
        if (gallery) {
            gallery.updateCountDisplay();
        }
    };
    if (r34ResultsCount) {
        r34ResultsCount.style.cursor = 'pointer';
        r34ResultsCount.style.userSelect = 'none';
        r34ResultsCount.style.setProperty('-webkit-user-select', 'none');
        r34ResultsCount.addEventListener('click', handleCountClick);
    }

    const cleanupCompactHeader = initCompactHeader({ tagInput });

    dbSync.init();

    const addExcludedTag = async (tag: string): Promise<void> => {
        const saved = getSavedExcludedTags();
        if (!saved.includes(tag)) {
            saved.push(tag);
            await saveSavedExcludedTags(saved);
        }
    };
    const removeExcludedTag = async (tag: string): Promise<void> => {
        const saved = getSavedExcludedTags();
        const updated = saved.filter((t) => t !== tag);
        await saveSavedExcludedTags(updated);
    };

    const tagSearch =
        tagInput && arrowButton && activeTagsContainer && suggestionsContainer
            ? new TagSearch({
                  tagInput,
                  arrowButton,
                  tagModeToggle,
                  activeTagsContainer,
                  suggestionsContainer,
                  r34ResultsCount,
                  addExcludedTag,
                  removeExcludedTag,
              })
            : null;

    if (tagInput) {
        tagInput.placeholder = 'Поиск по тегам...';
    }
    localStorage.removeItem('r34_search_mode');

    try {
        if (!localStorage.getItem('r34_ignore_toggle_migration_v1')) {
            localStorage.removeItem('r34_ignore_excluded_tags');
            localStorage.removeItem('r34_ignore_included_tags');
            localStorage.setItem('r34_ignore_toggle_migration_v1', '1');
        }
    } catch {
        // Ignore storage errors
    }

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
            if (removed > 0) void saveSettingsToServer();
        } catch {
            // Ignore storage errors
        }
    };

    let disposed = false;

    void loadSettingsFromServer().then(() => {
        if (disposed) return;
        removeVrSettings();
        applyThemeSettings();
        initI18n();
        refreshFestive();
    });
    void loadSyncConfigFromServer().then(() => {
        dbSync.init();
        if (dbSync.enabled && gallery) {
            void gallery.syncFavorites();
        }
    });

    const getDevPanel = options.getDevPanel || (() => null);
    gallery = new Gallery({
        resultsDiv,
        loader,
        r34ResultsCount,
        getCountExpanded: () => isCountExpanded,
        getDevPanel,
    });
    gallery.tagSearch = tagSearch;
    gallery.addExcludedTag = addExcludedTag;
    gallery.safeScreen = options.safeScreen || null;
    options.safeScreen?.bindGallery?.(gallery);

    if (typeof options.initDevPanel === 'function') {
        options.initDevPanel({ getGallery: () => gallery! });
    }

    const cleanupGameTrigger = initGameTrigger({
        openGameChoiceModal,
        startPuzzleGame: options.startPuzzleGame,
        startGuessGame: options.startGuessGame,
    });

    let currentSort = localStorage.getItem('r34_current_sort') || 'new';
    let modeController: ModeController | null = null;

    const galleryController: GalleryController = new GalleryController({
        gallery,
        tagSearch,
        loader,
        paginationLoader,
        resultsDiv,
        errorEl,
        arrowButton,
        getCurrentSort: () => currentSort,
        isProfileMode: (): boolean => (modeController ? modeController.isProfileMode() : false),
    });
    galleryController.init();
    gallery.galleryController = galleryController;
    if (typeof options.setGameServices === 'function' && tagSearch) {
        options.setGameServices({ gallery, tagSearch, galleryController });
    }
    setBackgroundResumeHandler(() => {
        if (typeof galleryController.resumeInfiniteScroll === 'function') {
            galleryController.resumeInfiniteScroll();
        }
    });

    function immediateLoadPosts(tagsQuery: string, append: boolean): void {
        galleryController.immediateLoadPosts(tagsQuery, append);
    }

    modeController = new ModeController({
        gallery,
        tagSearch,
        galleryController,
        onModeChange: options.onModeChange,
        loadGalleryPosts: () => immediateLoadPosts(tagSearch?.getTagsQuery() || '', false),
    });
    modeController.init();

    if (tagSearch) {
        tagSearch.onTagsChange = (tagsQuery: string) => {
            const searchContainer = document.getElementById('searchContainer');
            if (searchContainer?.classList.contains('is-floating')) {
                window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
            }
            galleryController.resetAndLoad(tagsQuery);
        };
    }

    gallery.onMediaClick = (index: number) => {
        gallery!.openFullscreen(index);
    };

    gallery.onLoadMore = () => {
        if (!galleryController.loading && !galleryController.reachedEnd) {
            galleryController.page++;
            galleryController.immediateLoadPosts(galleryController.getActiveQuery(), true);
        }
    };

    gallery.onTagClick = (tag: string) => {
        if (!tagSearch) return;
        if (!tagSearch.activeTags.some((t) => t.value === tag)) {
            tagSearch.activeTags.push({ value: tag, active: true });
            tagSearch.updateActiveTagsDisplay();
            galleryController.resetAndLoad(tagSearch.getTagsQuery());
        }
    };

    const excludedTagsSync = new ExcludedTagsSync({
        getSavedExcludedTags: () => getSavedExcludedTags(),
        saveSavedExcludedTags: async (tags) => saveSavedExcludedTags(tags),
        getTagSearch: () => tagSearch,
        onReloadSearch: () => {
            galleryController.resetAndLoad(tagSearch?.getTagsQuery() || '');
        },
    });
    excludedTagsSync.init();

    let initialLoaded = false;
    const executeInitialLoad = () => {
        if (disposed || initialLoaded) return;
        initialLoaded = true;
        if (!modeController?.isProfileMode()) {
            immediateLoadPosts(tagSearch?.getTagsQuery() || '', false);
        }
    };

    const safetyLoadTimeout = setTimeout(executeInitialLoad, 350);

    loadExcludedTagsFromServer()
        .then(() => {
            clearTimeout(safetyLoadTimeout);
            if (disposed) return;
            excludedTagsSync.syncInitialTagsToSearch();
            executeInitialLoad();
        })
        .catch(() => {
            clearTimeout(safetyLoadTimeout);
            executeInitialLoad();
        });

    const destroy = () => {
        disposed = true;
        clearTimeout(safetyLoadTimeout);
        if (r34ResultsCount) {
            r34ResultsCount.removeEventListener('click', handleCountClick);
        }
        cleanupCompactHeader();
        cleanupGameTrigger();
        tagSearch?.destroy();
        modeController.destroy();
        galleryController.destroy();
        gallery?.destroy();
        setBackgroundResumeHandler(null);
    };

    return {
        tagSearch,
        gallery,
        galleryController,
        modeController,
        excludedTagsSync,
        getCurrentSort: () => currentSort,
        setCurrentSort: (value: string) => {
            currentSort = value;
        },
        rebuildExcludedTags: () => excludedTagsSync.syncInitialTagsToSearch(),
        destroy,
    };
}
