import { ApiSettingsManager } from '../settings/apiSettings.js';
import { initSettingsModal } from '../modals/settingsModal.js?v=2.7.19';
import { initAppUpdate } from '../settings/appUpdate.js?v=1.0.3';
import { initLanguageSettings } from '../settings/languageSettings.js?v=2.0.9';
import { initR34SelectDropdowns } from '../components/customDropdown.js';

export function initSettingsRuntime({
    getCurrentSort,
    setCurrentSort,
    applyThemeSettings,
    debouncedApplyThemeSettings,
    rebuildExcludedTagsInTagSearch,
    galleryServices
}) {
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
