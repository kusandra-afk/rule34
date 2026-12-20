import { setRangeGradient, extractHexColor } from '../../../shared/utils/utils';
import { fontPresets } from '../../../shared/theme/themePresets';
import { debouncedSaveSetting, syncScrollbarStyles, clearExpertOverrides } from '../../../shared/theme/themeManager';

export interface ThemeControlsTagSearch {
    updateActiveTagsDisplay?: () => void;
}

export interface AppearanceThemeControlsDeps {
    applyThemeSettings: () => void;
    debouncedApplyThemeSettings: () => void;
    tagSearch?: ThemeControlsTagSearch | null;
}

export function initAppearanceThemeControls({
    applyThemeSettings,
    debouncedApplyThemeSettings,
    tagSearch
}: AppearanceThemeControlsDeps): void {
    // 6. Эффект наведения
    const settingsHoverSelect = document.getElementById('settingsHoverSelect') as HTMLSelectElement | null;
    if (settingsHoverSelect) {
        settingsHoverSelect.addEventListener('change', () => {
            clearExpertOverrides(['--hover-transform', '--hover-border-color', '--hover-box-shadow']);
            localStorage.setItem('r34_hover_style', settingsHoverSelect.value);
            applyThemeSettings();
        });
    }

    // Поведение клика по тегу
    const settingsTagClickBehaviorSelect = document.getElementById('settingsTagClickBehaviorSelect') as HTMLSelectElement | null;
    if (settingsTagClickBehaviorSelect) {
        settingsTagClickBehaviorSelect.addEventListener('change', () => {
            localStorage.setItem('r34_tag_click_behavior', settingsTagClickBehaviorSelect.value);
            if (tagSearch && typeof tagSearch.updateActiveTagsDisplay === 'function') {
                tagSearch.updateActiveTagsDisplay();
            }
        });
    }

    // 7. Шрифт
    const settingsFontSelect = document.getElementById('settingsFontSelect') as HTMLSelectElement | null;
    const settingsFontManual = document.getElementById('settingsFontManual') as HTMLInputElement | null;

    if (settingsFontSelect) {
        settingsFontSelect.addEventListener('change', () => {
            const val = settingsFontSelect.value;
            if (settingsFontManual) settingsFontManual.value = val;
            clearExpertOverrides(['--site-font']);
            localStorage.setItem('r34_font_style', val);
            debouncedApplyThemeSettings();
        });
    }

    if (settingsFontManual) {
        settingsFontManual.addEventListener('input', () => {
            const val = settingsFontManual.value.trim();
            if (val) {
                clearExpertOverrides(['--site-font']);
                localStorage.setItem('r34_font_style', val);
                applyThemeSettings();

                if (settingsFontSelect && fontPresets[val]) {
                    settingsFontSelect.value = val;
                }
            }
        });
    }

    // Advanced Setting: Card tags display
    const settingsCardTagsCheckbox = document.getElementById('settingsCardTagsCheckbox') as HTMLInputElement | null;
    if (settingsCardTagsCheckbox) {
        settingsCardTagsCheckbox.addEventListener('change', () => {
            clearExpertOverrides(['--card-tags-display']);
            localStorage.setItem('r34_card_tags_display', settingsCardTagsCheckbox.checked ? 'true' : 'false');
            applyThemeSettings();
        });
    }

    // Advanced Setting: Scrollbar color
    const settingsScrollbarColorPicker = document.getElementById('settingsScrollbarColorPicker') as HTMLInputElement | null;
    const settingsScrollbarColorManual = document.getElementById('settingsScrollbarColorManual') as HTMLInputElement | null;

    if (settingsScrollbarColorPicker) {
        settingsScrollbarColorPicker.addEventListener('input', () => {
            const val = settingsScrollbarColorPicker.value;
            if (settingsScrollbarColorManual) settingsScrollbarColorManual.value = val;
            clearExpertOverrides(['--scrollbar-thumb-color']);
            document.documentElement.style.setProperty('--scrollbar-thumb-color', val);
            syncScrollbarStyles(undefined, val);
            localStorage.setItem('r34_scrollbar_thumb_color', val);
            debouncedApplyThemeSettings();
        });
    }

    if (settingsScrollbarColorManual) {
        settingsScrollbarColorManual.addEventListener('input', () => {
            const raw = settingsScrollbarColorManual.value.trim();
            const val = raw || 'rgba(255, 255, 255, 0.16)';
            clearExpertOverrides(['--scrollbar-thumb-color']);
            if (raw) {
                localStorage.setItem('r34_scrollbar_thumb_color', raw);
            } else {
                localStorage.removeItem('r34_scrollbar_thumb_color');
            }
            document.documentElement.style.setProperty('--scrollbar-thumb-color', val);
            syncScrollbarStyles(undefined, val);
            debouncedApplyThemeSettings();
            if (settingsScrollbarColorPicker) {
                settingsScrollbarColorPicker.value = raw.startsWith('#') ? extractHexColor(raw) : '#ffffff';
            }
        });
    }

    // Advanced Setting: Video loop
    const settingsVideoLoopCheckbox = document.getElementById('settingsVideoLoopCheckbox') as HTMLInputElement | null;
    if (settingsVideoLoopCheckbox) {
        settingsVideoLoopCheckbox.addEventListener('change', () => {
            localStorage.setItem('r34_video_loop', settingsVideoLoopCheckbox.checked ? 'true' : 'false');
        });
    }

    // Advanced Setting: Default volume
    const settingsDefaultVolumeInput = document.getElementById('settingsDefaultVolumeInput') as HTMLInputElement | null;
    const settingsDefaultVolumeManual = document.getElementById('settingsDefaultVolumeManual') as HTMLInputElement | null;
    const settingsDefaultVolumeValue = document.getElementById('settingsDefaultVolumeValue');

    const updateVideosVolume = (val: string | number): void => {
        const volFloat = (parseFloat(String(val)) || 0) / 100;
        document.querySelectorAll('video').forEach((vid) => {
            vid.volume = Math.max(0, Math.min(1, volFloat));
        });
        const previewVolumeBar = document.getElementById('previewVolumeBar');
        if (previewVolumeBar) {
            previewVolumeBar.style.width = val + '%';
        }
    };

    if (settingsDefaultVolumeInput && settingsDefaultVolumeValue) {
        settingsDefaultVolumeInput.addEventListener('input', () => {
            const val = settingsDefaultVolumeInput.value;
            settingsDefaultVolumeValue.textContent = val + '%';
            if (settingsDefaultVolumeManual) settingsDefaultVolumeManual.value = val;
            localStorage.setItem('r34_default_volume', val);
            setRangeGradient(settingsDefaultVolumeInput);
            updateVideosVolume(val);
        });
    }

    if (settingsDefaultVolumeManual) {
        settingsDefaultVolumeManual.addEventListener('input', () => {
            let val = parseInt(settingsDefaultVolumeManual.value, 10);
            if (isNaN(val)) val = 50;
            if (val < 0) val = 0;
            if (val > 100) val = 100;

            if (settingsDefaultVolumeInput) {
                settingsDefaultVolumeInput.value = String(val);
                setRangeGradient(settingsDefaultVolumeInput);
            }
            if (settingsDefaultVolumeValue) {
                settingsDefaultVolumeValue.textContent = val + '%';
            }
            localStorage.setItem('r34_default_volume', String(val));
            updateVideosVolume(val);
        });
    }

    // --- ОБРАБОТЧИКИ ДЛЯ НОВЫХ ПРОДВИНУТЫХ НАСТРОЕК (Advanced site customization listeners) ---

    // 1. Свой логотип / заголовок
    const settingsCustomLogoInput = document.getElementById('settingsCustomLogoInput') as HTMLInputElement | null;
    if (settingsCustomLogoInput) {
        settingsCustomLogoInput.addEventListener('input', () => {
            localStorage.setItem('r34_custom_logo_text', settingsCustomLogoInput.value);
            debouncedApplyThemeSettings();
        });
    }

    // 3. Цвет рамки карточки
    const settingsCardBorderColorPicker = document.getElementById('settingsCardBorderColorPicker') as HTMLInputElement | null;
    const settingsCardBorderColorManual = document.getElementById('settingsCardBorderColorManual') as HTMLInputElement | null;
    if (settingsCardBorderColorPicker) {
        settingsCardBorderColorPicker.addEventListener('input', () => {
            const val = settingsCardBorderColorPicker.value;
            if (settingsCardBorderColorManual) settingsCardBorderColorManual.value = val;
            clearExpertOverrides(['--card-border-color']);
            document.documentElement.style.setProperty('--card-border-color', val);
            localStorage.setItem('r34_card_border_color', val);
            debouncedApplyThemeSettings();
        });
    }
    if (settingsCardBorderColorManual) {
        settingsCardBorderColorManual.addEventListener('input', () => {
            const raw = settingsCardBorderColorManual.value.trim();
            const val = raw || 'var(--glass-border)';
            clearExpertOverrides(['--card-border-color']);
            if (raw) {
                localStorage.setItem('r34_card_border_color', raw);
            } else {
                localStorage.removeItem('r34_card_border_color');
            }
            document.documentElement.style.setProperty('--card-border-color', val);
            debouncedApplyThemeSettings();
            if (settingsCardBorderColorPicker) {
                settingsCardBorderColorPicker.value = raw.startsWith('#') ? extractHexColor(raw) : '#ffffff';
            }
        });
    }

    // 5. Интенсивность свечения (Shadow)
    const settingsCardGlowInput = document.getElementById('settingsCardGlowInput') as HTMLInputElement | null;
    const settingsCardGlowManual = document.getElementById('settingsCardGlowManual') as HTMLInputElement | null;
    const settingsCardGlowValue = document.getElementById('settingsCardGlowValue');
    if (settingsCardGlowInput && settingsCardGlowValue) {
        settingsCardGlowInput.addEventListener('input', () => {
            const val = settingsCardGlowInput.value;
            settingsCardGlowValue.textContent = val + '%';
            if (settingsCardGlowManual) settingsCardGlowManual.value = val;

            setRangeGradient(settingsCardGlowInput);
            debouncedSaveSetting('r34_card_glow_intensity', val);
        });
    }
    if (settingsCardGlowManual) {
        settingsCardGlowManual.addEventListener('input', () => {
            let val = parseInt(settingsCardGlowManual.value, 10);
            if (isNaN(val)) val = 45;
            if (val < 0) val = 0;
            if (val > 100) val = 100;
            if (settingsCardGlowInput) {
                settingsCardGlowInput.value = String(val);
                setRangeGradient(settingsCardGlowInput);
            }
            if (settingsCardGlowValue) {
                settingsCardGlowValue.textContent = val + '%';
            }
            localStorage.setItem('r34_card_glow_intensity', String(val));
            debouncedApplyThemeSettings();
        });
    }

    // 7. Скрывать теги до наведения
    const settingsTagsOnHoverCheckbox = document.getElementById('settingsTagsOnHoverCheckbox') as HTMLInputElement | null;
    if (settingsTagsOnHoverCheckbox) {
        settingsTagsOnHoverCheckbox.addEventListener('change', () => {
            localStorage.setItem('r34_tags_only_on_hover', settingsTagsOnHoverCheckbox.checked ? 'true' : 'false');
            applyThemeSettings();
        });
    }

    // 8. Стиль шапки поиска
    const settingsHeaderStyleSelect = document.getElementById('settingsHeaderStyleSelect') as HTMLSelectElement | null;
    if (settingsHeaderStyleSelect) {
        settingsHeaderStyleSelect.addEventListener('change', () => {
            clearExpertOverrides(['--header-bg', '--header-backdrop-filter']);
            localStorage.setItem('r34_header_style', settingsHeaderStyleSelect.value);
            applyThemeSettings();
        });
    }

    // 8.1. Поведение шапки при прокрутке
    const notifyHeaderSettings = (): void => {
        window.dispatchEvent(new CustomEvent('r34:header-settings-changed'));
    };
    const settingsHeaderBehaviorSelect = document.getElementById('settingsHeaderBehaviorSelect') as HTMLSelectElement | null;
    if (settingsHeaderBehaviorSelect) {
        settingsHeaderBehaviorSelect.addEventListener('change', () => {
            localStorage.setItem('r34_header_behavior', settingsHeaderBehaviorSelect.value || 'smart');
            notifyHeaderSettings();
        });
    }
    const settingsHeaderRevealSelect = document.getElementById('settingsHeaderRevealSelect') as HTMLSelectElement | null;
    if (settingsHeaderRevealSelect) {
        settingsHeaderRevealSelect.addEventListener('change', () => {
            localStorage.setItem('r34_header_reveal_threshold', settingsHeaderRevealSelect.value || 'auto');
            notifyHeaderSettings();
        });
    }
    const settingsHeaderTouchOnlyCheckbox = document.getElementById('settingsHeaderTouchOnlyCheckbox') as HTMLInputElement | null;
    if (settingsHeaderTouchOnlyCheckbox) {
        settingsHeaderTouchOnlyCheckbox.addEventListener('change', () => {
            localStorage.setItem('r34_header_touch_only', settingsHeaderTouchOnlyCheckbox.checked ? 'true' : 'false');
            notifyHeaderSettings();
        });
    }
    const settingsHeaderTwoStepCheckbox = document.getElementById('settingsHeaderTwoStepCheckbox') as HTMLInputElement | null;
    if (settingsHeaderTwoStepCheckbox) {
        settingsHeaderTwoStepCheckbox.addEventListener('change', () => {
            localStorage.setItem('r34_header_two_step', settingsHeaderTwoStepCheckbox.checked ? 'true' : 'false');
            notifyHeaderSettings();
        });
    }
}
