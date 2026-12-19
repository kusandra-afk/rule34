import { getSafeScreen } from '../state/safeScreenState.js';
/**
 * Settings Modal Component
 */

import { setRangeGradient, extractHexColor, getMaxAllowedColumns } from '../utils.js';
import { initTutorialModal } from './tutorialModal.js?v=1.0.1';
import { openManagedModal, closeManagedModal } from './modalManager.js';
import { fontPresets } from '../theme/themePresets.js';
import { rememberScroll, rememberScrollAt, restoreScroll } from '../scrollState.js?v=2.5.6';
import { getLanguage, applyLanguage } from '../i18n/i18n.js?v=1.0.10';
import { initSettingsTabs } from '../settings/settingsTabs.js?v=2.0.2';
import { initSystemSettings } from '../settings/systemSettings.js?v=1.0.3';
import { initAppearanceSettings } from '../settings/appearanceSettings.js?v=2.0.9';
import { initDemoScroll } from '../settings/demoScroll.js';

export function initSettingsModal(options = {}) {
    const {
        getCurrentSort = () => "new",
        setCurrentSort = () => {},
        applyThemeSettings = () => {},
        debouncedApplyThemeSettings = () => {},
        rebuildExcludedTagsInTagSearch = () => {},
        galleryServices = {}
    } = options;

    let scrollToTopAfterSettings = false;
    const scrollToTopForFloatingSearch = () => {
        const searchContainer = document.getElementById('searchContainer');
        const settingsOpen = document.getElementById('settings-modal')?.classList.contains('open');
        if (settingsOpen) {
            // Настройки блокируют прокрутку документа. Обновляем сохранённую
            // позицию, чтобы закрытие модалки восстановило страницу наверху.
            scrollToTopAfterSettings = true;
            rememberScrollAt('page', 0);
            return;
        }
        if (!searchContainer?.classList.contains('is-floating')) return;
        window.scrollTo({ top: 0, behavior: 'instant' });
    };
    // Заполняется ниже, когда инициализируется разворот живого предпросмотра
    // на весь экран — закрытие самой модалки (крестик/фон/Escape) должно
    // сначала свернуть предпросмотр, иначе он остаётся висеть поверх всего
    // экрана как портальный узел из document.body, а модалка под ним уже
    // закрыта и никак его не достать, кроме как найти его собственный крестик.
    let collapsePreviewFullscreen = () => {};

    const mountLivePreview = () => {
        const previewArea = document.getElementById('settingsPreviewArea');
        if (!previewArea || previewArea.dataset.previewMounted === '1') return;
        const tpl = document.getElementById('settingsPreviewTemplate');
        if (!tpl || !tpl.content) return;
        previewArea.appendChild(tpl.content.cloneNode(true));
        previewArea.dataset.previewMounted = '1';
        tpl.remove();
        applyThemeSettings();
        if (getLanguage() === 'en') {
            applyLanguage(previewArea);
        }
    };

    // Авто-скролл живого предпросмотра: один владелец на окно настроек.
    const demoScroll = initDemoScroll({ mountLivePreview });

    // --- ИНИЦИАЛИЗАЦИЯ НАСТРОЕК (Gear settings modal) ---
    const settingsBtn = document.getElementById('settingsBtn');
    const settingsModal = document.getElementById('settings-modal');
    const settingsCloseBtn = document.getElementById('settings-close-btn');
    
    const settingsSortSelect = document.getElementById('settingsSortSelect');
    const settingsLikesGroup = document.getElementById('settingsLikesGroup');
    const settingsMinLikesInput = document.getElementById('settingsMinLikesInput');
    
    const settingsColumnsGroup = document.getElementById('settingsColumnsGroup');
    
    const settingsHdCheckbox = document.getElementById('settingsHdCheckbox');

    const settingsOnlyGifsCheckbox = document.getElementById('settingsOnlyGifsCheckbox');
    const settingsAutoSlideCheckbox = document.getElementById('settingsAutoSlideCheckbox');
    const settingsAutoVideoSlideCheckbox = document.getElementById('settingsAutoVideoSlideCheckbox');
    const settingsLongImageCheckbox = document.getElementById('settingsLongImageCheckbox');
    const settingsLowPowerCheckbox = document.getElementById('settingsLowPowerCheckbox');
    const settingsPuzzlePerformanceCheckbox = document.getElementById('settingsPuzzlePerformanceCheckbox');
    const settingsPreloadSelect = document.getElementById('settingsPreloadSelect');
    const settingsDeveloperModeCheckbox = document.getElementById('settingsDeveloperModeCheckbox');
    const settingsMinDurationEnabledCheckbox = document.getElementById('settingsMinDurationEnabledCheckbox');
    const settingsMinDurationContainer = document.getElementById('settingsMinDurationContainer');
    const settingsMinDurationInput = document.getElementById('settingsMinDurationInput');
    const durationPresetBtns = document.querySelectorAll('.duration-preset-btn');

    // Вспомогательная функция для обновления кнопок колонок
    function updateColumnsSelectorUI(cols, isCustom) {
        if (!settingsColumnsGroup) return;
        const maxAllowed = getMaxAllowedColumns();
        const buttons = settingsColumnsGroup.querySelectorAll('.col-btn');
        buttons.forEach(btn => {
            const dataCols = btn.getAttribute('data-cols');
            if (dataCols === (cols ? cols.toString() : '1')) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
            const exceedsScreen = parseInt(dataCols, 10) > maxAllowed;
            btn.classList.toggle('col-btn-unavailable', exceedsScreen);
            btn.title = exceedsScreen ? `При такой ширине экрана отображается не больше ${maxAllowed} колонок` : '';
        });

        const numCols = parseInt(cols, 10) || 1;
        const optWarning = document.getElementById('columnsOptWarning');
        const optNote = document.getElementById('columnsOptNote');
        if (optWarning) optWarning.style.display = numCols >= 2 ? 'inline-flex' : 'none';
        if (optNote) optNote.style.display = numCols >= 2 ? 'block' : 'none';
    }

    // Настройки, помеченные бейджем "(Только для ПК)", управляют эффектами
    // наведения мышью — на телефоне/планшете без курсора они просто ничего
    // не делают. Раньше их можно было покрутить и ничего не заметить, что
    // выглядит как будто настройка сломана. body.can-hover — тот же флаг,
    // что main.js использует для CSS :hover/:active по всему сайту (снимается
    // с body при первом touchstart), так что источник истины один и тот же.
    function applyPcOnlyDisabledState() {
        const isPcLike = document.body.classList.contains('can-hover');
        const pcOnlyIds = [
            'settingsHoverSelect',
            'settingsCardGlowInput', 'settingsCardGlowManual',
            'settingsCardTransitionInput', 'settingsCardTransitionManual',
            'settingsTagsOnHoverCheckbox'
        ];
        pcOnlyIds.forEach(id => {
            const el = document.getElementById(id);
            if (el) el.disabled = !isPcLike;
        });

        // Затемняем целиком весь блок настройки, а не только сам ползунок/
        // переключатель — иначе неясно, почему конкретно это поле серое.
        // Кнопку "!" (info-btn) из затемнения исключаем — объяснение, почему
        // настройка недоступна, должно оставаться читаемым и нажимаемым.
        const pcOnlyOptionIds = ['pcOnlyHoverEffectOption', 'pcOnlyGlowOption', 'pcOnlyTransitionOption', 'pcOnlyTagsHoverOption'];
        pcOnlyOptionIds.forEach(id => {
            const optionEl = document.getElementById(id);
            if (optionEl) optionEl.classList.toggle('pc-only-disabled', !isPcLike);
        });
    }

    function updateDurationContainerUI(enabled) {
        if (settingsMinDurationContainer) {
            settingsMinDurationContainer.classList.toggle('settings-control-disabled', !enabled);
        }
    }

    function updateDurationPresetUI(val) {
        document.querySelectorAll('.duration-preset-btn').forEach(btn => {
            const btnVal = parseInt(btn.getAttribute('data-val'), 10);
            btn.classList.toggle('active', btnVal === val);
        });
    }

    function handleDurationChange(val) {
        if (isNaN(val) || val < 0) val = 0;
        if (settingsMinDurationInput) {
            settingsMinDurationInput.value = val;
            setRangeGradient(settingsMinDurationInput);
        }
        localStorage.setItem('r34_min_duration', val.toString());
        updateDurationPresetUI(val);
        
        const gallery = galleryServices.gallery;
        if (gallery && typeof gallery.applyDurationFilter === 'function') {
            gallery.applyDurationFilter();
        }
        if (gallery && typeof gallery.updateCountDisplay === 'function') {
            gallery.updateCountDisplay();
        }
    }

    function updateLikesGroupVisibility() {
        const sortBy = settingsSortSelect ? settingsSortSelect.value : getCurrentSort();
        const combineCheckbox = document.getElementById('settingsCombineRandomLikesCheckbox');
        const combineGroup = document.getElementById('settingsCombineRandomLikesGroup');
        
        if (combineCheckbox) {
            if (sortBy === 'random') {
                combineCheckbox.disabled = false;
                if (combineGroup) {
                    combineGroup.classList.remove('settings-combine-disabled');
                }
            } else {
                combineCheckbox.disabled = true;
                combineCheckbox.checked = false;
                localStorage.setItem('r34_combine_random_likes', 'false');
                if (combineGroup) {
                    // 0.4 на тёмном фоне почти не читается, а строка при этом
                    // остаётся на виду — пользователь видит нечитаемый текст и
                    // не понимает, настройка сломана или просто недоступна.
                    combineGroup.classList.add('settings-combine-disabled');
                }
            }
        }

        const combineEnabled = combineCheckbox ? combineCheckbox.checked : (localStorage.getItem('r34_combine_random_likes') === 'true');
        
        if (settingsLikesGroup) {
            if (sortBy === 'likes' || (sortBy === 'random' && combineEnabled)) {
                settingsLikesGroup.style.display = 'flex';
            } else {
                settingsLikesGroup.style.display = 'none';
            }
        }
    }

    
        // iOS-подобное открытие настроек: запоминаем центр иконки-шестерёнки
        // как точку раскрытия карточки (переменные --gear-x/--gear-y читает
        // search.css: transform-origin у .settings-modal-card) и запускаем
        // прокрутку самой иконки — окно как будто вылетает из шестерёнки.
        const prepareSettingsFlyOut = () => {
            const gearSvg = settingsBtn.querySelector('svg');
            const card = settingsModal.querySelector('.settings-modal-card');
            if (gearSvg && card) {
                const gearRect = gearSvg.getBoundingClientRect();
                const cardRect = card.getBoundingClientRect();
                // Замеряем карточку ДО открытия: она уже в лэйауте
                // (visibility:hidden не снимает раскладку). Важно: закрытая
                // карточка сжата в точку (scale 0.07), и getBoundingClientRect
                // отдаёт УЖЕ уменьшенный прямоугольник — если брать его левый
                // верхний угол, точка вылета уезжает примерно на половину
                // карточки. Поэтому берём её настоящий размер из offsetWidth/
                // offsetHeight (они не зависят от transform) и восстанавливаем
                // угол от центра видимого прямоугольника — он совпадает с
                // центром раскладки.
                const centerX = cardRect.left + cardRect.width / 2;
                const centerY = cardRect.top + cardRect.height / 2;
                if (cardRect.width > 0 && cardRect.height > 0) {
                    const left = centerX - card.offsetWidth / 2;
                    const top = centerY - card.offsetHeight / 2;
                    settingsModal.style.setProperty('--gear-x', Math.round(gearRect.left + gearRect.width / 2 - left) + 'px');
                    settingsModal.style.setProperty('--gear-y', Math.round(gearRect.top + gearRect.height / 2 - top) + 'px');
                }
            }
            // Перезапуск прокрутки без синхронного чтения layout (offsetWidth)
            settingsBtn.classList.remove('gear-spin');
            requestAnimationFrame(() => settingsBtn.classList.add('gear-spin'));
            // Снимаем класс после конца прокрутки (иначе висит до следующего
            // клика). На устройствах без вибрации navigator.vibrate нет —
            // молча пропускаем.
            if (gearSvg) {
                gearSvg.addEventListener('animationend', () => settingsBtn.classList.remove('gear-spin'), { once: true });
            }
            try {
                if (navigator.vibrate) navigator.vibrate(12);
            } catch (e) { /* хаптика опциональна */ }
        };

        // 1. Открытие/закрытие модального окна настроек
        if (settingsBtn && settingsModal) {
            settingsBtn.addEventListener('click', () => {
                rememberScroll('page');
                // Пока открыта модалка, прокрутка страницы под ней блокируется
                // (overflow: hidden + height: 100vh в search.css), из-за чего
                // scrollY обнуляется — позицию запоминаем заранее.
                prepareSettingsFlyOut();
                // Обновляем SafeScreen в настройках
                const safeScreen = getSafeScreen();
                if (safeScreen) {
                    const hkDisp = document.getElementById('safeScreenHotkeyDisplay');
                    if (hkDisp) hkDisp.textContent = safeScreen.formatHotkey();
                    const flList = document.getElementById('safeScreenFileList');
                    if (flList) safeScreen.renderFileListContainer(flList);
                }
    
                // Синхронизируем текущие значения перед показом
                
                // Сортировка
                settingsSortSelect.value = getCurrentSort();
                const savedMin = localStorage.getItem('r34_min_likes');
                settingsMinLikesInput.value = savedMin !== null ? savedMin : '0';
    
                // Совместить случайный поиск с лайками
                const settingsCombineRandomLikesCheckbox = document.getElementById('settingsCombineRandomLikesCheckbox');
                if (settingsCombineRandomLikesCheckbox) {
                    settingsCombineRandomLikesCheckbox.checked = localStorage.getItem('r34_combine_random_likes') === 'true';
                }
    
                // Продвинутая настройка: минимальная длительность видео
                const settingsMinDurationEnabledCheckbox = document.getElementById('settingsMinDurationEnabledCheckbox');
                const settingsMinDurationContainer = document.getElementById('settingsMinDurationContainer');
                const settingsMinDurationInput = document.getElementById('settingsMinDurationInput');
                
                const isDurationEnabled = localStorage.getItem('r34_min_duration_enabled') === 'true';
                if (settingsMinDurationEnabledCheckbox) {
                    settingsMinDurationEnabledCheckbox.checked = isDurationEnabled;
                }
                if (typeof updateDurationContainerUI === 'function') {
                    updateDurationContainerUI(isDurationEnabled);
                }
                if (settingsMinDurationInput) {
                    const savedDuration = localStorage.getItem('r34_min_duration');
                    const val = (savedDuration !== null && !isNaN(parseInt(savedDuration, 10)) && parseInt(savedDuration, 10) > 0) ? parseInt(savedDuration, 10) : 30;
                    settingsMinDurationInput.value = val;
                    if (savedDuration === null || isNaN(parseInt(savedDuration, 10)) || parseInt(savedDuration, 10) <= 0) {
                        localStorage.setItem('r34_min_duration', val.toString());
                    }
                    if (typeof updateDurationPresetUI === 'function') {
                        updateDurationPresetUI(val);
                    }
                }
    
                updateLikesGroupVisibility();
                applyPcOnlyDisabledState();

                // Колонки
                const savedCols = localStorage.getItem('r34_gallery_cols') || '1';
                const savedIsCustom = localStorage.getItem('r34_gallery_is_custom') === 'true';
                updateColumnsSelectorUI(savedCols, savedIsCustom);
                
                // HD качество фото — только синхронизация галочки. Сам обработчик
                // change навешан один раз ниже (секция "HD Checkbox"), а не здесь:
                // раньше он дублировался при каждом открытии настроек и копил
                // слушатели.
                settingsHdCheckbox.checked = localStorage.getItem('r34_hd_enabled') === 'true';
                
                if (settingsOnlyGifsCheckbox) {
                    settingsOnlyGifsCheckbox.checked = localStorage.getItem('r34_only_gifs') === 'true';
                }
                settingsAutoSlideCheckbox.checked = localStorage.getItem('r34_auto_slide') !== 'false';
                if (settingsAutoVideoSlideCheckbox) {
                    settingsAutoVideoSlideCheckbox.checked = localStorage.getItem('r34_auto_video_slide') !== 'false';
                }
                settingsLongImageCheckbox.checked = localStorage.getItem('r34_long_image_protection') !== 'false';
                if (settingsLowPowerCheckbox) {
                    settingsLowPowerCheckbox.checked = localStorage.getItem('r34_low_power_mode') === 'true';
                }
                if (settingsPuzzlePerformanceCheckbox) {
                    settingsPuzzlePerformanceCheckbox.checked = localStorage.getItem('r34_puzzle_perf_mode') === 'true';
                }
                
                // Save Data — только синхронизация галочки. Обработчик change
                // навешан один раз ниже (секция "Save Data Checkbox").
                const settingsSaveDataCheckbox = document.getElementById('settingsSaveDataCheckbox');
                if (settingsSaveDataCheckbox) {
                    settingsSaveDataCheckbox.checked = localStorage.getItem('r34_save_data') === 'true';
                }
                if (settingsPreloadSelect) {
                    settingsPreloadSelect.value = localStorage.getItem('r34_preload_mode') || 'near';
                }
                const settingsScrollModeSelect = document.getElementById('settingsScrollModeSelect');
                if (settingsScrollModeSelect) {
                    settingsScrollModeSelect.value = localStorage.getItem('r34_scroll_mode') || 'infinite';
                }
                if (settingsDeveloperModeCheckbox) {
                    settingsDeveloperModeCheckbox.checked = localStorage.getItem('r34_dev_mode') === 'true';
                }
    
    
                // Turso sync settings
                const settingsTursoSyncCheckbox = document.getElementById('settingsTursoSyncCheckbox');
                const settingsTursoUrl = document.getElementById('settingsTursoUrl');
                const settingsTursoToken = document.getElementById('settingsTursoToken');
                
                if (settingsTursoSyncCheckbox) {
                    settingsTursoSyncCheckbox.checked = localStorage.getItem('r34_turso_sync_enabled') === 'true';
                }
                if (settingsTursoUrl) {
                    settingsTursoUrl.value = localStorage.getItem('r34_turso_url') || '';
                }
                if (settingsTursoToken) {
                    settingsTursoToken.value = localStorage.getItem('r34_turso_token') || '';
                }
    
                // При каждом открытии сбрасываем поиск, сворачиваем мобильное превью и активируем первую категорию
                if (typeof resetSettingsSearch === 'function') {
                    resetSettingsSearch();
                }
                if (typeof setMobilePreviewExpanded === 'function') {
                    setMobilePreviewExpanded(false);
                }
                const firstTabBtn = document.getElementById('settings-tab-search') || document.querySelector('.settings-tab-btn');
                if (firstTabBtn && typeof activateSettingsTab === 'function') {
                    activateSettingsTab(firstTabBtn, false);
                }
    
                // Синхронизация продвинутых настроек
                // 1. Акцентный цвет (кружки + пикер + ручное поле разом)
                syncAccentControls();
    
                // 2. Фон интерфейса
                syncBgControls();
    
                // 3. Скругление углов
                const settingsRadiusInput = document.getElementById('settingsRadiusInput');
                const settingsRadiusValue = document.getElementById('settingsRadiusValue');
                const settingsRadiusManual = document.getElementById('settingsRadiusManual');
                const r = localStorage.getItem('r34_media_radius') || '20';
                if (settingsRadiusInput && settingsRadiusValue) {
                    settingsRadiusInput.value = r;
                    settingsRadiusValue.textContent = r + 'px';
                    setRangeGradient(settingsRadiusInput);
                }
                if (settingsRadiusManual) {
                    settingsRadiusManual.value = r;
                }
    
                // 4. Промежуток
                const settingsGapInput = document.getElementById('settingsGapInput');
                const settingsGapValue = document.getElementById('settingsGapValue');
                const settingsGapManual = document.getElementById('settingsGapManual');
                const g = localStorage.getItem('r34_media_gap') || '24';
                if (settingsGapInput && settingsGapValue) {
                    settingsGapInput.value = g;
                    settingsGapValue.textContent = g + 'px';
                    setRangeGradient(settingsGapInput);
                }
                if (settingsGapManual) {
                    settingsGapManual.value = g;
                }
    
                // 5. Минимальная ширина колонки
                const settingsColWidthInput = document.getElementById('settingsColWidthInput');
                const settingsColWidthValue = document.getElementById('settingsColWidthValue');
                const settingsColWidthManual = document.getElementById('settingsColWidthManual');
                const w = localStorage.getItem('r34_col_width') || '300';
                if (settingsColWidthInput && settingsColWidthValue) {
                    settingsColWidthInput.value = w;
                    settingsColWidthValue.textContent = w + 'px';
                    setRangeGradient(settingsColWidthInput);
                }
                if (settingsColWidthManual) {
                    settingsColWidthManual.value = w;
                }
    
                // Принудительные размеры
                const settingsForcedWidth = document.getElementById('settingsForcedWidth');
                const settingsForcedHeight = document.getElementById('settingsForcedHeight');
                if (settingsForcedWidth) {
                    settingsForcedWidth.value = localStorage.getItem('r34_forced_width') || '';
                }
                if (settingsForcedHeight) {
                    settingsForcedHeight.value = localStorage.getItem('r34_forced_height') || '';
                }
    
                // 6. Эффект наведения
                const settingsHoverSelect = document.getElementById('settingsHoverSelect');
                if (settingsHoverSelect) {
                    settingsHoverSelect.value = localStorage.getItem('r34_hover_style') || 'glow';
                }
    
                // Поведение клика по тегу
                const settingsTagClickBehaviorSelect = document.getElementById('settingsTagClickBehaviorSelect');
                if (settingsTagClickBehaviorSelect) {
                    settingsTagClickBehaviorSelect.value = localStorage.getItem('r34_tag_click_behavior') || 'default';
                }
    
                // 7. Шрифт
                const settingsFontSelect = document.getElementById('settingsFontSelect');
                const settingsFontManual = document.getElementById('settingsFontManual');
                const currentFont = localStorage.getItem('r34_font_style') || 'sans';
                if (settingsFontSelect) {
                    if (fontPresets[currentFont]) {
                        settingsFontSelect.value = currentFont;
                    } else {
                        settingsFontSelect.value = 'sans';
                    }
                }
                if (settingsFontManual) {
                    settingsFontManual.value = currentFont;
                }
    
                const settingsAutoSlideInterval = document.getElementById('settingsAutoSlideInterval');
                if (settingsAutoSlideInterval) {
                    settingsAutoSlideInterval.value = localStorage.getItem('r34_auto_slide_interval') || '5';
                }
    
                // API Settings
                const apiLimit = localStorage.getItem('r34_api_limit') || '40';
                const settingsApiLimitInput = document.getElementById('settingsApiLimitInput');
                const settingsApiLimitManual = document.getElementById('settingsApiLimitManual');
                const settingsApiLimitValue = document.getElementById('settingsApiLimitValue');
                if (settingsApiLimitInput) {
                    settingsApiLimitInput.value = apiLimit;
                    setRangeGradient(settingsApiLimitInput);
                }
                if (settingsApiLimitManual) settingsApiLimitManual.value = apiLimit;
                if (settingsApiLimitValue) settingsApiLimitValue.textContent = apiLimit;
    
                const apiTimeout = localStorage.getItem('r34_api_timeout') || '15';
                const settingsApiTimeoutInput = document.getElementById('settingsApiTimeoutInput');
                const settingsApiTimeoutManual = document.getElementById('settingsApiTimeoutManual');
                const settingsApiTimeoutValue = document.getElementById('settingsApiTimeoutValue');
                if (settingsApiTimeoutInput) {
                    settingsApiTimeoutInput.value = apiTimeout;
                    setRangeGradient(settingsApiTimeoutInput);
                }
                if (settingsApiTimeoutManual) settingsApiTimeoutManual.value = apiTimeout;
                if (settingsApiTimeoutValue) settingsApiTimeoutValue.textContent = apiTimeout + 'с';
    
                const apiRetries = localStorage.getItem('r34_api_retries') || '3';
                const settingsApiRetriesInput = document.getElementById('settingsApiRetriesInput');
                const settingsApiRetriesManual = document.getElementById('settingsApiRetriesManual');
                const settingsApiRetriesValue = document.getElementById('settingsApiRetriesValue');
                if (settingsApiRetriesInput) {
                    settingsApiRetriesInput.value = apiRetries;
                    setRangeGradient(settingsApiRetriesInput);
                }
                if (settingsApiRetriesManual) settingsApiRetriesManual.value = apiRetries;
                if (settingsApiRetriesValue) settingsApiRetriesValue.textContent = apiRetries;
    
                const apiRetryDelay = localStorage.getItem('r34_api_retry_delay') || '2';
                const settingsApiRetryDelayInput = document.getElementById('settingsApiRetryDelayInput');
                const settingsApiRetryDelayManual = document.getElementById('settingsApiRetryDelayManual');
                const settingsApiRetryDelayValue = document.getElementById('settingsApiRetryDelayValue');
                if (settingsApiRetryDelayInput) {
                    settingsApiRetryDelayInput.value = apiRetryDelay;
                    setRangeGradient(settingsApiRetryDelayInput);
                }
                if (settingsApiRetryDelayManual) settingsApiRetryDelayManual.value = apiRetryDelay;
                if (settingsApiRetryDelayValue) settingsApiRetryDelayValue.textContent = apiRetryDelay + 'с';
    
                const cardTagsDisplay = localStorage.getItem('r34_card_tags_display') || 'true';
                const settingsCardTagsCheckbox = document.getElementById('settingsCardTagsCheckbox');
                if (settingsCardTagsCheckbox) {
                    settingsCardTagsCheckbox.checked = cardTagsDisplay === 'true';
                }
    
                const baseFontSize = localStorage.getItem('r34_base_font_size') || '16';
                const settingsBaseFontInput = document.getElementById('settingsBaseFontInput');
                const settingsBaseFontManual = document.getElementById('settingsBaseFontManual');
                const settingsBaseFontValue = document.getElementById('settingsBaseFontValue');
                if (settingsBaseFontInput) {
                    settingsBaseFontInput.value = baseFontSize;
                    setRangeGradient(settingsBaseFontInput);
                }
                if (settingsBaseFontManual) settingsBaseFontManual.value = baseFontSize;
                if (settingsBaseFontValue) settingsBaseFontValue.textContent = baseFontSize + 'px';
    
                const scrollbarWidth = localStorage.getItem('r34_scrollbar_width') || '8';
                const settingsScrollbarWidthInput = document.getElementById('settingsScrollbarWidthInput');
                const settingsScrollbarWidthManual = document.getElementById('settingsScrollbarWidthManual');
                const settingsScrollbarWidthValue = document.getElementById('settingsScrollbarWidthValue');
                if (settingsScrollbarWidthInput) {
                    settingsScrollbarWidthInput.value = scrollbarWidth;
                    setRangeGradient(settingsScrollbarWidthInput);
                }
                if (settingsScrollbarWidthManual) settingsScrollbarWidthManual.value = scrollbarWidth;
                if (settingsScrollbarWidthValue) settingsScrollbarWidthValue.textContent = scrollbarWidth + 'px';
    
                const scrollbarThumbColor = localStorage.getItem('r34_scrollbar_thumb_color') || 'rgba(255, 255, 255, 0.16)';
                const settingsScrollbarColorPicker = document.getElementById('settingsScrollbarColorPicker');
                const settingsScrollbarColorManual = document.getElementById('settingsScrollbarColorManual');
                if (settingsScrollbarColorPicker) {
                    settingsScrollbarColorPicker.value = extractHexColor(scrollbarThumbColor);
                }
                if (settingsScrollbarColorManual) {
                    settingsScrollbarColorManual.value = scrollbarThumbColor;
                }
    
                const videoLoop = localStorage.getItem('r34_video_loop') !== 'false';
                const settingsVideoLoopCheckbox = document.getElementById('settingsVideoLoopCheckbox');
                if (settingsVideoLoopCheckbox) {
                    settingsVideoLoopCheckbox.checked = videoLoop;
                }
    
                const defaultVolume = localStorage.getItem('r34_default_volume') || '50';
                const settingsDefaultVolumeInput = document.getElementById('settingsDefaultVolumeInput');
                const settingsDefaultVolumeManual = document.getElementById('settingsDefaultVolumeManual');
                const settingsDefaultVolumeValue = document.getElementById('settingsDefaultVolumeValue');
                if (settingsDefaultVolumeInput) {
                    settingsDefaultVolumeInput.value = defaultVolume;
                    setRangeGradient(settingsDefaultVolumeInput);
                }
                if (settingsDefaultVolumeManual) settingsDefaultVolumeManual.value = defaultVolume;
                if (settingsDefaultVolumeValue) settingsDefaultVolumeValue.textContent = defaultVolume + '%';
    
                // Custom Logo Text load
                const customLogoInput = document.getElementById('settingsCustomLogoInput');
                if (customLogoInput) {
                    customLogoInput.value = localStorage.getItem('r34_custom_logo_text') || '';
                }
    
                // Card Border Width load
                const cardBorderWidthVal = localStorage.getItem('r34_card_border_width') || '1';
                const settingsCardBorderWidthInput = document.getElementById('settingsCardBorderWidthInput');
                const settingsCardBorderWidthManual = document.getElementById('settingsCardBorderWidthManual');
                const settingsCardBorderWidthValue = document.getElementById('settingsCardBorderWidthValue');
                if (settingsCardBorderWidthInput) {
                    settingsCardBorderWidthInput.value = cardBorderWidthVal;
                    setRangeGradient(settingsCardBorderWidthInput);
                }
                if (settingsCardBorderWidthManual) settingsCardBorderWidthManual.value = cardBorderWidthVal;
                if (settingsCardBorderWidthValue) settingsCardBorderWidthValue.textContent = cardBorderWidthVal + 'px';
    
                // Card Border Color load
                const cardBorderColorVal = localStorage.getItem('r34_card_border_color') || 'var(--glass-border)';
                const settingsCardBorderColorPicker = document.getElementById('settingsCardBorderColorPicker');
                const settingsCardBorderColorManual = document.getElementById('settingsCardBorderColorManual');
                if (settingsCardBorderColorPicker) {
                    settingsCardBorderColorPicker.value = extractHexColor(cardBorderColorVal);
                }
                if (settingsCardBorderColorManual) settingsCardBorderColorManual.value = cardBorderColorVal;
    
                // Card Transition Speed load
                const cardTransitionVal = localStorage.getItem('r34_card_transition_speed') || '300';
                const settingsCardTransitionInput = document.getElementById('settingsCardTransitionInput');
                const settingsCardTransitionManual = document.getElementById('settingsCardTransitionManual');
                const settingsCardTransitionValue = document.getElementById('settingsCardTransitionValue');
                if (settingsCardTransitionInput) {
                    settingsCardTransitionInput.value = cardTransitionVal;
                    setRangeGradient(settingsCardTransitionInput);
                }
                if (settingsCardTransitionManual) settingsCardTransitionManual.value = cardTransitionVal;
                if (settingsCardTransitionValue) settingsCardTransitionValue.textContent = cardTransitionVal + 'ms';
    
                // Glow intensity load
                const glowIntensityVal = localStorage.getItem('r34_card_glow_intensity') || '45';
                const settingsCardGlowInput = document.getElementById('settingsCardGlowInput');
                const settingsCardGlowManual = document.getElementById('settingsCardGlowManual');
                const settingsCardGlowValue = document.getElementById('settingsCardGlowValue');
                if (settingsCardGlowInput) {
                    settingsCardGlowInput.value = glowIntensityVal;
                    setRangeGradient(settingsCardGlowInput);
                }
                if (settingsCardGlowManual) settingsCardGlowManual.value = glowIntensityVal;
                if (settingsCardGlowValue) settingsCardGlowValue.textContent = glowIntensityVal + '%';
    
                // Tag size load
                const tagSizeVal = localStorage.getItem('r34_tag_size') || '11';
                const settingsTagSizeInput = document.getElementById('settingsTagSizeInput');
                const settingsTagSizeManual = document.getElementById('settingsTagSizeManual');
                const settingsTagSizeValue = document.getElementById('settingsTagSizeValue');
                if (settingsTagSizeInput) {
                    settingsTagSizeInput.value = tagSizeVal;
                    setRangeGradient(settingsTagSizeInput);
                }
                if (settingsTagSizeManual) settingsTagSizeManual.value = tagSizeVal;
                if (settingsTagSizeValue) settingsTagSizeValue.textContent = tagSizeVal + 'px';
    
                // Tags only on hover checkbox load
                const settingsTagsOnHoverCheckbox = document.getElementById('settingsTagsOnHoverCheckbox');
                if (settingsTagsOnHoverCheckbox) {
                    settingsTagsOnHoverCheckbox.checked = localStorage.getItem('r34_tags_only_on_hover') === 'true';
                }
    
                // Header Style select load
                const settingsHeaderStyleSelect = document.getElementById('settingsHeaderStyleSelect');
                if (settingsHeaderStyleSelect) {
                    settingsHeaderStyleSelect.value = localStorage.getItem('r34_header_style') || 'glass';
                }

                // Header scroll behavior load
                const settingsHeaderBehaviorSelect = document.getElementById('settingsHeaderBehaviorSelect');
                if (settingsHeaderBehaviorSelect) {
                    settingsHeaderBehaviorSelect.value = localStorage.getItem('r34_header_behavior') || 'smart';
                }
                const settingsHeaderRevealSelect = document.getElementById('settingsHeaderRevealSelect');
                if (settingsHeaderRevealSelect) {
                    settingsHeaderRevealSelect.value = localStorage.getItem('r34_header_reveal_threshold') || 'auto';
                }
                const settingsHeaderTouchOnlyCheckbox = document.getElementById('settingsHeaderTouchOnlyCheckbox');
                if (settingsHeaderTouchOnlyCheckbox) {
                    settingsHeaderTouchOnlyCheckbox.checked = localStorage.getItem('r34_header_touch_only') !== 'false';
                }
                const settingsHeaderTwoStepCheckbox = document.getElementById('settingsHeaderTwoStepCheckbox');
                if (settingsHeaderTwoStepCheckbox) {
                    settingsHeaderTwoStepCheckbox.checked = localStorage.getItem('r34_header_two_step') === 'true';
                }
    
                const triggerFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

                const openModal = () => {
                    settingsModal.classList.add('open');

                    openManagedModal({
                        element: settingsModal,
                        focusContainer: settingsModal.querySelector('.settings-modal-card') || settingsModal,
                        onClose: closeSettingsModal,
                        initialFocus: settingsCloseBtn,
                        restoreFocusTo: triggerFocus
                    });
                };

                if (window.innerWidth <= 768) {
                    requestAnimationFrame(openModal);
                } else {
                    requestAnimationFrame(() => requestAnimationFrame(openModal));
                }
            });
        }
    
        // Единая точка закрытия: снять блокировку прокрутки и вернуть страницу
        // туда, где она была до открытия настроек (см. scrollState.js).
        const closeSettingsModal = () => {
            if (!settingsModal || !settingsModal.classList.contains('open')) return;
            collapsePreviewFullscreen();
            settingsModal.classList.remove('open');
            demoScroll.stopDemoScroll();
            closeManagedModal(settingsModal);
            if (scrollToTopAfterSettings) rememberScrollAt('page', 0);
            restoreScroll('page');
            if (scrollToTopAfterSettings) {
                requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'instant' }));
            }
            scrollToTopAfterSettings = false;
        };

        if (settingsCloseBtn && settingsModal) {
            settingsCloseBtn.addEventListener('click', () => {
                closeSettingsModal();
            });

            // Закрытие при клике по фону
            settingsModal.addEventListener('click', (e) => {
                if (e.target === settingsModal) {
                    closeSettingsModal();
                }
            });
        }
    
        // --- МОДАЛЬНОЕ ОКНО ИНСТРУКТАЖА (Tutorial Modal) ---
        initTutorialModal();
    
        const settingsTabs = initSettingsTabs({
            mountLivePreview,
            stopDemoScroll: demoScroll.stopDemoScroll,
            stopDemoScrollImpl: demoScroll.stopDemoScroll,
            updateLikesGroupVisibility
        });
        const {
            activateSettingsTab,
            resetSettingsSearch,
            setMobilePreviewExpanded,
            updateTabColors
        } = settingsTabs;

        const appearanceSettings = initAppearanceSettings({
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
            stopDemoScrollImpl: demoScroll.stopDemoScroll,
            updateTabColors,
            galleryServices
        });
        collapsePreviewFullscreen = appearanceSettings.collapsePreviewFullscreen;
        const { syncAccentControls, syncBgControls } = appearanceSettings;

    initSystemSettings({
        getTagSearch: () => galleryServices.tagSearch,
        getGalleryController: () => galleryServices.galleryController
    });

}
