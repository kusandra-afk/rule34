import { initAppearanceAccent } from './appearance/appearanceAccent';
import { initAppearanceLayoutControls } from './appearance/appearanceLayoutControls';
import { initAppearanceThemeControls, type ThemeControlsTagSearch } from './appearance/appearanceThemeControls';
import { initAppearanceDbSync } from './appearance/appearanceDbSync';
import {
    initAppearanceGalleryControls,
    type GalleryControlsController,
    type GalleryControlsHost,
    type GalleryControlsTagSearch
} from './appearance/appearanceGalleryControls';
import {
    initAppearanceBehaviorControls,
    type BehaviorDevPanelLike,
    type BehaviorGalleryControllerLike,
    type BehaviorGalleryLike,
    type BehaviorTagSearchLike
} from './appearance/appearanceBehaviorControls';
import { initPreviewFullscreen } from './appearance/appearancePreview';
import { initAppearanceReset } from './appearance/appearanceReset';

export interface AppearanceGalleryServices {
    gallery?: (GalleryControlsHost & BehaviorGalleryLike) | null;
    galleryController?: (GalleryControlsController & BehaviorGalleryControllerLike) | null;
    tagSearch?: (GalleryControlsTagSearch & BehaviorTagSearchLike & ThemeControlsTagSearch) | null;
    getDevPanel?: () => BehaviorDevPanelLike | null;
    ensureDevPanel?: () => BehaviorDevPanelLike | Promise<BehaviorDevPanelLike | null> | null;
}

export interface AppearanceSettingsDeps {
    applyThemeSettings: () => void;
    debouncedApplyThemeSettings: () => void;
    getCurrentSort: () => string;
    setCurrentSort: (sort: string) => void;
    scrollToTopForFloatingSearch: () => void;
    updateColumnsSelectorUI: (cols: string | number, isCustom: boolean) => void;
    applyPcOnlyDisabledState: () => void;
    updateLikesGroupVisibility: () => void;
    updateDurationContainerUI: (enabled: boolean) => void;
    handleDurationChange: (val: number) => void;
    mountLivePreview: () => void;
    stopDemoScrollImpl?: () => void;
    updateTabColors: () => void;
    galleryServices?: AppearanceGalleryServices;
}

export interface AppearanceSettingsApi {
    collapsePreviewFullscreen: () => void;
    syncAccentControls: (value?: string) => void;
    syncBgControls: (value?: string) => void;
    getCurrentSort: () => string;
    setCurrentSort: (value: string) => void;
}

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
}: AppearanceSettingsDeps): AppearanceSettingsApi {
    const sortState = { value: getCurrentSort() };
    const themeDeps = { applyThemeSettings, debouncedApplyThemeSettings };

    const { syncAccentControls, syncBgControls } = initAppearanceAccent({
        applyThemeSettings,
        debouncedApplyThemeSettings,
        updateTabColors
    });

    initAppearanceLayoutControls(themeDeps);
    initAppearanceThemeControls({ ...themeDeps, tagSearch: galleryServices.tagSearch });
    initAppearanceDbSync();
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
        setCurrentSort: (value: string) => {
            sortState.value = value;
            setCurrentSort(value);
        }
    };
}
