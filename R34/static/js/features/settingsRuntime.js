import { ApiSettingsManager } from '../settings/apiSettings.js';
import { initSettingsModal } from '../modals/settingsModal.js?v=2.7.8';
import { initAppUpdate } from '../settings/appUpdate.js';
import { initLanguageSettings } from '../settings/languageSettings.js?v=2.0.7';
import { initR34SelectDropdowns } from '../components/customDropdown.js';

export function initSettingsRuntime({
    getCurrentSort,
    setCurrentSort,
    applyThemeSettings,
    debouncedApplyThemeSettings,
    rebuildExcludedTagsInTagSearch
}) {
    const apiSettingsManager = new ApiSettingsManager();
    apiSettingsManager.init();

    initSettingsModal({
        getCurrentSort,
        setCurrentSort,
        applyThemeSettings,
        debouncedApplyThemeSettings,
        rebuildExcludedTagsInTagSearch
    });

    initAppUpdate();
    initLanguageSettings();
    initR34SelectDropdowns();

    return apiSettingsManager;
}
