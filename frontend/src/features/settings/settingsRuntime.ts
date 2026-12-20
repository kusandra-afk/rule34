import { ApiSettingsManager } from './apiSettings';
import { initSettingsModal, type SettingsGalleryServices } from '../../modals/settingsModal';
import { initAppUpdate } from './appUpdate';
import { initLanguageSettings } from './languageSettings';
import { initR34SelectDropdowns } from '../search/customDropdown';

export interface SettingsRuntimeOptions {
    getCurrentSort: () => string;
    setCurrentSort: (sort: string) => void;
    applyThemeSettings: () => void;
    debouncedApplyThemeSettings: () => void;
    rebuildExcludedTagsInTagSearch?: () => void;
    galleryServices: SettingsGalleryServices;
}

export function initSettingsRuntime({
    getCurrentSort,
    setCurrentSort,
    applyThemeSettings,
    debouncedApplyThemeSettings,
    rebuildExcludedTagsInTagSearch,
    galleryServices
}: SettingsRuntimeOptions): ApiSettingsManager {
    const apiSettingsManager = new ApiSettingsManager();
    apiSettingsManager.init();

    initSettingsModal({
        getCurrentSort,
        setCurrentSort,
        applyThemeSettings,
        debouncedApplyThemeSettings,
        rebuildExcludedTagsInTagSearch,
        galleryServices
    });

    initAppUpdate();
    initLanguageSettings();
    initR34SelectDropdowns();

    return apiSettingsManager;
}
