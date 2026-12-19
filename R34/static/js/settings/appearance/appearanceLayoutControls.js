import { setRangeGradient } from '../../utils.js';
import { debouncedSaveSetting, syncScrollbarStyles, clearExpertOverrides } from '../../theme/themeManager.js?v=2.0.1';

export function initAppearanceLayoutControls({
    applyThemeSettings,
    debouncedApplyThemeSettings
}) {

    // 3. Скругление углов
    const settingsRadiusInput = document.getElementById('settingsRadiusInput');
    const settingsRadiusValue = document.getElementById('settingsRadiusValue');
    const settingsRadiusManual = document.getElementById('settingsRadiusManual');
        
    if (settingsRadiusInput && settingsRadiusValue) {
        settingsRadiusInput.addEventListener('input', () => {
            const val = settingsRadiusInput.value;
            settingsRadiusValue.textContent = val + 'px';
            if (settingsRadiusManual) settingsRadiusManual.value = val;
            
            // Immediate visual feedback
            clearExpertOverrides(['--media-radius']);
            document.documentElement.style.setProperty('--media-radius', val + 'px');
            setRangeGradient(settingsRadiusInput);
            
            // Debounced save and full refresh
            debouncedSaveSetting('r34_media_radius', val);
        });
    }
        
    if (settingsRadiusManual) {
        settingsRadiusManual.addEventListener('input', () => {
            let val = parseInt(settingsRadiusManual.value);
            if (isNaN(val)) val = 0;
            if (val < 0) val = 0;
            if (val > 60) val = 60;
        
            if (settingsRadiusInput) {
                settingsRadiusInput.value = Math.min(val, 32); // slider bound
                setRangeGradient(settingsRadiusInput);
            }
            if (settingsRadiusValue) {
                settingsRadiusValue.textContent = val + 'px';
            }
            clearExpertOverrides(['--media-radius']);
            localStorage.setItem('r34_media_radius', val);
            applyThemeSettings();
        });
    }
        
    // 4. Промежуток
    const settingsGapInput = document.getElementById('settingsGapInput');
    const settingsGapValue = document.getElementById('settingsGapValue');
    const settingsGapManual = document.getElementById('settingsGapManual');
        
    if (settingsGapInput && settingsGapValue) {
        settingsGapInput.addEventListener('input', () => {
            const val = settingsGapInput.value;
            settingsGapValue.textContent = val + 'px';
            if (settingsGapManual) settingsGapManual.value = val;
            
            // Immediate visual feedback
            clearExpertOverrides(['--media-gap']);
            document.documentElement.style.setProperty('--media-gap', val + 'px');
            setRangeGradient(settingsGapInput);
            
            debouncedSaveSetting('r34_media_gap', val);
        });
    }
        
    if (settingsGapManual) {
        settingsGapManual.addEventListener('input', () => {
            let val = parseInt(settingsGapManual.value);
            if (isNaN(val)) val = 0;
            if (val < 0) val = 0;
            if (val > 80) val = 80;
        
            if (settingsGapInput) {
                settingsGapInput.value = Math.min(Math.max(val, 4), 40); // slider bound
                setRangeGradient(settingsGapInput);
            }
            if (settingsGapValue) {
                settingsGapValue.textContent = val + 'px';
            }
            clearExpertOverrides(['--media-gap']);
            localStorage.setItem('r34_media_gap', val);
            applyThemeSettings();
        });
    }
        
    // 5. Минимальная ширина колонки
    const settingsColWidthInput = document.getElementById('settingsColWidthInput');
    const settingsColWidthValue = document.getElementById('settingsColWidthValue');
    const settingsColWidthManual = document.getElementById('settingsColWidthManual');
        
    if (settingsColWidthInput && settingsColWidthValue) {
        settingsColWidthInput.addEventListener('input', () => {
            const val = settingsColWidthInput.value;
            settingsColWidthValue.textContent = val + 'px';
            if (settingsColWidthManual) settingsColWidthManual.value = val;
            
            // Immediate visual feedback
            clearExpertOverrides(['--grid-col-width']);
            document.documentElement.style.setProperty('--grid-col-width', val + 'px');
            setRangeGradient(settingsColWidthInput);
            
            debouncedSaveSetting('r34_col_width', val);
        });
    }
        
    if (settingsColWidthManual) {
        settingsColWidthManual.addEventListener('input', () => {
            let val = parseInt(settingsColWidthManual.value);
            if (isNaN(val)) val = 100;
            if (val < 100) val = 100;
            if (val > 600) val = 600;
        
            if (settingsColWidthInput) {
                settingsColWidthInput.value = Math.min(Math.max(val, 100), 600); // slider bound
                setRangeGradient(settingsColWidthInput);
            }
            if (settingsColWidthValue) {
                settingsColWidthValue.textContent = val + 'px';
            }
            clearExpertOverrides(['--grid-col-width']);
            localStorage.setItem('r34_col_width', val);
            applyThemeSettings();
        });
    }
        
    // Принудительные размеры
    const settingsForcedWidth = document.getElementById('settingsForcedWidth');
    const settingsForcedHeight = document.getElementById('settingsForcedHeight');

    if (settingsForcedWidth) {
        settingsForcedWidth.addEventListener('input', () => {
            const val = settingsForcedWidth.value.trim();
            if (val === '' || val === '0') {
                localStorage.removeItem('r34_forced_width');
            } else {
                localStorage.setItem('r34_forced_width', val);
            }
            applyThemeSettings();
        });
    }
        
    if (settingsForcedHeight) {
        settingsForcedHeight.addEventListener('input', () => {
            const val = settingsForcedHeight.value.trim();
            if (val === '' || val === '0') {
                localStorage.removeItem('r34_forced_height');
            } else {
                localStorage.setItem('r34_forced_height', val);
            }
            applyThemeSettings();
        });
    }

    // Advanced Setting: Base font size
    const settingsBaseFontInput = document.getElementById('settingsBaseFontInput');
    const settingsBaseFontManual = document.getElementById('settingsBaseFontManual');
    const settingsBaseFontValue = document.getElementById('settingsBaseFontValue');
        
    if (settingsBaseFontInput && settingsBaseFontValue) {
        settingsBaseFontInput.addEventListener('input', () => {
            const val = settingsBaseFontInput.value;
            settingsBaseFontValue.textContent = val + 'px';
            if (settingsBaseFontManual) settingsBaseFontManual.value = val;
            
            // Immediate visual feedback
            clearExpertOverrides(['--base-font-size']);
            document.documentElement.style.setProperty('--base-font-size', val + 'px');
            setRangeGradient(settingsBaseFontInput);
            
            debouncedSaveSetting('r34_base_font_size', val);
        });
    }
        
    if (settingsBaseFontManual) {
        settingsBaseFontManual.addEventListener('input', () => {
            let val = parseInt(settingsBaseFontManual.value, 10);
            if (isNaN(val)) val = 16;
            if (val < 12) val = 12;
            if (val > 24) val = 24;
        
            if (settingsBaseFontInput) {
                settingsBaseFontInput.value = val;
                setRangeGradient(settingsBaseFontInput);
            }
            if (settingsBaseFontValue) {
                settingsBaseFontValue.textContent = val + 'px';
            }
            clearExpertOverrides(['--base-font-size']);
            localStorage.setItem('r34_base_font_size', val);
            applyThemeSettings();
        });
    }
        
    // Advanced Setting: Scrollbar width
    const settingsScrollbarWidthInput = document.getElementById('settingsScrollbarWidthInput');
    const settingsScrollbarWidthManual = document.getElementById('settingsScrollbarWidthManual');
    const settingsScrollbarWidthValue = document.getElementById('settingsScrollbarWidthValue');
        
    if (settingsScrollbarWidthInput && settingsScrollbarWidthValue) {
        settingsScrollbarWidthInput.addEventListener('input', () => {
            const val = settingsScrollbarWidthInput.value;
            settingsScrollbarWidthValue.textContent = val + 'px';
            if (settingsScrollbarWidthManual) settingsScrollbarWidthManual.value = val;
            
            // Immediate visual feedback (CSS vars + live stylesheet for Chromium/Firefox)
            clearExpertOverrides(['--scrollbar-width']);
            document.documentElement.style.setProperty('--scrollbar-width', val + 'px');
            syncScrollbarStyles(val, undefined);
            setRangeGradient(settingsScrollbarWidthInput);
            
            debouncedSaveSetting('r34_scrollbar_width', val);
        });
    }
        
    if (settingsScrollbarWidthManual) {
        settingsScrollbarWidthManual.addEventListener('input', () => {
            let val = parseInt(settingsScrollbarWidthManual.value, 10);
            if (isNaN(val)) val = 8;
            if (val < 0) val = 0;
            if (val > 16) val = 16;
        
            if (settingsScrollbarWidthInput) {
                settingsScrollbarWidthInput.value = val;
                setRangeGradient(settingsScrollbarWidthInput);
            }
            if (settingsScrollbarWidthValue) {
                settingsScrollbarWidthValue.textContent = val + 'px';
            }
            clearExpertOverrides(['--scrollbar-width']);
            localStorage.setItem('r34_scrollbar_width', val);
            applyThemeSettings();
        });
    }

    // 2. Толщина рамки карточки
    const settingsCardBorderWidthInput = document.getElementById('settingsCardBorderWidthInput');
    const settingsCardBorderWidthManual = document.getElementById('settingsCardBorderWidthManual');
    const settingsCardBorderWidthValue = document.getElementById('settingsCardBorderWidthValue');
    if (settingsCardBorderWidthInput && settingsCardBorderWidthValue) {
        settingsCardBorderWidthInput.addEventListener('input', () => {
            const val = settingsCardBorderWidthInput.value;
            settingsCardBorderWidthValue.textContent = val + 'px';
            if (settingsCardBorderWidthManual) settingsCardBorderWidthManual.value = val;
            
            // Immediate visual feedback
            clearExpertOverrides(['--card-border-width']);
            document.documentElement.style.setProperty('--card-border-width', val + 'px');
            setRangeGradient(settingsCardBorderWidthInput);
            
            debouncedSaveSetting('r34_card_border_width', val);
        });
    }
    if (settingsCardBorderWidthManual) {
        settingsCardBorderWidthManual.addEventListener('input', () => {
            let val = parseInt(settingsCardBorderWidthManual.value, 10);
            if (isNaN(val)) val = 1;
            if (val < 0) val = 0;
            if (val > 8) val = 8;
            if (settingsCardBorderWidthInput) {
                settingsCardBorderWidthInput.value = val;
                setRangeGradient(settingsCardBorderWidthInput);
            }
            if (settingsCardBorderWidthValue) {
                settingsCardBorderWidthValue.textContent = val + 'px';
            }
            clearExpertOverrides(['--card-border-width']);
            localStorage.setItem('r34_card_border_width', val);
            debouncedApplyThemeSettings();
        });
    }

    // 4. Скорость анимации карточек
    const settingsCardTransitionInput = document.getElementById('settingsCardTransitionInput');
    const settingsCardTransitionManual = document.getElementById('settingsCardTransitionManual');
    const settingsCardTransitionValue = document.getElementById('settingsCardTransitionValue');
    if (settingsCardTransitionInput && settingsCardTransitionValue) {
        settingsCardTransitionInput.addEventListener('input', () => {
            const val = settingsCardTransitionInput.value;
            settingsCardTransitionValue.textContent = val + 'ms';
            if (settingsCardTransitionManual) settingsCardTransitionManual.value = val;
            
            // Immediate visual feedback
            clearExpertOverrides(['--card-transition-speed']);
            document.documentElement.style.setProperty('--card-transition-speed', val + 'ms');
            setRangeGradient(settingsCardTransitionInput);
            
            debouncedSaveSetting('r34_card_transition_speed', val);
        });
    }
    if (settingsCardTransitionManual) {
        settingsCardTransitionManual.addEventListener('input', () => {
            let val = parseInt(settingsCardTransitionManual.value, 10);
            if (isNaN(val)) val = 300;
            if (val < 100) val = 100;
            if (val > 1000) val = 1000;
            if (settingsCardTransitionInput) {
                settingsCardTransitionInput.value = val;
                setRangeGradient(settingsCardTransitionInput);
            }
            if (settingsCardTransitionValue) {
                settingsCardTransitionValue.textContent = val + 'ms';
            }
            clearExpertOverrides(['--card-transition-speed']);
            localStorage.setItem('r34_card_transition_speed', val);
            debouncedApplyThemeSettings();
        });
    }

    // 6. Размер шрифта тегов
    const settingsTagSizeInput = document.getElementById('settingsTagSizeInput');
    const settingsTagSizeManual = document.getElementById('settingsTagSizeManual');
    const settingsTagSizeValue = document.getElementById('settingsTagSizeValue');
    if (settingsTagSizeInput && settingsTagSizeValue) {
        settingsTagSizeInput.addEventListener('input', () => {
            const val = settingsTagSizeInput.value;
            settingsTagSizeValue.textContent = val + 'px';
            if (settingsTagSizeManual) settingsTagSizeManual.value = val;
            
            // Immediate visual feedback
            clearExpertOverrides(['--tag-font-size']);
            document.documentElement.style.setProperty('--tag-font-size', val + 'px');
            setRangeGradient(settingsTagSizeInput);
            
            debouncedSaveSetting('r34_tag_size', val);
        });
    }
    if (settingsTagSizeManual) {
        settingsTagSizeManual.addEventListener('input', () => {
            let val = parseInt(settingsTagSizeManual.value, 10);
            if (isNaN(val)) val = 11;
            if (val < 8) val = 8;
            if (val > 16) val = 16;
            if (settingsTagSizeInput) {
                settingsTagSizeInput.value = val;
                setRangeGradient(settingsTagSizeInput);
            }
            if (settingsTagSizeValue) {
                settingsTagSizeValue.textContent = val + 'px';
            }
            clearExpertOverrides(['--tag-font-size']);
            localStorage.setItem('r34_tag_size', val);
            debouncedApplyThemeSettings();
        });
    }

}
