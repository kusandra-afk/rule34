import { SETTINGS_OPENED_EVENT } from '../../../shared/events';
import { getSafeScreen } from '../../../shared/state/safeScreenState';
/**
 * Settings Modal Component
 */

import { setRangeGradient, extractHexColor, getMaxAllowedColumns } from '../../../shared/utils/utils';
import { initTutorialModal } from '../../../modals/tutorialModal';
import { openManagedModal, closeManagedModal } from '../../../modals/modalManager';
import { getDefaultGalleryColumns } from '../../../shared/config/galleryDefaults';
import { fontPresets } from '../../../shared/theme/themePresets';
import { rememberScroll, rememberScrollAt, restoreScroll } from '../../../shared/utils/scrollState';
import { getLanguage, applyLanguage } from '../../../shared/i18n/i18n';
import { initSettingsTabs } from '../settingsTabs';
import { initSystemSettings } from '../systemSettings';
import { initAppearanceSettings, type AppearanceGalleryServices } from '../appearanceSettings';
import { initDemoScroll } from '../demoScroll';
import { applyDbSyncFieldsDisabled, applyDbSyncProviderHints } from '../appearance/appearanceDbSync';
import type { BackupGalleryControllerLike, BackupTagSearchLike } from '../backupSettings';

export type SettingsGalleryServices = AppearanceGalleryServices & {
    tagSearch?: (AppearanceGalleryServices['tagSearch'] & BackupTagSearchLike) | null;
    galleryController?: (AppearanceGalleryServices['galleryController'] & BackupGalleryControllerLike) | null;
};

export interface SettingsModalOptions {
    getCurrentSort?: () => string;
    setCurrentSort?: (sort: string) => void;
    applyThemeSettings?: () => void;
    debouncedApplyThemeSettings?: () => void;
    rebuildExcludedTagsInTagSearch?: () => void;
    galleryServices?: SettingsGalleryServices;
    bindTutorial?: boolean;
}

export function initSettingsModal(options: SettingsModalOptions = {}): void {
    const {
        getCurrentSort = () => 'new',
        setCurrentSort = () => {},
        applyThemeSettings = () => {},
        debouncedApplyThemeSettings = () => {},
        galleryServices = {},
        bindTutorial = false
    } = options;

    let scrollToTopAfterSettings = false;
    const scrollToTopForFloatingSearch = (): void => {
        const searchContainer = document.getElementById('searchContainer');
        const settingsOpen = document.getElementById('settings-modal')?.classList.contains('open');
        if (settingsOpen) {
            scrollToTopAfterSettings = true;
            rememberScrollAt('page', 0);
            return;
        }
        if (!searchContainer?.classList.contains('is-floating')) return;
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    };

    let collapsePreviewFullscreen = (): void => {};
    let resetSettingsSearch: (() => void) | undefined;
    let setMobilePreviewExpanded: ((expanded: boolean) => void) | undefined;
    let activateSettingsTab: ((btn: HTMLElement | null, moveFocus?: boolean) => void) | undefined;
    let syncAccentControls: ((value?: string) => void) | undefined;
    let syncBgControls: ((value?: string) => void) | undefined;

    const mountLivePreview = (): void => {
        const previewArea = document.getElementById('settingsPreviewArea');
        if (!previewArea || previewArea.dataset.previewMounted === '1') return;
        const tpl = document.getElementById('settingsPreviewTemplate') as HTMLTemplateElement | null;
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
    const settingsCloseBtn = document.getElementById('settings-close-btn') as HTMLElement | null;

    const settingsSortSelect = document.getElementById('settingsSortSelect') as HTMLSelectElement | null;
    const settingsLikesGroup = document.getElementById('settingsLikesGroup');
    const settingsMinLikesInput = document.getElementById('settingsMinLikesInput') as HTMLInputElement | null;

    const settingsColumnsGroup = document.getElementById('settingsColumnsGroup');

    const settingsHdCheckbox = document.getElementById('settingsHdCheckbox') as HTMLInputElement | null;
    const settingsOnlyGifsCheckbox = document.getElementById('settingsOnlyGifsCheckbox') as HTMLInputElement | null;
    const settingsAutoSlideCheckbox = document.getElementById('settingsAutoSlideCheckbox') as HTMLInputElement | null;
    const settingsAutoVideoSlideCheckbox = document.getElementById('settingsAutoVideoSlideCheckbox') as HTMLInputElement | null;
    const settingsLongImageCheckbox = document.getElementById('settingsLongImageCheckbox') as HTMLInputElement | null;
    const settingsLowPowerCheckbox = document.getElementById('settingsLowPowerCheckbox') as HTMLInputElement | null;
    const settingsPuzzlePerformanceCheckbox = document.getElementById('settingsPuzzlePerformanceCheckbox') as HTMLInputElement | null;
    const settingsPreloadSelect = document.getElementById('settingsPreloadSelect') as HTMLSelectElement | null;
    const settingsDeveloperModeCheckbox = document.getElementById('settingsDeveloperModeCheckbox') as HTMLInputElement | null;
    const settingsMinDurationContainer = document.getElementById('settingsMinDurationContainer');
    const settingsMinDurationInput = document.getElementById('settingsMinDurationInput') as HTMLInputElement | null;

    // Вспомогательная функция для обновления кнопок колонок
    function updateColumnsSelectorUI(cols: string | number, _isCustom: boolean): void {
        if (!settingsColumnsGroup) return;
        const maxAllowed = getMaxAllowedColumns();
        const buttons = settingsColumnsGroup.querySelectorAll<HTMLElement>('.col-btn');
        buttons.forEach((btn) => {
            const dataCols = btn.getAttribute('data-cols') || '';
            if (dataCols === (cols ? cols.toString() : '1')) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
            const exceedsScreen = parseInt(dataCols, 10) > maxAllowed;
            btn.classList.toggle('col-btn-unavailable', exceedsScreen);
            btn.title = exceedsScreen ? `При такой ширине экрана отображается не больше ${maxAllowed} колонок` : '';
        });

        const numCols = parseInt(String(cols), 10) || 1;
        const optWarning = document.getElementById('columnsOptWarning');
        const optNote = document.getElementById('columnsOptNote');
        if (optWarning) optWarning.style.display = numCols >= 2 ? 'inline-flex' : 'none';
        if (optNote) optNote.style.display = numCols >= 2 ? 'block' : 'none';
    }

    function applyPcOnlyDisabledState(): void {
        const isPcLike = document.body.classList.contains('can-hover');
        const pcOnlyIds = [
            'settingsHoverSelect',
            'settingsCardGlowInput',
            'settingsCardGlowManual',
            'settingsCardTransitionInput',
            'settingsCardTransitionManual',
            'settingsTagsOnHoverCheckbox'
        ];
        pcOnlyIds.forEach((id) => {
            const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null;
            if (el) el.disabled = !isPcLike;
        });

        const pcOnlyOptionIds = [
            'pcOnlyHoverEffectOption',
            'pcOnlyGlowOption',
            'pcOnlyTransitionOption',
            'pcOnlyTagsHoverOption'
        ];
        pcOnlyOptionIds.forEach((id) => {
            const optionEl = document.getElementById(id);
            if (optionEl) optionEl.classList.toggle('pc-only-disabled', !isPcLike);
        });
    }

    function updateDurationContainerUI(_enabled: boolean): void {
        if (settingsMinDurationContainer) {
            settingsMinDurationContainer.classList.remove('settings-control-disabled', 'is-inactive');
        }
    }

    function updateDurationPresetUI(val: number): void {
        document.querySelectorAll<HTMLElement>('.duration-preset-btn').forEach((btn) => {
            const btnVal = parseInt(btn.getAttribute('data-val') || '0', 10);
            btn.classList.toggle('active', btnVal === val);
        });
    }

    function handleDurationChange(val: number): void {
        if (isNaN(val) || val < 0) val = 0;
        if (val > 3600) val = 3600;
        if (settingsMinDurationInput) {
            settingsMinDurationInput.value = String(val);
            setRangeGradient(settingsMinDurationInput);
        }
        localStorage.setItem('r34_min_duration', val.toString());
        updateDurationPresetUI(val);

        if (localStorage.getItem('r34_min_duration_enabled') === 'true') {
            const gallery = galleryServices.gallery;
            if (gallery && typeof gallery.applyDurationFilter === 'function') {
                gallery.applyDurationFilter();
            }
            if (gallery && typeof gallery.updateCountDisplay === 'function') {
                gallery.updateCountDisplay();
            }
        }
    }

    function updateLikesGroupVisibility(): void {
        const sortBy = settingsSortSelect ? settingsSortSelect.value : getCurrentSort();
        const combineCheckbox = document.getElementById('settingsCombineRandomLikesCheckbox') as HTMLInputElement | null;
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
                    combineGroup.classList.add('settings-combine-disabled');
                }
            }
        }

        const combineEnabled = combineCheckbox
            ? combineCheckbox.checked
            : localStorage.getItem('r34_combine_random_likes') === 'true';

        if (settingsLikesGroup) {
            if (sortBy === 'likes' || (sortBy === 'random' && combineEnabled)) {
                settingsLikesGroup.style.display = 'flex';
            } else {
                settingsLikesGroup.style.display = 'none';
            }
        }
    }

    const prepareSettingsFlyOut = (): void => {
        if (!settingsBtn || !settingsModal) return;
        const gearSvg = settingsBtn.querySelector('svg');
        const card = settingsModal.querySelector<HTMLElement>('.settings-modal-card');
        if (gearSvg && card) {
            const gearRect = gearSvg.getBoundingClientRect();
            const cardRect = card.getBoundingClientRect();
            const centerX = cardRect.left + cardRect.width / 2;
            const centerY = cardRect.top + cardRect.height / 2;
            if (cardRect.width > 0 && cardRect.height > 0) {
                const left = centerX - card.offsetWidth / 2;
                const top = centerY - card.offsetHeight / 2;
                settingsModal.style.setProperty('--gear-x', Math.round(gearRect.left + gearRect.width / 2 - left) + 'px');
                settingsModal.style.setProperty('--gear-y', Math.round(gearRect.top + gearRect.height / 2 - top) + 'px');
            }
        }
        settingsBtn.classList.remove('gear-spin');
        requestAnimationFrame(() => settingsBtn.classList.add('gear-spin'));
        if (gearSvg) {
            gearSvg.addEventListener('animationend', () => settingsBtn.classList.remove('gear-spin'), { once: true });
        }
        try {
            if (navigator.vibrate) navigator.vibrate(12);
        } catch {
            /* хаптика опциональна */
        }
    };

    const closeSettingsModal = (): void => {
        if (!settingsModal || !settingsModal.classList.contains('open')) return;
        collapsePreviewFullscreen();
        settingsModal.classList.remove('open');
        demoScroll.stopDemoScroll();
        closeManagedModal(settingsModal);
        if (scrollToTopAfterSettings) rememberScrollAt('page', 0);
        restoreScroll('page');
        if (scrollToTopAfterSettings) {
            requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }));
        }
        scrollToTopAfterSettings = false;
    };

    // 1. Открытие/закрытие модального окна настроек
    if (settingsBtn && settingsModal) {
        settingsBtn.addEventListener('click', () => {
            rememberScroll('page');
            prepareSettingsFlyOut();

            const safeScreen = getSafeScreen<{
                isActive: boolean;
                formatHotkey?: () => string;
                renderFileListContainer?: (el: HTMLElement) => void;
            }>();
            if (safeScreen) {
                const hkDisp = document.getElementById('safeScreenHotkeyDisplay');
                if (hkDisp && typeof safeScreen.formatHotkey === 'function') {
                    hkDisp.textContent = safeScreen.formatHotkey();
                }
                const flList = document.getElementById('safeScreenFileList');
                if (flList && typeof safeScreen.renderFileListContainer === 'function') {
                    safeScreen.renderFileListContainer(flList);
                }
            }

            // Сортировка
            if (settingsSortSelect) settingsSortSelect.value = getCurrentSort();
            const savedMin = localStorage.getItem('r34_min_likes');
            if (settingsMinLikesInput) settingsMinLikesInput.value = savedMin !== null ? savedMin : '0';

            const settingsCombineRandomLikesCheckbox = document.getElementById(
                'settingsCombineRandomLikesCheckbox'
            ) as HTMLInputElement | null;
            if (settingsCombineRandomLikesCheckbox) {
                settingsCombineRandomLikesCheckbox.checked = localStorage.getItem('r34_combine_random_likes') === 'true';
            }

            const settingsMinDurationEnabledCheckbox = document.getElementById(
                'settingsMinDurationEnabledCheckbox'
            ) as HTMLInputElement | null;
            const isDurationEnabled = localStorage.getItem('r34_min_duration_enabled') === 'true';
            if (settingsMinDurationEnabledCheckbox) {
                settingsMinDurationEnabledCheckbox.checked = isDurationEnabled;
            }
            updateDurationContainerUI(isDurationEnabled);
            if (settingsMinDurationInput) {
                const savedDuration = localStorage.getItem('r34_min_duration');
                const parsed = savedDuration !== null ? parseInt(savedDuration, 10) : NaN;
                const val = !isNaN(parsed) && parsed > 0 ? parsed : 30;
                settingsMinDurationInput.value = String(val);
                if (savedDuration === null || isNaN(parsed) || parsed <= 0) {
                    localStorage.setItem('r34_min_duration', val.toString());
                }
                updateDurationPresetUI(val);
            }

            updateLikesGroupVisibility();
            applyPcOnlyDisabledState();

            const savedCols = localStorage.getItem('r34_gallery_cols') || String(getDefaultGalleryColumns());
            const savedIsCustom = localStorage.getItem('r34_gallery_is_custom') === 'true';
            updateColumnsSelectorUI(savedCols, savedIsCustom);

            if (settingsHdCheckbox) settingsHdCheckbox.checked = localStorage.getItem('r34_hd_enabled') === 'true';
            if (settingsOnlyGifsCheckbox) {
                settingsOnlyGifsCheckbox.checked = localStorage.getItem('r34_only_gifs') === 'true';
            }
            if (settingsAutoSlideCheckbox) {
                settingsAutoSlideCheckbox.checked = localStorage.getItem('r34_auto_slide') !== 'false';
            }
            if (settingsAutoVideoSlideCheckbox) {
                settingsAutoVideoSlideCheckbox.checked = localStorage.getItem('r34_auto_video_slide') !== 'false';
            }
            if (settingsLongImageCheckbox) {
                settingsLongImageCheckbox.checked = localStorage.getItem('r34_long_image_protection') !== 'false';
            }
            if (settingsLowPowerCheckbox) {
                settingsLowPowerCheckbox.checked = localStorage.getItem('r34_low_power_mode') === 'true';
            }
            document.dispatchEvent(new CustomEvent(SETTINGS_OPENED_EVENT));
            if (settingsPuzzlePerformanceCheckbox) {
                settingsPuzzlePerformanceCheckbox.checked = localStorage.getItem('r34_puzzle_perf_mode') === 'true';
            }

            const settingsSaveDataCheckbox = document.getElementById('settingsSaveDataCheckbox') as HTMLInputElement | null;
            if (settingsSaveDataCheckbox) {
                settingsSaveDataCheckbox.checked = localStorage.getItem('r34_save_data') === 'true';
            }
            if (settingsPreloadSelect) {
                settingsPreloadSelect.value = localStorage.getItem('r34_preload_mode') || 'near';
            }
            const settingsScrollModeSelect = document.getElementById('settingsScrollModeSelect') as HTMLSelectElement | null;
            if (settingsScrollModeSelect) {
                settingsScrollModeSelect.value = localStorage.getItem('r34_scroll_mode') || 'infinite';
            }
            if (settingsDeveloperModeCheckbox) {
                settingsDeveloperModeCheckbox.checked = localStorage.getItem('r34_dev_mode') === 'true';
            }

            // External DB sync settings (libSQL / sqld / custom REST)
            const settingsDbSyncCheckbox = document.getElementById('settingsDbSyncCheckbox') as HTMLInputElement | null;
            const settingsDbProvider = document.getElementById('settingsDbProvider') as HTMLSelectElement | null;
            const settingsDbUrl = document.getElementById('settingsDbUrl') as HTMLInputElement | null;
            const settingsDbToken = document.getElementById('settingsDbToken') as HTMLInputElement | null;
            const rawDbEnabled =
                localStorage.getItem('r34_db_sync_enabled') ??
                localStorage.getItem('r34_turso_sync_enabled');
            const dbEnabled = rawDbEnabled === 'true';
            const dbProvider =
                localStorage.getItem('r34_db_provider') === 'custom_rest' ? 'custom_rest' : 'libsql';
            if (settingsDbSyncCheckbox) {
                settingsDbSyncCheckbox.checked = dbEnabled;
            }
            if (settingsDbProvider) {
                settingsDbProvider.value = dbProvider;
            }
            applyDbSyncFieldsDisabled(dbEnabled);
            applyDbSyncProviderHints(dbProvider);
            if (settingsDbUrl) {
                settingsDbUrl.value =
                    localStorage.getItem('r34_db_url') ??
                    localStorage.getItem('r34_turso_url') ??
                    '';
            }
            if (settingsDbToken) {
                settingsDbToken.value =
                    localStorage.getItem('r34_db_token') ??
                    localStorage.getItem('r34_turso_token') ??
                    '';
            }

            resetSettingsSearch?.();
            setMobilePreviewExpanded?.(false);
            const firstTabBtn =
                document.getElementById('settings-tab-search') ||
                document.querySelector<HTMLElement>('.settings-tab-btn');
            if (firstTabBtn) {
                activateSettingsTab?.(firstTabBtn, false);
            }

            syncAccentControls?.();
            syncBgControls?.();

            const syncRangeGroup = (
                inputId: string,
                manualId: string,
                valueId: string,
                val: string,
                suffix: string
            ): void => {
                const inputEl = document.getElementById(inputId) as HTMLInputElement | null;
                const manualEl = document.getElementById(manualId) as HTMLInputElement | null;
                const valueEl = document.getElementById(valueId);
                if (inputEl) {
                    inputEl.value = val;
                    setRangeGradient(inputEl);
                }
                if (manualEl) manualEl.value = val;
                if (valueEl) valueEl.textContent = val + suffix;
            };

            syncRangeGroup(
                'settingsRadiusInput',
                'settingsRadiusManual',
                'settingsRadiusValue',
                localStorage.getItem('r34_media_radius') || '20',
                'px'
            );
            syncRangeGroup(
                'settingsGapInput',
                'settingsGapManual',
                'settingsGapValue',
                localStorage.getItem('r34_media_gap') || '24',
                'px'
            );
            syncRangeGroup(
                'settingsColWidthInput',
                'settingsColWidthManual',
                'settingsColWidthValue',
                localStorage.getItem('r34_col_width') || '300',
                'px'
            );

            const settingsForcedWidth = document.getElementById('settingsForcedWidth') as HTMLInputElement | null;
            const settingsForcedHeight = document.getElementById('settingsForcedHeight') as HTMLInputElement | null;
            if (settingsForcedWidth) settingsForcedWidth.value = localStorage.getItem('r34_forced_width') || '';
            if (settingsForcedHeight) settingsForcedHeight.value = localStorage.getItem('r34_forced_height') || '';

            const settingsHoverSelect = document.getElementById('settingsHoverSelect') as HTMLSelectElement | null;
            if (settingsHoverSelect) settingsHoverSelect.value = localStorage.getItem('r34_hover_style') || 'glow';

            const settingsTagClickBehaviorSelect = document.getElementById(
                'settingsTagClickBehaviorSelect'
            ) as HTMLSelectElement | null;
            if (settingsTagClickBehaviorSelect) {
                settingsTagClickBehaviorSelect.value = localStorage.getItem('r34_tag_click_behavior') || 'default';
            }

            const settingsFontSelect = document.getElementById('settingsFontSelect') as HTMLSelectElement | null;
            const settingsFontManual = document.getElementById('settingsFontManual') as HTMLInputElement | null;
            const currentFont = localStorage.getItem('r34_font_style') || 'sans';
            if (settingsFontSelect) {
                settingsFontSelect.value = fontPresets[currentFont] ? currentFont : 'sans';
            }
            if (settingsFontManual) settingsFontManual.value = currentFont;

            const settingsAutoSlideInterval = document.getElementById(
                'settingsAutoSlideInterval'
            ) as HTMLInputElement | null;
            if (settingsAutoSlideInterval) {
                settingsAutoSlideInterval.value = localStorage.getItem('r34_auto_slide_interval') || '5';
            }

            // API Settings
            syncRangeGroup(
                'settingsApiLimitInput',
                'settingsApiLimitManual',
                'settingsApiLimitValue',
                localStorage.getItem('r34_api_limit') || '40',
                ''
            );
            syncRangeGroup(
                'settingsApiTimeoutInput',
                'settingsApiTimeoutManual',
                'settingsApiTimeoutValue',
                localStorage.getItem('r34_api_timeout') || '15',
                'с'
            );
            syncRangeGroup(
                'settingsApiRetriesInput',
                'settingsApiRetriesManual',
                'settingsApiRetriesValue',
                localStorage.getItem('r34_api_retries') || '3',
                ''
            );
            syncRangeGroup(
                'settingsApiRetryDelayInput',
                'settingsApiRetryDelayManual',
                'settingsApiRetryDelayValue',
                localStorage.getItem('r34_api_retry_delay') || '2',
                'с'
            );

            const settingsCardTagsCheckbox = document.getElementById(
                'settingsCardTagsCheckbox'
            ) as HTMLInputElement | null;
            if (settingsCardTagsCheckbox) {
                settingsCardTagsCheckbox.checked = (localStorage.getItem('r34_card_tags_display') || 'true') === 'true';
            }

            syncRangeGroup(
                'settingsBaseFontInput',
                'settingsBaseFontManual',
                'settingsBaseFontValue',
                localStorage.getItem('r34_base_font_size') || '16',
                'px'
            );
            syncRangeGroup(
                'settingsScrollbarWidthInput',
                'settingsScrollbarWidthManual',
                'settingsScrollbarWidthValue',
                localStorage.getItem('r34_scrollbar_width') || '0',
                'px'
            );

            const scrollbarThumbColor =
                localStorage.getItem('r34_scrollbar_thumb_color') || 'rgba(255, 255, 255, 0.16)';
            const settingsScrollbarColorPicker = document.getElementById(
                'settingsScrollbarColorPicker'
            ) as HTMLInputElement | null;
            const settingsScrollbarColorManual = document.getElementById(
                'settingsScrollbarColorManual'
            ) as HTMLInputElement | null;
            if (settingsScrollbarColorPicker) settingsScrollbarColorPicker.value = extractHexColor(scrollbarThumbColor);
            if (settingsScrollbarColorManual) settingsScrollbarColorManual.value = scrollbarThumbColor;

            const settingsVideoLoopCheckbox = document.getElementById(
                'settingsVideoLoopCheckbox'
            ) as HTMLInputElement | null;
            if (settingsVideoLoopCheckbox) {
                settingsVideoLoopCheckbox.checked = localStorage.getItem('r34_video_loop') !== 'false';
            }

            syncRangeGroup(
                'settingsDefaultVolumeInput',
                'settingsDefaultVolumeManual',
                'settingsDefaultVolumeValue',
                localStorage.getItem('r34_default_volume') || '50',
                '%'
            );

            const customLogoInput = document.getElementById('settingsCustomLogoInput') as HTMLInputElement | null;
            if (customLogoInput) customLogoInput.value = localStorage.getItem('r34_custom_logo_text') || '';

            syncRangeGroup(
                'settingsCardBorderWidthInput',
                'settingsCardBorderWidthManual',
                'settingsCardBorderWidthValue',
                localStorage.getItem('r34_card_border_width') || '1',
                'px'
            );

            const cardBorderColorVal = localStorage.getItem('r34_card_border_color') || 'var(--glass-border)';
            const settingsCardBorderColorPicker = document.getElementById(
                'settingsCardBorderColorPicker'
            ) as HTMLInputElement | null;
            const settingsCardBorderColorManual = document.getElementById(
                'settingsCardBorderColorManual'
            ) as HTMLInputElement | null;
            if (settingsCardBorderColorPicker) {
                settingsCardBorderColorPicker.value = extractHexColor(cardBorderColorVal);
            }
            if (settingsCardBorderColorManual) settingsCardBorderColorManual.value = cardBorderColorVal;

            syncRangeGroup(
                'settingsCardTransitionInput',
                'settingsCardTransitionManual',
                'settingsCardTransitionValue',
                localStorage.getItem('r34_card_transition_speed') || '300',
                'ms'
            );
            syncRangeGroup(
                'settingsCardGlowInput',
                'settingsCardGlowManual',
                'settingsCardGlowValue',
                localStorage.getItem('r34_card_glow_intensity') || '45',
                '%'
            );
            syncRangeGroup(
                'settingsTagSizeInput',
                'settingsTagSizeManual',
                'settingsTagSizeValue',
                localStorage.getItem('r34_tag_size') || '11',
                'px'
            );

            const settingsTagsOnHoverCheckbox = document.getElementById(
                'settingsTagsOnHoverCheckbox'
            ) as HTMLInputElement | null;
            if (settingsTagsOnHoverCheckbox) {
                settingsTagsOnHoverCheckbox.checked = localStorage.getItem('r34_tags_only_on_hover') === 'true';
            }

            const settingsHeaderStyleSelect = document.getElementById(
                'settingsHeaderStyleSelect'
            ) as HTMLSelectElement | null;
            if (settingsHeaderStyleSelect) {
                settingsHeaderStyleSelect.value = localStorage.getItem('r34_header_style') || 'glass';
            }

            const settingsHeaderBehaviorSelect = document.getElementById(
                'settingsHeaderBehaviorSelect'
            ) as HTMLSelectElement | null;
            if (settingsHeaderBehaviorSelect) {
                settingsHeaderBehaviorSelect.value = localStorage.getItem('r34_header_behavior') || 'smart';
            }
            const settingsHeaderRevealSelect = document.getElementById(
                'settingsHeaderRevealSelect'
            ) as HTMLSelectElement | null;
            if (settingsHeaderRevealSelect) {
                settingsHeaderRevealSelect.value = localStorage.getItem('r34_header_reveal_threshold') || 'auto';
            }
            const settingsHeaderTouchOnlyCheckbox = document.getElementById(
                'settingsHeaderTouchOnlyCheckbox'
            ) as HTMLInputElement | null;
            if (settingsHeaderTouchOnlyCheckbox) {
                settingsHeaderTouchOnlyCheckbox.checked = localStorage.getItem('r34_header_touch_only') !== 'false';
            }
            const settingsHeaderTwoStepCheckbox = document.getElementById(
                'settingsHeaderTwoStepCheckbox'
            ) as HTMLInputElement | null;
            if (settingsHeaderTwoStepCheckbox) {
                settingsHeaderTwoStepCheckbox.checked = localStorage.getItem('r34_header_two_step') === 'true';
            }

            const triggerFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

            const openModal = (): void => {
                settingsModal.classList.add('open');

                openManagedModal({
                    element: settingsModal,
                    focusContainer: settingsModal.querySelector<HTMLElement>('.settings-modal-card') || settingsModal,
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

    if (settingsCloseBtn && settingsModal) {
        settingsCloseBtn.addEventListener('click', () => {
            closeSettingsModal();
        });

        settingsModal.addEventListener('click', (e) => {
            if (e.target === settingsModal) {
                closeSettingsModal();
            }
        });
    }

    // In React App.tsx initTutorialModal() is already called, so guard it behind bindTutorial.
    if (bindTutorial) {
        initTutorialModal();
    }

    const settingsTabs = initSettingsTabs({
        mountLivePreview,
        stopDemoScroll: demoScroll.stopDemoScroll,
        stopDemoScrollImpl: demoScroll.stopDemoScroll,
        updateLikesGroupVisibility
    });
    activateSettingsTab = settingsTabs.activateSettingsTab;
    resetSettingsSearch = settingsTabs.resetSettingsSearch;
    setMobilePreviewExpanded = settingsTabs.setMobilePreviewExpanded;
    const { updateTabColors } = settingsTabs;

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
    syncAccentControls = appearanceSettings.syncAccentControls;
    syncBgControls = appearanceSettings.syncBgControls;

    initSystemSettings({
        getTagSearch: () => galleryServices.tagSearch || null,
        getGalleryController: () => galleryServices.galleryController || null
    });
}
