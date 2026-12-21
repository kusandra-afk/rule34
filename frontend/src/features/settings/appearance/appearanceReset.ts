import { setRangeGradient } from '../../../shared/utils/utils';
import { showToast } from '../../../shared/utils/toast';
import { showConfirmModal } from '../../../modals/confirmModal';
import { getExpertStylesEditor } from '../../devtools/expertStylesEditorLoader';

export interface AppearanceResetDeps {
    applyThemeSettings: () => void;
    stopDemoScrollImpl?: () => void;
    syncAccentControls: (value?: string) => void;
    syncBgControls: (value?: string) => void;
}

export function initAppearanceReset({
    applyThemeSettings,
    stopDemoScrollImpl,
    syncAccentControls,
    syncBgControls
}: AppearanceResetDeps): void {
    const notifyHeaderSettings = (): void => {
        window.dispatchEvent(new CustomEvent('r34:header-settings-changed'));
    };

    // 10. Кнопка сброса оформления (во вкладке «Оформление»)
    const settingsResetAppearanceBtn = document.getElementById('settingsResetAppearanceBtn');
    if (settingsResetAppearanceBtn) {
        settingsResetAppearanceBtn.addEventListener('click', async () => {
            const confirmed = await showConfirmModal(
                'Сбросить оформление',
                'Вы уверены, что хотите вернуть все параметры оформления и стилей к значениям по умолчанию?'
            );
            if (!confirmed) {
                return;
            }
            if (typeof stopDemoScrollImpl === 'function') stopDemoScrollImpl();

            const appearanceDefaults: Record<string, string> = {
                r34_theme_accent: 'pink',
                r34_theme_bg: 'auto',
                r34_media_radius: '20',
                r34_media_gap: '24',
                r34_col_width: '300',
                r34_hover_style: 'glow',
                r34_font_style: 'sans',
                r34_base_font_size: '16',
                r34_scrollbar_width: '0',
                r34_scrollbar_thumb_color: 'rgba(255, 255, 255, 0.16)',
                r34_custom_logo_text: '',
                r34_card_border_width: '1',
                r34_card_border_color: 'var(--glass-border)',
                r34_card_transition_speed: '300',
                r34_card_glow_intensity: '45',
                r34_tag_size: '11',
                r34_tags_only_on_hover: 'false',
                r34_card_tags_display: 'true',
                r34_header_style: 'glass',
                r34_header_behavior: 'smart',
                r34_header_reveal_threshold: 'auto',
                r34_header_touch_only: 'true',
                r34_header_two_step: 'false'
            };

            Object.keys(appearanceDefaults).forEach((key) => localStorage.setItem(key, appearanceDefaults[key]));
            localStorage.removeItem('r34_forced_width');
            localStorage.removeItem('r34_forced_height');

            // Очищаем экспертные настройки
            const expertKeys = Object.keys(localStorage).filter((k) => k.startsWith('r34_expert_'));
            expertKeys.forEach((k) => localStorage.removeItem(k));
            const expertEditor = getExpertStylesEditor();
            if (expertEditor && typeof expertEditor.renderEditor === 'function') {
                document.documentElement.style.cssText = document.documentElement.style.cssText.replace(
                    /--[\w-]+\s*:[^;]+;?/g,
                    ''
                );
                expertEditor.renderEditor();
            }

            applyThemeSettings();
            syncAccentControls();
            syncBgControls('auto');

            const appearanceInputs: Array<{ id: string; value: string }> = [
                { id: 'settingsAccentColorPicker', value: '#ff3b6b' },
                { id: 'settingsAccentManual', value: '#ff3b6b' },
                { id: 'settingsBgSelect', value: 'auto' },
                { id: 'settingsBgManual', value: 'auto' },
                { id: 'settingsHeaderStyleSelect', value: 'glass' },
                { id: 'settingsHeaderBehaviorSelect', value: 'smart' },
                { id: 'settingsHeaderRevealSelect', value: 'auto' },
                { id: 'settingsRadiusInput', value: '20' },
                { id: 'settingsRadiusManual', value: '20' },
                { id: 'settingsGapInput', value: '24' },
                { id: 'settingsGapManual', value: '24' },
                { id: 'settingsColWidthInput', value: '300' },
                { id: 'settingsColWidthManual', value: '300' },
                { id: 'settingsHoverSelect', value: 'glow' },
                { id: 'settingsFontSelect', value: 'sans' },
                { id: 'settingsFontManual', value: 'sans' },
                { id: 'settingsForcedWidth', value: '' },
                { id: 'settingsForcedHeight', value: '' },
                { id: 'settingsBaseFontInput', value: '16' },
                { id: 'settingsBaseFontManual', value: '16' },
                { id: 'settingsScrollbarWidthInput', value: '8' },
                { id: 'settingsScrollbarWidthManual', value: '8' },
                { id: 'settingsScrollbarColorPicker', value: '#ffffff' },
                { id: 'settingsScrollbarColorManual', value: 'rgba(255, 255, 255, 0.16)' },
                { id: 'settingsCustomLogoInput', value: '' },
                { id: 'settingsCardBorderWidthInput', value: '1' },
                { id: 'settingsCardBorderWidthManual', value: '1' },
                { id: 'settingsCardBorderColorPicker', value: '#ffffff' },
                { id: 'settingsCardBorderColorManual', value: 'var(--glass-border)' },
                { id: 'settingsCardTransitionInput', value: '300' },
                { id: 'settingsCardTransitionManual', value: '300' },
                { id: 'settingsCardGlowInput', value: '45' },
                { id: 'settingsCardGlowManual', value: '45' },
                { id: 'settingsTagSizeInput', value: '11' },
                { id: 'settingsTagSizeManual', value: '11' }
            ];

            appearanceInputs.forEach((input) => {
                const el = document.getElementById(input.id) as HTMLInputElement | HTMLSelectElement | null;
                if (el) {
                    el.value = input.value;
                    if (input.id.includes('Input') && el instanceof HTMLInputElement) {
                        setRangeGradient(el);
                    }
                }
            });

            const appearanceLabels: Array<{ id: string; text: string }> = [
                { id: 'settingsRadiusValue', text: '20px' },
                { id: 'settingsGapValue', text: '24px' },
                { id: 'settingsColWidthValue', text: '300px' },
                { id: 'settingsBaseFontValue', text: '16px' },
                { id: 'settingsScrollbarWidthValue', text: '8px' },
                { id: 'settingsCardBorderWidthValue', text: '1px' },
                { id: 'settingsCardTransitionValue', text: '300ms' },
                { id: 'settingsCardGlowValue', text: '45%' },
                { id: 'settingsTagSizeValue', text: '11px' }
            ];
            appearanceLabels.forEach((lbl) => {
                const el = document.getElementById(lbl.id);
                if (el) el.textContent = lbl.text;
            });

            const cardTagsCheckbox = document.getElementById('settingsCardTagsCheckbox') as HTMLInputElement | null;
            if (cardTagsCheckbox) {
                cardTagsCheckbox.checked = true;
            }

            const tagsOnHoverCheckbox = document.getElementById('settingsTagsOnHoverCheckbox') as HTMLInputElement | null;
            if (tagsOnHoverCheckbox) {
                tagsOnHoverCheckbox.checked = false;
            }

            const headerTouchOnlyCheckbox = document.getElementById('settingsHeaderTouchOnlyCheckbox') as HTMLInputElement | null;
            if (headerTouchOnlyCheckbox) {
                headerTouchOnlyCheckbox.checked = true;
            }
            const headerTwoStepCheckbox = document.getElementById('settingsHeaderTwoStepCheckbox') as HTMLInputElement | null;
            if (headerTwoStepCheckbox) {
                headerTwoStepCheckbox.checked = false;
            }
            notifyHeaderSettings();

            showToast('Оформление сброшено к значениям по умолчанию', 'success');
        });
    }
}
