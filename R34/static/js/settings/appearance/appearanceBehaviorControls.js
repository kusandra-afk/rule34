export function initAppearanceBehaviorControls({
    applyThemeSettings,
    scrollToTopForFloatingSearch,
    gallery = null,
    galleryController = null,
    tagSearch = null,
    getDevPanel = () => null,
    ensureDevPanel = () => null
}) {    const settingsAutoSlideCheckbox = document.getElementById('settingsAutoSlideCheckbox');
    const settingsAutoVideoSlideCheckbox = document.getElementById('settingsAutoVideoSlideCheckbox');
    const settingsLongImageCheckbox = document.getElementById('settingsLongImageCheckbox');
    const settingsLowPowerCheckbox = document.getElementById('settingsLowPowerCheckbox');
    const settingsPuzzlePerformanceCheckbox = document.getElementById('settingsPuzzlePerformanceCheckbox');
    const settingsPreloadSelect = document.getElementById('settingsPreloadSelect');
    const settingsDeveloperModeCheckbox = document.getElementById('settingsDeveloperModeCheckbox');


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

        const settingsAutoSlideInterval = document.getElementById('settingsAutoSlideInterval');
        if (settingsAutoSlideInterval) {
    settingsAutoSlideInterval.addEventListener('change', () => {
        let val = parseInt(settingsAutoSlideInterval.value, 10);
        if (isNaN(val) || val < 1) val = 5;
        localStorage.setItem('r34_auto_slide_interval', val);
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

        const settingsScrollModeSelect = document.getElementById('settingsScrollModeSelect');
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
        const isProfileActive = modeProfileBtn && modeProfileBtn.classList.contains('active');

        if (isProfileActive) {
            if (gallery && typeof gallery.renderProfileFavorites === 'function') {
                gallery.renderProfileFavorites();
            }
        } else if (galleryController && tagSearch) {
            galleryController.immediateLoadPosts(tagSearch.getTagsQuery(), false);
        }
    });
        }

        if (settingsDeveloperModeCheckbox) {
    settingsDeveloperModeCheckbox.addEventListener('change', () => {
        const enabled = settingsDeveloperModeCheckbox.checked;
        // Панель живёт в components/devPanel.js и сама знает, как себя
        // показать и запомнить флаг. Пишем localStorage только как
        // запасной путь: в приватном режиме setItem может бросить
        // исключение, и тогда тумблер молча не сработал бы.
        const devPanel = getDevPanel();
        if (devPanel && typeof devPanel.setEnabled === 'function') {
            devPanel.setEnabled(enabled);
        } else {
            const ensured = ensureDevPanel();
            if (ensured && typeof ensured.setEnabled === 'function') {
                ensured.setEnabled(enabled);
            } else {
                try {
                    localStorage.setItem('r34_dev_mode', enabled ? 'true' : 'false');
                } catch (e) {
                    /* хранилище недоступно — панель включится только в этой сессии */
                }
                if (gallery && typeof gallery.updateDeveloperPanel === 'function') {
                    gallery.updateDeveloperPanel();
                }
            }
        }
    });
        }

}
