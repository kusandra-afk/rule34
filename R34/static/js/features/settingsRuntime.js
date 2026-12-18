import { ApiSettingsManager } from '../settings/apiSettings.js';
import { initSettingsModal } from '../modals/settingsModal.js?v=2.7.12';
import { initAppUpdate } from '../settings/appUpdate.js?v=1.0.3';
import { initLanguageSettings } from '../settings/languageSettings.js?v=2.0.8';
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
