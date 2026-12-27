import { useEffect, useRef, useState } from 'react';
import type { AppMode } from '../shared/types/index';
import { initI18n } from '../shared/i18n/i18n';
import { useI18n } from '../shared/i18n/useI18n';
import { initServerSync } from '../shared/services/serverSync';
import { initSafeScreen } from '../features/safeScreen/initSafeScreen';
import { applyThemeSettings, debouncedApplyThemeSettings } from '../shared/theme/themeManager';
import { initEffects } from '../shared/effects/ripple';
import { initBackgroundPause } from '../shared/utils/backgroundPause';
import { initMobileNavigation } from '../features/navigation/mobileNavigation';
import { initBackHandler } from '../features/navigation/backHandler';
import { initInteractionEnhancements } from '../features/navigation/interactionEnhancements';
import { initRangeGradients } from '../features/navigation/rangeGradients';
import { initGalleryRuntime } from './galleryRuntime';
import { initSettingsRuntime } from '../features/settings/settingsRuntime';
import { ensureDevPanel, getDevPanel, initDevPanel } from '../features/devtools/devPanelLoader';
import { initFestive } from '../features/festive/festiveLoader';
import { initTutorialModal } from '../modals/tutorialModal';
import { initWhatsNewModal } from '../modals/whatsNewModal';
import { openGameChoiceModal, setGameServices, startGuessGame, startPuzzleGame } from '../features/games/gameLaunchers';
import { TutorialModalView } from '../modals/TutorialModalView';
import { WhatsNewModalView } from '../modals/WhatsNewModalView';
import { ConfirmModalView } from '../modals/ConfirmModalView';
import { SettingsModalView } from '../features/settings/modal/SettingsModalView';
import { getFailedInits, safeCall, safeInit } from '../shared/utils/safeInit';
import { showToast } from '../shared/utils/toast';

/**
 * Основная оболочка приложения Rule34 Gallery.
 * Повторяет DOM-структуру, классы, ID и поведение R34/index.html 1-в-1.
 */
export function App() {
  const { t } = useI18n();
  const [mode, setMode] = useState<AppMode>('gallery');
  const tagInputRef = useRef<HTMLInputElement>(null);
  const arrowButtonRef = useRef<HTMLButtonElement>(null);
  const tagModeToggleRef = useRef<HTMLButtonElement>(null);
  const activeTagsRef = useRef<HTMLDivElement>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);
  const resultsCountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const noopMutationObserver: MutationObserver = {
      observe: () => {},
      disconnect: () => {},
      takeRecords: () => [],
    };
    const noopMobileNavigation: ReturnType<typeof initMobileNavigation> = {
      observer: noopMutationObserver,
      syncFromTabs: () => {},
      destroy: () => {},
    };
    const noopTutorial: ReturnType<typeof initTutorialModal> = {
      showTutorial: () => {},
      closeTutorial: () => {},
      destroy: () => {},
    };
    const noopWhatsNew: ReturnType<typeof initWhatsNewModal> = {
      showWhatsNew: () => false,
      closeWhatsNew: () => {},
      destroy: () => {},
    };

    const failedInitLabels: Record<string, string> = {
      initI18n: 'Язык интерфейса',
      initBackgroundPause: 'Пауза в фоне',
      initServerSync: 'Синхронизация с сервером',
      applyThemeSettings: 'Настройки оформления',
      initSafeScreen: 'Безопасный экран',
      initRangeGradients: 'Ползунки диапазона',
      initEffects: 'Эффекты интерфейса',
      initInteractionEnhancements: 'Улучшения взаимодействия',
      initMobileNavigation: 'Мобильная навигация',
      initBackHandler: 'Кнопка «Назад»',
      initTutorialModal: 'Обучение',
      initWhatsNewModal: 'Окно новых функций',
      initFestive: 'Новогоднее оформление',
      initGalleryRuntime: 'Галерея',
      initSettingsRuntime: 'Настройки',
      'initGalleryRuntime.destroy': 'Очистка галереи',
      'initInteractionEnhancements.cleanup': 'Очистка взаимодействий',
      'initBackHandler.cleanup': 'Очистка кнопки «Назад»',
      'initMobileNavigation.destroy': 'Очистка мобильной навигации',
      'initTutorialModal.destroy': 'Очистка обучения',
      'initWhatsNewModal.destroy': 'Очистка окна новых функций',
      'initFestive.cleanup': 'Очистка новогоднего оформления',
    };

    const i18nInit = safeInit('initI18n', () => initI18n(), Promise.resolve('en' as const));
    localStorage.removeItem('r34_viewed_posts');
    if (
      localStorage.getItem('r34_only_gifs') === 'true' &&
      localStorage.getItem('r34_min_duration_enabled') === 'true'
    ) {
      localStorage.setItem('r34_min_duration_enabled', 'false');
    }

    safeInit('initBackgroundPause', () => initBackgroundPause(), undefined);
    safeInit('initServerSync', () => initServerSync(), undefined);
    safeInit('applyThemeSettings', () => applyThemeSettings(), undefined);
    const safeScreen = safeInit('initSafeScreen', () => initSafeScreen(), null);
    safeInit('initRangeGradients', () => initRangeGradients(), undefined);
    safeInit('initEffects', () => initEffects(), undefined);

    const cleanupInteractions = safeInit('initInteractionEnhancements', () => initInteractionEnhancements(), () => {});
    const mobileNav = safeInit('initMobileNavigation', () => initMobileNavigation({
      openGameChoiceModal,
      startPuzzleGame,
      startGuessGame,
    }), noopMobileNavigation);
    const cleanupBackHandler = safeInit('initBackHandler', () => initBackHandler(), () => {});
    const tutorial = safeInit('initTutorialModal', () => initTutorialModal(), noopTutorial);
    const whatsNew = safeInit('initWhatsNewModal', () => initWhatsNewModal(), noopWhatsNew);
    const cleanupFestive = safeInit('initFestive', () => initFestive(), () => {});

    const runtime = safeInit('initGalleryRuntime', () => initGalleryRuntime({
      safeScreen,
      onModeChange: (nextMode) => setMode(nextMode),
      getDevPanel,
      initDevPanel,
      startPuzzleGame,
      startGuessGame,
      setGameServices,
    }), null);

    if (runtime) {
      safeInit('initSettingsRuntime', () => initSettingsRuntime({
        getCurrentSort: runtime.getCurrentSort,
        setCurrentSort: runtime.setCurrentSort,
        applyThemeSettings,
        debouncedApplyThemeSettings,
        rebuildExcludedTagsInTagSearch: runtime.rebuildExcludedTags,
        galleryServices: {
          gallery: runtime.gallery,
          galleryController: runtime.galleryController,
          tagSearch: runtime.tagSearch,
          getDevPanel,
          ensureDevPanel,
        },
      }), null);
    } else {
      console.error('[R34] init skipped: initSettingsRuntime requires initGalleryRuntime');
    }

    void i18nInit.finally(() => {
      const failedInits = getFailedInits();
      if (failedInits.length > 0) {
        const names = failedInits
          .map((name) => {
            const label = failedInitLabels[name];
            return label ? t(label) : name;
          })
          .join(', ');
        showToast(t('Часть функций не загрузилась: {names}', { names }), 'warning');
      }
    }).catch(() => {});

    window.r34WhatsNew = (payload) => {
      if (payload && typeof payload.notes === 'string') {
        whatsNew.showWhatsNew(payload.notes, payload.version);
      }
    };

    return () => {
      safeCall('initGalleryRuntime.destroy', () => runtime?.destroy());
      safeCall('initInteractionEnhancements.cleanup', cleanupInteractions);
      safeCall('initBackHandler.cleanup', cleanupBackHandler);
      safeCall('initMobileNavigation.destroy', () => mobileNav.destroy());
      safeCall('initTutorialModal.destroy', () => tutorial.destroy());
      safeCall('initWhatsNewModal.destroy', () => whatsNew.destroy());
      safeCall('initFestive.cleanup', cleanupFestive);
    };
  }, []);

  return (
    <>
      <div className="app-mode-tabs">
        <button
          id="modeGalleryBtn"
          type="button"
          className={`app-mode-btn${mode === 'gallery' ? ' active' : ''}`}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="3" y="3" width="7" height="7" />
            <rect x="14" y="3" width="7" height="7" />
            <rect x="14" y="14" width="7" height="7" />
            <rect x="3" y="14" width="7" height="7" />
          </svg>
          {t('Галерея')}
        </button>

        <button
          id="modeProfileBtn"
          type="button"
          className={`app-mode-btn${mode === 'profile' ? ' active' : ''}`}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
          </svg>
          {t('Избранное')}
        </button>

        <button
          id="openGamesBtn"
          type="button"
          className="app-mode-btn"
          title={t('Игры')}
          aria-label={t('Игры')}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M6.68 5h10.64a4 4 0 0 1 3.978 3.59c.006.051.01.101.017.151.081.674.685 5.713.685 7.259a3 3 0 0 1-3 3c-1 0-1.5-.5-2-1l-1.414-1.414A2 2 0 0 1 14.172 16H9.828a2 2 0 0 1-1.414.586L7 18c-.5.5-1 1-2 1a3 3 0 0 1-3-3c0-1.546.604-6.585.685-7.259.007-.05.011-.1.017-.151A4 4 0 0 1 6.68 5Z" />
            <line x1="6" y1="12" x2="10" y2="12" />
            <line x1="8" y1="10" x2="8" y2="14" />
            <circle cx="15" cy="13" r="1" fill="currentColor" stroke="none" />
            <circle cx="18" cy="11" r="1" fill="currentColor" stroke="none" />
          </svg>
          {t('Игры')}
        </button>

        <button
          id="settingsBtn"
          type="button"
          className="app-mode-btn app-mode-btn--icon"
          title={t('Настройки')}
          aria-label={t('Настройки')}
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.24-.438.613-.431.992a6.759 6.759 0 010 .255c-.007.378.138.75.43.99l1.005.828c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.02-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.992a6.932 6.932 0 010-.255c.007-.378-.138-.75-.43-.99l-1.004-.828a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.087.22-.128.332-.183.582-.495.644-.869l.214-1.281z" />
            <path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </button>
      </div>

      <h1 title={t('(Нажми 5 раз)')}>Rule34 Gallery</h1>

      <div className="search-container" id="searchContainer">
        <div className="r34-search-block" id="searchBlock">
          <div className="r34-search-block-body" id="searchBlockBody">
            <div className="active-tags" id="activeTags" ref={activeTagsRef} />
            <div className="r34-search-row">
              <button
                id="tagModeToggle"
                ref={tagModeToggleRef}
                className="r34-tag-mode-btn"
                type="button"
                title={t('Режим добавления тегов')}
                aria-pressed="false"
                aria-label={t('Переключить режим тегов: включение/исключение')}
              >
                <svg
                  className="tag-mode-icon-plus"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
                <svg
                  className="tag-mode-icon-minus r34-hidden"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
              </button>
              <input
                id="tagInput"
                ref={tagInputRef}
                className="r34-search-input"
                placeholder={t('Поиск по тегам...')}
                type="text"
                autoComplete="off"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded="false"
                aria-controls="suggestions"
                aria-label={t('Поиск по тегам')}
              />
              <button
                id="arrowButton"
                ref={arrowButtonRef}
                className="r34-search-arrow-btn"
                type="button"
                title={t('Поиск')}
                aria-label={t('Поиск')}
              >
                <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="11" cy="11" r="8" stroke="#fff" strokeWidth="2" fill="none" />
                  <line x1="17" y1="17" x2="22" y2="22" stroke="#fff" strokeWidth="2" />
                </svg>
              </button>
              <button
                id="searchFiltersBtn"
                className="r34-search-arrow-btn r34-search-filters-btn"
                type="button"
                title={t('Показать фильтры')}
                aria-label={t('Показать фильтры')}
              >
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                </svg>
              </button>
              <div
                className="suggestions-container"
                id="suggestions"
                ref={suggestionsRef}
                role="listbox"
                aria-label={t('Подсказки тегов')}
              />
            </div>
          </div>
        </div>

        <div className="r34-mini-bar" id="searchMiniBarWrap">
          <button
            className="r34-search-mini"
            id="searchMiniBar"
            type="button"
            aria-label={t('Показать панель поиска')}
            title={t('Показать поиск')}
          >
            <svg
              className="r34-search-mini-icon"
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="17" y1="17" x2="22" y2="22" />
            </svg>
            <span className="r34-search-mini-text" id="searchMiniText">
              {t('Поиск')}
            </span>
            <span className="r34-search-mini-tags" id="searchMiniTags" />
          </button>
          <div className="r34-mini-actions" id="miniActions" aria-label={t('Быстрый доступ')} />
        </div>
      </div>

      <div className="r34-results-count-bar">
        <div className="r34-results-count" id="r34ResultsCount" ref={resultsCountRef} />
      </div>

      <div id="r34-dev-panel" className="r34-dev-panel" hidden />

      <div className="loader" id="loader" />
      <div id="results" className={mode === 'profile' ? 'r34-hidden' : undefined} />
      <div id="profile-results" className={mode === 'profile' ? undefined : 'r34-hidden'} />
      <div className="loader pagination-loader r34-hidden" id="pagination-loader" />
      <div id="pagination-container" className="r34-pagination r34-hidden" />

      <div id="end-of-results" className="end-of-results-block">
        <div className="end-of-results-icon">
          <svg
            viewBox="0 0 24 24"
            width="28"
            height="28"
            fill="none"
            stroke="url(#pinkOrangeGrad)"
            strokeWidth="2.5"
          >
            <defs>
              <linearGradient id="pinkOrangeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#ff3b6b" />
                <stop offset="100%" stopColor="#ff8a00" />
              </linearGradient>
            </defs>
            <path
              d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </svg>
        </div>
        <div className="end-of-results-title">Вы дошли до конца</div>
        <div className="end-of-results-subtitle">
          Вы просмотрели все доступные публикации по этому запросу
        </div>
      </div>

      <SettingsModalView />
      <TutorialModalView />
      <WhatsNewModalView />
      <ConfirmModalView />

      <p id="error" className="error" />

      <nav className="mobile-bottom-nav" aria-label={t('Мобильная навигация')}>
        <button
          className={`mobile-nav-item${mode === 'gallery' ? ' active' : ''}`}
          id="mobileNavGallery"
          type="button"
          title={t('Галерея')}
          aria-label={t('Галерея')}
        >
          <svg viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="7" height="7" />
            <rect x="14" y="3" width="7" height="7" />
            <rect x="14" y="14" width="7" height="7" />
            <rect x="3" y="14" width="7" height="7" />
          </svg>
          <span>{t('Галерея')}</span>
        </button>
        <button
          className={`mobile-nav-item${mode === 'profile' ? ' active' : ''}`}
          id="mobileNavFavorites"
          type="button"
          title={t('Избранное')}
          aria-label={t('Избранное')}
        >
          <svg viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
          </svg>
          <span>{t('Избранное')}</span>
        </button>
        <button
          className="mobile-nav-item"
          id="mobileNavGames"
          type="button"
          title={t('Игры')}
          aria-label={t('Игры')}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M6.68 5h10.64a4 4 0 0 1 3.978 3.59c.006.051.01.101.017.151.081.674.685 5.713.685 7.259a3 3 0 0 1-3 3c-1 0-1.5-.5-2-1l-1.414-1.414A2 2 0 0 1 14.172 16H9.828a2 2 0 0 1-1.414.586L7 18c-.5.5-1 1-2 1a3 3 0 0 1-3-3c0-1.546.604-6.585.685-7.259.007-.05.011-.1.017-.151A4 4 0 0 1 6.68 5Z" />
            <line x1="6" y1="12" x2="10" y2="12" />
            <line x1="8" y1="10" x2="8" y2="14" />
            <circle cx="15" cy="13" r="1" fill="currentColor" stroke="none" />
            <circle cx="18" cy="11" r="1" fill="currentColor" stroke="none" />
          </svg>
          <span>{t('Игры')}</span>
        </button>
        <button
          className="mobile-nav-item"
          id="mobileNavSettings"
          type="button"
          title={t('Настройки')}
          aria-label={t('Настройки')}
        >
          <svg viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.24-.438.613-.431.992a6.759 6.759 0 010 .255c-.007.378.138.75.43.99l1.005.828c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.02-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.992a6.932 6.932 0 010-.255c.007-.378-.138-.75-.43-.99l-1.004-.828a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.087.22-.128.332-.183.582-.495.644-.869l.214-1.281z" />
            <path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          <span>{t('Настройки')}</span>
        </button>
      </nav>

      <button id="scrollToTopBtn" type="button" className="scroll-to-top-btn" title={t('Наверх')}>
        <svg
          viewBox="0 0 24 24"
          width="24"
          height="24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <line x1="12" y1="19" x2="12" y2="5" />
          <polyline points="5 12 12 5 19 12" />
        </svg>
      </button>
    </>
  );
}
