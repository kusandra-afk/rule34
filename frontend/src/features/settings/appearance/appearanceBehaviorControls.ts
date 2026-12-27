export interface BehaviorGalleryLike {
    favoritesPage?: number;
    updateAutoSlide?: () => void;
    updateLowPowerMode?: (enabled: boolean) => void;
    applyColumnsStyle?: () => void;
    setPreloadMode?: (mode: string) => void;
    renderProfileFavorites?: () => void;
    updateDeveloperPanel?: () => void;
}

export interface BehaviorGalleryControllerLike {
    page: number;
    immediateLoadPosts: (query: string, append: boolean) => unknown;
}

export interface BehaviorTagSearchLike {
    getTagsQuery: () => string;
}

export interface BehaviorDevPanelLike {
    setEnabled?: (enabled: boolean) => void;
}

export interface AppearanceBehaviorControlsDeps {
    applyThemeSettings: () => void;
    scrollToTopForFloatingSearch: () => void;
    gallery?: BehaviorGalleryLike | null;
    galleryController?: BehaviorGalleryControllerLike | null;
    tagSearch?: BehaviorTagSearchLike | null;
    getDevPanel?: () => BehaviorDevPanelLike | null;
    ensureDevPanel?: () => BehaviorDevPanelLike | Promise<BehaviorDevPanelLike | null> | null;
}

export function initAppearanceBehaviorControls({
    applyThemeSettings,
    scrollToTopForFloatingSearch,
    gallery = null,
    galleryController = null,
    tagSearch = null,
    getDevPanel = () => null,
    ensureDevPanel = () => null
}: AppearanceBehaviorControlsDeps): void {
    const settingsAutoSlideCheckbox = document.getElementById('settingsAutoSlideCheckbox') as HTMLInputElement | null;
    const settingsAutoVideoSlideCheckbox = document.getElementById('settingsAutoVideoSlideCheckbox') as HTMLInputElement | null;
    const settingsLongImageCheckbox = document.getElementById('settingsLongImageCheckbox') as HTMLInputElement | null;
    const settingsLowPowerCheckbox = document.getElementById('settingsLowPowerCheckbox') as HTMLInputElement | null;
    const settingsPuzzlePerformanceCheckbox = document.getElementById('settingsPuzzlePerformanceCheckbox') as HTMLInputElement | null;
    const settingsPreloadSelect = document.getElementById('settingsPreloadSelect') as HTMLSelectElement | null;
    const settingsDeveloperModeCheckbox = document.getElementById('settingsDeveloperModeCheckbox') as HTMLInputElement | null;

    // Автослайд
    if (settingsAutoSlideCheckbox) {
        settingsAutoSlideCheckbox.addEventListener('change', () => {
            localStorage.setItem('r34_auto_slide', settingsAutoSlideCheckbox.checked ? 'true' : 'false');
            if (gallery && typeof gallery.updateAutoSlide === 'function') {
                gallery.updateAutoSlide();
            }
        });
    }

    if (settingsAutoVideoSlideCheckbox) {
        settingsAutoVideoSlideCheckbox.addEventListener('change', () => {
            localStorage.setItem('r34_auto_video_slide', settingsAutoVideoSlideCheckbox.checked ? 'true' : 'false');
        });
    }

    const settingsAutoSlideInterval = document.getElementById('settingsAutoSlideInterval') as HTMLInputElement | null;
    if (settingsAutoSlideInterval) {
        settingsAutoSlideInterval.addEventListener('change', () => {
            let val = parseInt(settingsAutoSlideInterval.value, 10);
            if (isNaN(val) || val < 1) val = 5;
            localStorage.setItem('r34_auto_slide_interval', String(val));
            if (gallery && typeof gallery.updateAutoSlide === 'function') {
                gallery.updateAutoSlide();
            }
        });
    }

    if (settingsLongImageCheckbox) {
        settingsLongImageCheckbox.addEventListener('change', () => {
            localStorage.setItem('r34_long_image_protection', settingsLongImageCheckbox.checked ? 'true' : 'false');
        });
    }

    if (settingsLowPowerCheckbox) {
        settingsLowPowerCheckbox.addEventListener('change', () => {
            const enabled = settingsLowPowerCheckbox.checked;
            localStorage.setItem('r34_low_power_mode', enabled ? 'true' : 'false');
            localStorage.setItem('r34_reduced_motion', enabled ? 'true' : 'false');
            localStorage.setItem('r34_fast_open_mode', enabled ? 'true' : 'false');

            applyThemeSettings();
            if (gallery && typeof gallery.updateLowPowerMode === 'function') {
                gallery.updateLowPowerMode(enabled);
            }
            if (gallery && typeof gallery.applyColumnsStyle === 'function') {
                gallery.applyColumnsStyle();
            }
        });
    }

    if (settingsPuzzlePerformanceCheckbox) {
        settingsPuzzlePerformanceCheckbox.addEventListener('change', () => {
            localStorage.setItem('r34_puzzle_perf_mode', settingsPuzzlePerformanceCheckbox.checked ? 'true' : 'false');
        });
    }

    if (settingsPreloadSelect) {
        settingsPreloadSelect.addEventListener('change', () => {
            const value = settingsPreloadSelect.value || 'near';
            localStorage.setItem('r34_preload_mode', value);
            if (gallery && typeof gallery.setPreloadMode === 'function') {
                gallery.setPreloadMode(value);
            }
        });
    }

    const settingsScrollModeSelect = document.getElementById('settingsScrollModeSelect') as HTMLSelectElement | null;
    if (settingsScrollModeSelect) {
        settingsScrollModeSelect.addEventListener('change', () => {
            const value = settingsScrollModeSelect.value || 'infinite';
            localStorage.setItem('r34_scroll_mode', value);
            scrollToTopForFloatingSearch();

            if (galleryController) {
                galleryController.page = 0;
            }
            if (gallery) gallery.favoritesPage = 0;

            const modeProfileBtn = document.getElementById('modeProfileBtn');
            const isProfileActive = Boolean(modeProfileBtn && modeProfileBtn.classList.contains('active'));

            if (isProfileActive) {
                if (gallery && typeof gallery.renderProfileFavorites === 'function') {
                    gallery.renderProfileFavorites();
                }
            } else if (galleryController && tagSearch) {
                galleryController.immediateLoadPosts(tagSearch.getTagsQuery(), false);
            }
        });
    }

    const fallbackSetDevMode = (enabled: boolean): void => {
        try {
            localStorage.setItem('r34_dev_mode', enabled ? 'true' : 'false');
        } catch {
            /* хранилище недоступно — панель включится только в этой сессии */
        }
        if (gallery && typeof gallery.updateDeveloperPanel === 'function') {
            gallery.updateDeveloperPanel();
        }
    };

    if (settingsDeveloperModeCheckbox) {
        settingsDeveloperModeCheckbox.addEventListener('change', () => {
            const enabled = settingsDeveloperModeCheckbox.checked;
            // Панель живёт в features/devtools/devPanel.ts и сама знает, как себя
            // показать и запомнить флаг. Пишем localStorage только как
            // запасной путь: в приватном режиме setItem может бросить
            // исключение, и тогда тумблер молча не сработал бы.
            const devPanel = getDevPanel();
            if (devPanel && typeof devPanel.setEnabled === 'function') {
                devPanel.setEnabled(enabled);
                return;
            }
            const ensured = ensureDevPanel();
            if (ensured && typeof (ensured as Promise<BehaviorDevPanelLike | null>).then === 'function') {
                (ensured as Promise<BehaviorDevPanelLike | null>)
                    .then((panel) => {
                        if (panel && typeof panel.setEnabled === 'function') {
                            panel.setEnabled(enabled);
                        } else {
                            fallbackSetDevMode(enabled);
                        }
                    })
                    .catch(() => fallbackSetDevMode(enabled));
            } else if (ensured && typeof (ensured as BehaviorDevPanelLike).setEnabled === 'function') {
                (ensured as BehaviorDevPanelLike).setEnabled?.(enabled);
            } else {
                fallbackSetDevMode(enabled);
            }
        });
    }
}
