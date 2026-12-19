import { applyThemeSettings, debouncedApplyThemeSettings, applyAdaptiveText } from './theme/themeManager.js?v=2.0.1';
import { colorPresets, bgPresets, hoverPresets, fontPresets, getContrastYIQ, getBgLuminance, getAccentGlow, getAccentAlt } from './theme/themePresets.js';
import { initServerSync } from './init/initServerSync.js';
import { initSafeScreen } from './init/initSafeScreen.js';
import { initEffects } from './effects/ripple.js';
import { initI18n } from './i18n/i18n.js?v=1.0.10';
import { initBackgroundPause } from './backgroundPause.js?v=2.5.7';
import { openGameChoiceModal, startPuzzleGame } from './features/gameLaunchers.js';
import { initMobileNavigation } from './features/mobileNavigation.js';
import { initInteractionEnhancements } from './features/interactionEnhancements.js';
import { initRangeGradients } from './features/rangeGradients.js';
import { ensureExpertStylesEditor, getExpertStylesEditor } from './features/expertStylesEditor.js?v=1.0.1';
import { initSettingsRuntime } from './features/settingsRuntime.js?v=1.0.13';
import { initGalleryRuntime } from './features/galleryRuntime.js?v=1.0.20';
import { getDevPanel, ensureDevPanel } from './features/devPanel.js';

// Язык интерфейса: берём сохранённый выбор (в браузере или на сервере)
// и, если это английский, переводим страницу до отрисовки контента.
initI18n();
localStorage.removeItem('r34_viewed_posts');
// «Только GIF» и фильтр длительности взаимоисключающие: если обе галочки
// остались включёнными с прошлой версии, отключаем фильтр длительности.
if (localStorage.getItem('r34_only_gifs') === 'true'
    && localStorage.getItem('r34_min_duration_enabled') === 'true') {
    localStorage.setItem('r34_min_duration_enabled', 'false');
}

// Галерея под полноэкранными окнами (игра, лобби, настройки, библиотека)
// перестаёт догружать страницы и крутить видео — см. backgroundPause.js.
initBackgroundPause();

// Initialize server sync before DOM ready
initServerSync();

// Apply theme settings on load
applyThemeSettings();

document.addEventListener('DOMContentLoaded', () => {
    // 1. Инициализация SafeScreen
    const safeScreen = initSafeScreen();

    const galleryRuntime = initGalleryRuntime({ safeScreen });
    safeScreen.bindGallery(galleryRuntime.gallery);

    // 13. Экспертный редактор CSS переменных (ленивая загрузка при открытии расширенных настроек)
    const toggleExpertBtn = document.getElementById('toggleExpertBtn');
    if (toggleExpertBtn) {
        const preloadExpertOnFirstClick = () => {
            if (getExpertStylesEditor()) {
                toggleExpertBtn.removeEventListener('click', preloadExpertOnFirstClick);
                return;
            }
            ensureExpertStylesEditor(true);
        };
        toggleExpertBtn.addEventListener('click', preloadExpertOnFirstClick);
    }

    // 15-17. Settings runtime
    initSettingsRuntime({
        getCurrentSort: galleryRuntime.getCurrentSort,
        setCurrentSort: galleryRuntime.setCurrentSort,
        applyThemeSettings: () => applyThemeSettings(),
        debouncedApplyThemeSettings: () => debouncedApplyThemeSettings(),
        rebuildExcludedTagsInTagSearch: galleryRuntime.rebuildExcludedTags,
        galleryServices: {
            gallery: galleryRuntime.gallery,
            galleryController: galleryRuntime.galleryController,
            tagSearch: galleryRuntime.tagSearch,
            getDevPanel,
            ensureDevPanel
        }
    });

    // 18. Инициализация всех градиентов range слайдеров
    initRangeGradients();

    // 19. Эффекты: ripple, scroll-to-top, smooth entrance
    initEffects();

    // 21. Мобильная нижняя навигация — синхронизация с табами режимов
    initMobileNavigation({ openGameChoiceModal, startPuzzleGame });

    // 22. Кнопка "Наверх" и capability для hover/touch
    initInteractionEnhancements();
});
