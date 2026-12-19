import { initAppearanceAccent } from './appearance/appearanceAccent.js';
import { initAppearanceLayoutControls } from './appearance/appearanceLayoutControls.js';
import { initAppearanceThemeControls } from './appearance/appearanceThemeControls.js';
import { initAppearanceTurso } from './appearance/appearanceTurso.js';
import { initAppearanceGalleryControls } from './appearance/appearanceGalleryControls.js';
import { initAppearanceBehaviorControls } from './appearance/appearanceBehaviorControls.js';
import { initPreviewFullscreen } from './appearance/appearancePreview.js';
import { initAppearanceReset } from './appearance/appearanceReset.js?v=1.0.1';

export function initAppearanceSettings({
    applyThemeSettings,
    debouncedApplyThemeSettings,
    getCurrentSort,
    setCurrentSort,
    scrollToTopForFloatingSearch,
    updateColumnsSelectorUI,
    applyPcOnlyDisabledState,
    updateLikesGroupVisibility,
    updateDurationContainerUI,
    handleDurationChange,
    mountLivePreview,
    stopDemoScrollImpl,
    updateTabColors,
    galleryServices = {}
}) {
    const sortState = { value: getCurrentSort() };
    const themeDeps = { applyThemeSettings, debouncedApplyThemeSettings };

    const { syncAccentControls, syncBgControls } = initAppearanceAccent({
        applyThemeSettings,
        debouncedApplyThemeSettings,
        updateTabColors
    });

    initAppearanceLayoutControls(themeDeps);
    initAppearanceThemeControls({ ...themeDeps, tagSearch: galleryServices.tagSearch });
    initAppearanceTurso();
    initAppearanceGalleryControls({
        gallery: galleryServices.gallery,
        galleryController: galleryServices.galleryController,
        tagSearch: galleryServices.tagSearch,
        sortState,
        setCurrentSort,
        scrollToTopForFloatingSearch,
        updateColumnsSelectorUI,
        applyPcOnlyDisabledState,
        updateLikesGroupVisibility,
        updateDurationContainerUI,
        handleDurationChange
    });
    initAppearanceBehaviorControls({
        applyThemeSettings,
        scrollToTopForFloatingSearch,
        gallery: galleryServices.gallery,
        galleryController: galleryServices.galleryController,
        tagSearch: galleryServices.tagSearch,
        getDevPanel: galleryServices.getDevPanel,
        ensureDevPanel: galleryServices.ensureDevPanel
    });

    const preview = initPreviewFullscreen({ mountLivePreview });
    initAppearanceReset({
        applyThemeSettings,
        stopDemoScrollImpl,
        syncAccentControls,
        syncBgControls
    });

    return {
        collapsePreviewFullscreen: () => preview.collapsePreviewFullscreen(),
        syncAccentControls,
        syncBgControls,
        getCurrentSort: () => sortState.value,
        setCurrentSort: value => {
            sortState.value = value;
            setCurrentSort(value);
        }
    };
}
