import { appRefs } from '../state/refs.js';
import { debounce, setRangeGradient, extractHexColor, getMaxAllowedColumns } from '../utils.js';
import { icon } from '../icons.js';
import { tursoSync } from '../tursoSync.js';
import { saveTursoConfigToServer } from '../init/initServerSync.js';
import { colorPresets, bgPresets, fontPresets } from '../theme/themePresets.js';
import { debouncedSaveSetting, setAccent, syncScrollbarStyles, clearExpertOverrides } from '../theme/themeManager.js?v=2.0.1';
import { showToast } from '../utils/toast.js';
import { showConfirmModal } from '../modals/confirmModal.js?v=1.0.1';
import { getExpertStylesEditor } from '../features/expertStylesEditor.js';

export function initAppearanceSettings({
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
    stopDemoScrollImpl,
    updateTabColors
}) {
    let currentSort = getCurrentSort();
    let collapsePreviewFullscreen = () => {};
    const durationPresetBtns = document.querySelectorAll('.duration-preset-btn');
    const settingsOnlyGifsCheckbox = document.getElementById('settingsOnlyGifsCheckbox');
    const settingsMinDurationEnabledCheckbox = document.getElementById('settingsMinDurationEnabledCheckbox');
    // 1. Акцентный цвет
    // Источник правды один — r34_theme_accent. И кружки, и пикер, и ручное
    // поле, и пресеты из режима разработчика идут через setAccent(), так что
    // они больше не перекрывают друг друга и всегда обновляют всю палитру
    // (--accent, --accent-alt, --accent-glow, --accent-rgb).
    const colorDots = document.querySelectorAll('#settingsThemeColors .theme-color-dot');
    const settingsAccentColorPicker = document.getElementById('settingsAccentColorPicker');
    const settingsAccentManual = document.getElementById('settingsAccentManual');

    const normalizeAccentHex = (value) => {
        if (typeof value !== 'string') return '';
        const hex = value.trim();
        if (!/^#([0-9a-f]{3}){1,2}$/i.test(hex)) return '';
        return hex.length === 4
            ? '#' + hex.slice(1).split('').map(c => c + c).join('').toLowerCase()
            : hex.toLowerCase();
    };

    const syncAccentControls = (value) => {
        const current = (value || localStorage.getItem('r34_theme_accent') || 'pink').trim();
        const isCustom = current.startsWith('#');
        // Кастомный цвет, совпадающий с пресетом, подсвечивает его кружок.
        const presetKey = Object.keys(colorPresets).find(
            key => colorPresets[key].accent.toLowerCase() === current.toLowerCase()
        );
        const activeKey = isCustom ? presetKey : current;

        colorDots.forEach(dot => {
            const isActive = dot.getAttribute('data-color') === activeKey;
            dot.classList.toggle('active', isActive);
        });

        const hex = isCustom ? normalizeAccentHex(current) : (colorPresets[current] || colorPresets.pink).accent;
        if (settingsAccentColorPicker && hex) settingsAccentColorPicker.value = hex;
        // Не переписываем поле под курсором, пока его редактируют вручную.
        if (settingsAccentManual && document.activeElement !== settingsAccentManual) {
            settingsAccentManual.value = isCustom ? current : hex;
        }
    };

    // Клик по готовым точкам
    colorDots.forEach(dot => {
        dot.addEventListener('click', () => {
            setAccent(dot.getAttribute('data-color'));
            syncAccentControls();
            updateTabColors();
        });
    });

    // Изменение в пикере цвета
    if (settingsAccentColorPicker) {
        settingsAccentColorPicker.addEventListener('input', () => {
            setAccent(settingsAccentColorPicker.value);
            syncAccentControls();
            updateTabColors();
        });
    }

    // Ручной ввод цвета текстом
    if (settingsAccentManual) {
        settingsAccentManual.addEventListener('input', () => {
            const hex = normalizeAccentHex(settingsAccentManual.value);
            if (!hex) return;
            setAccent(hex);
            syncAccentControls();
            updateTabColors();
        });
    }

    // Акцент могли поменять и из редактора стилей — держим контролы в курсе
    window.addEventListener('r34:accent-changed', (e) => {
        syncAccentControls(e.detail && e.detail.accent);
    });

    // Собственный фон (градиент/картинка) не выражается селектом —
    // добавляем для него отдельный пункт, а не показываем чужую тему.
    const syncBgControls = (value) => {
        const select = document.getElementById('settingsBgSelect');
        const manual = document.getElementById('settingsBgManual');
        const cur = (value || localStorage.getItem('r34_theme_bg') || 'auto').trim();
        if (select) {
            if (bgPresets[cur]) {
                select.value = cur;
            } else {
                let opt = select.querySelector('option[value="__custom__"]');
                if (!opt) {
                    opt = document.createElement('option');
                    opt.value = '__custom__';
                    opt.textContent = 'Свой фон (CSS)';
                    select.appendChild(opt);
                }
                select.value = '__custom__';
            }
        }
        if (manual && document.activeElement !== manual) manual.value = cur;
    };

    // То же для фона: пресеты в редакторе стилей меняют тему целиком
    window.addEventListener('r34:bg-changed', (e) => {
        syncBgControls(e.detail && e.detail.bg);
    });
        
    // 2. Фон интерфейса
    const settingsBgSelect = document.getElementById('settingsBgSelect');
    const settingsBgManual = document.getElementById('settingsBgManual');
        
    if (settingsBgSelect) {
        settingsBgSelect.addEventListener('change', () => {
            const val = settingsBgSelect.value;
            // Пункт «Свой фон» — это не тема, а состояние: менять ничего
            // не нужно, значение уже в поле ручного ввода.
            if (val === '__custom__') return;
            if (settingsBgManual) settingsBgManual.value = val;
            localStorage.setItem('r34_theme_bg', val);
            debouncedApplyThemeSettings();
        });
    }
        
    if (settingsBgManual) {
        settingsBgManual.addEventListener('input', () => {
            const val = settingsBgManual.value.trim();
            if (val) {
                localStorage.setItem('r34_theme_bg', val);
                applyThemeSettings();
                // Селект показывает пресет, если значение совпало,
                // иначе — «Свой фон (CSS)».
                syncBgControls(val);
            }
        });
    }
        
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
        
    // 6. Эффект наведения
    const settingsHoverSelect = document.getElementById('settingsHoverSelect');
    if (settingsHoverSelect) {
        settingsHoverSelect.addEventListener('change', () => {
            clearExpertOverrides(['--hover-transform', '--hover-border-color', '--hover-box-shadow']);
            localStorage.setItem('r34_hover_style', settingsHoverSelect.value);
            applyThemeSettings();
        });
    }
        
    // Поведение клика по тегу
    const settingsTagClickBehaviorSelect = document.getElementById('settingsTagClickBehaviorSelect');
    if (settingsTagClickBehaviorSelect) {
        settingsTagClickBehaviorSelect.addEventListener('change', () => {
            localStorage.setItem('r34_tag_click_behavior', settingsTagClickBehaviorSelect.value);
            if (appRefs.tagSearch && typeof appRefs.tagSearch.updateActiveTagsDisplay === 'function') {
                appRefs.tagSearch.updateActiveTagsDisplay();
            }
        });
    }
        
    // 7. Шрифт
    const settingsFontSelect = document.getElementById('settingsFontSelect');
    const settingsFontManual = document.getElementById('settingsFontManual');
        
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
        
                if (settingsFontSelect) {
                    if (fontPresets[val]) {
                        settingsFontSelect.value = val;
                    } else {
                        // Оставляем без изменений
                    }
                }
            }
        });
    }
        
    // Advanced Setting: Card tags display
    const settingsCardTagsCheckbox = document.getElementById('settingsCardTagsCheckbox');
    if (settingsCardTagsCheckbox) {
        settingsCardTagsCheckbox.addEventListener('change', () => {
            clearExpertOverrides(['--card-tags-display']);
            localStorage.setItem('r34_card_tags_display', settingsCardTagsCheckbox.checked ? 'true' : 'false');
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
        
    // Advanced Setting: Scrollbar color
    const settingsScrollbarColorPicker = document.getElementById('settingsScrollbarColorPicker');
    const settingsScrollbarColorManual = document.getElementById('settingsScrollbarColorManual');
        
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
    const settingsVideoLoopCheckbox = document.getElementById('settingsVideoLoopCheckbox');
    if (settingsVideoLoopCheckbox) {
        settingsVideoLoopCheckbox.addEventListener('change', () => {
            localStorage.setItem('r34_video_loop', settingsVideoLoopCheckbox.checked ? 'true' : 'false');
        });
    }
        
    // Advanced Setting: Default volume
    const settingsDefaultVolumeInput = document.getElementById('settingsDefaultVolumeInput');
    const settingsDefaultVolumeManual = document.getElementById('settingsDefaultVolumeManual');
    const settingsDefaultVolumeValue = document.getElementById('settingsDefaultVolumeValue');
        
    const updateVideosVolume = (val) => {
        const volFloat = (parseFloat(val) || 0) / 100;
        document.querySelectorAll('video').forEach(vid => {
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
                settingsDefaultVolumeInput.value = val;
                setRangeGradient(settingsDefaultVolumeInput);
            }
            if (settingsDefaultVolumeValue) {
                settingsDefaultVolumeValue.textContent = val + '%';
            }
            localStorage.setItem('r34_default_volume', val);
            updateVideosVolume(val);
        });
    }
        
    // --- ОБРАБОТЧИКИ ДЛЯ НОВЫХ ПРОДВИНУТЫХ НАСТРОЕК (Advanced site customization listeners) ---

    // 1. Свой логотип / заголовок
    const settingsCustomLogoInput = document.getElementById('settingsCustomLogoInput');
    if (settingsCustomLogoInput) {
        settingsCustomLogoInput.addEventListener('input', () => {
            localStorage.setItem('r34_custom_logo_text', settingsCustomLogoInput.value);
            debouncedApplyThemeSettings();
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
        
    // 3. Цвет рамки карточки
    const settingsCardBorderColorPicker = document.getElementById('settingsCardBorderColorPicker');
    const settingsCardBorderColorManual = document.getElementById('settingsCardBorderColorManual');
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
        
    // 5. Интенсивность свечения (Shadow)
    const settingsCardGlowInput = document.getElementById('settingsCardGlowInput');
    const settingsCardGlowManual = document.getElementById('settingsCardGlowManual');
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
                settingsCardGlowInput.value = val;
                setRangeGradient(settingsCardGlowInput);
            }
            if (settingsCardGlowValue) {
                settingsCardGlowValue.textContent = val + '%';
            }
            localStorage.setItem('r34_card_glow_intensity', val);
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
        
    // 7. Скрывать теги до наведения
    const settingsTagsOnHoverCheckbox = document.getElementById('settingsTagsOnHoverCheckbox');
    if (settingsTagsOnHoverCheckbox) {
        settingsTagsOnHoverCheckbox.addEventListener('change', () => {
            localStorage.setItem('r34_tags_only_on_hover', settingsTagsOnHoverCheckbox.checked ? 'true' : 'false');
            applyThemeSettings();
        });
    }
        
    // 8. Стиль шапки поиска
    const settingsHeaderStyleSelect = document.getElementById('settingsHeaderStyleSelect');
    if (settingsHeaderStyleSelect) {
        settingsHeaderStyleSelect.addEventListener('change', () => {
            clearExpertOverrides(['--header-bg', '--header-backdrop-filter']);
            localStorage.setItem('r34_header_style', settingsHeaderStyleSelect.value);
            applyThemeSettings();
        });
    }

    // 8.1. Поведение шапки при прокрутке
    const notifyHeaderSettings = () => {
        window.dispatchEvent(new CustomEvent('r34:header-settings-changed'));
    };
    const settingsHeaderBehaviorSelect = document.getElementById('settingsHeaderBehaviorSelect');
    if (settingsHeaderBehaviorSelect) {
        settingsHeaderBehaviorSelect.addEventListener('change', () => {
            localStorage.setItem('r34_header_behavior', settingsHeaderBehaviorSelect.value || 'smart');
            notifyHeaderSettings();
        });
    }
    const settingsHeaderRevealSelect = document.getElementById('settingsHeaderRevealSelect');
    if (settingsHeaderRevealSelect) {
        settingsHeaderRevealSelect.addEventListener('change', () => {
            localStorage.setItem('r34_header_reveal_threshold', settingsHeaderRevealSelect.value || 'auto');
            notifyHeaderSettings();
        });
    }
    const settingsHeaderTouchOnlyCheckbox = document.getElementById('settingsHeaderTouchOnlyCheckbox');
    if (settingsHeaderTouchOnlyCheckbox) {
        settingsHeaderTouchOnlyCheckbox.addEventListener('change', () => {
            localStorage.setItem('r34_header_touch_only', settingsHeaderTouchOnlyCheckbox.checked ? 'true' : 'false');
            notifyHeaderSettings();
        });
    }
    const settingsHeaderTwoStepCheckbox = document.getElementById('settingsHeaderTwoStepCheckbox');
    if (settingsHeaderTwoStepCheckbox) {
        settingsHeaderTwoStepCheckbox.addEventListener('change', () => {
            localStorage.setItem('r34_header_two_step', settingsHeaderTwoStepCheckbox.checked ? 'true' : 'false');
            notifyHeaderSettings();
        });
    }
        
    // 9. Turso sync settings
    const settingsTursoSyncCheckbox = document.getElementById('settingsTursoSyncCheckbox');
    const settingsTursoUrl = document.getElementById('settingsTursoUrl');
    const settingsTursoToken = document.getElementById('settingsTursoToken');
    const settingsTursoSaveBtn = document.getElementById('settingsTursoSaveBtn');
    const settingsTursoStatusMsg = document.getElementById('settingsTursoStatusMsg');

    if (settingsTursoSyncCheckbox) {
        settingsTursoSyncCheckbox.addEventListener('change', () => {
            localStorage.setItem('r34_turso_sync_enabled', settingsTursoSyncCheckbox.checked ? 'true' : 'false');
            tursoSync.updateSettings(
                settingsTursoSyncCheckbox.checked,
                localStorage.getItem('r34_turso_url') || '',
                localStorage.getItem('r34_turso_token') || ''
            );
        });
    }

    if (settingsTursoSaveBtn) {
        settingsTursoSaveBtn.addEventListener('click', async () => {
            const url = settingsTursoUrl ? settingsTursoUrl.value.trim() : '';
            const token = settingsTursoToken ? settingsTursoToken.value.trim() : '';
            const setTursoStatus = (text, tone) => {
                if (!settingsTursoStatusMsg) return;
                settingsTursoStatusMsg.className = `settings-status-msg settings-status-msg--${tone}`;
                settingsTursoStatusMsg.textContent = text;
            };
        
            settingsTursoSaveBtn.disabled = true;
            setTursoStatus('Сохранение...', 'accent');
        
            // Always update local storage and tursoSync instance
            localStorage.setItem('r34_turso_url', url);
            localStorage.setItem('r34_turso_token', token);
            tursoSync.updateSettings(
                localStorage.getItem('r34_turso_sync_enabled') === 'true',
                url,
                token
            );
        
            // Always save to server configuration
            await saveTursoConfigToServer(url, token);
        
            settingsTursoSaveBtn.disabled = false;
        
            if (!url || !token) {
                setTursoStatus('✓ Настройки Turso очищены!', 'success');
                return;
            }
        
            setTursoStatus('Проверка соединения с Turso...', 'accent');
        
            const testRes = await tursoSync.testConnection(url, token);
            if (testRes.ok) {
                setTursoStatus('✓ Настройки сохранены! Соединение с Turso успешно.', 'success');
                tursoSync.initializeTables();
            } else {
                setTursoStatus('✓ Сохранено! (' + (testRes.error || 'проверьте параметры') + ')', 'warning');
            }
        });
    }

        // --- Обработчики кликов по кнопкам колонок ---
        if (settingsColumnsGroup) {
    settingsColumnsGroup.addEventListener('click', (e) => {
        const btn = e.target.closest('.col-btn');
        if (!btn) return;

        const colsVal = btn.getAttribute('data-cols');
        const num = parseInt(colsVal, 10);
        if (isNaN(num)) return;

        // Недоступная на этой ширине экрана кнопка не выбирается вообще —
        // только тост с объяснением. Раньше клик всё равно применял и
        // подсвечивал значение (просто урезанное при отрисовке), что
        // выглядело так, будто выбор сработал, хотя внешне ничего не
        // менялось.
        if (btn.classList.contains('col-btn-unavailable')) {
            const maxAllowed = getMaxAllowedColumns();
            showToast(`Ваш экран слишком мал для ${num} колонок — сейчас доступно максимум ${maxAllowed}`, 'warning');
            return;
        }

        if (appRefs.gallery && typeof appRefs.gallery.setColumns === 'function') {
            appRefs.gallery.setColumns(num, false);
        }
        updateColumnsSelectorUI(colsVal, false);
    });
        }

        // Инициализация колонок при первом запуске
        const initCols = localStorage.getItem('r34_gallery_cols') || '1';
        const initIsCustom = localStorage.getItem('r34_gallery_is_custom') === 'true';
        if (appRefs.gallery && typeof appRefs.gallery.setColumns === 'function') {
    appRefs.gallery.setColumns(parseInt(initCols, 10), initIsCustom);
        }
        updateColumnsSelectorUI(initCols, initIsCustom);
        applyPcOnlyDisabledState();

        // Порог, после которого экран урезает число колонок (gallery.js /
        // favoritesManager.js), зависит от ширины окна — при повороте телефона
        // или изменении размера окна на ПК какая-то из кнопок 1-5 может
        // перестать/начать помещаться, так что список disabled-кнопок держим
        // актуальным, а не только на момент открытия настроек.
        window.addEventListener('resize', debounce(() => {
    const savedCols = localStorage.getItem('r34_gallery_cols') || '1';
    const savedIsCustom = localStorage.getItem('r34_gallery_is_custom') === 'true';
    updateColumnsSelectorUI(savedCols, savedIsCustom);
        }, 200));

        // Изменение сортировки в настройках
        if (settingsSortSelect) {
    settingsSortSelect.addEventListener('change', () => {
        const val = settingsSortSelect.value;
        currentSort = val;
        setCurrentSort(val);
        localStorage.setItem('r34_current_sort', val);
        scrollToTopForFloatingSearch();
        
        updateLikesGroupVisibility();
        
        if (appRefs.galleryController) {
            appRefs.galleryController.page = 0;
            appRefs.galleryController.reachedEnd = false;
            appRefs.galleryController.isInitialLoad = true;
            if (appRefs.gallery) appRefs.gallery.realCount = undefined;
            if (appRefs.tagSearch) {
                appRefs.galleryController.immediateLoadPosts(appRefs.tagSearch.getTagsQuery(), false);
            }
        }
    });
        }

        // Совместить случайный поиск с лайками checkbox
        const settingsCombineRandomLikesCheckbox = document.getElementById('settingsCombineRandomLikesCheckbox');
        if (settingsCombineRandomLikesCheckbox) {
    settingsCombineRandomLikesCheckbox.addEventListener('change', () => {
        localStorage.setItem('r34_combine_random_likes', settingsCombineRandomLikesCheckbox.checked ? 'true' : 'false');
        updateLikesGroupVisibility();
        
        if (currentSort === 'random' && appRefs.galleryController && appRefs.tagSearch) {
            appRefs.galleryController.page = 0;
            appRefs.galleryController.reachedEnd = false;
            appRefs.galleryController.isInitialLoad = true;
            if (appRefs.gallery) appRefs.gallery.realCount = undefined;
            appRefs.galleryController.immediateLoadPosts(appRefs.tagSearch.getTagsQuery(), false);
        }
    });
        }

        // Изменение порога лайков
        let minLikesDebounceTimeout = null;
        if (settingsMinLikesInput) {
    settingsMinLikesInput.addEventListener('input', () => {
        let val = parseInt(settingsMinLikesInput.value, 10);
        if (isNaN(val) || val < 0) val = 0;
        localStorage.setItem('r34_min_likes', val.toString());
        
        const combineEnabled = settingsCombineRandomLikesCheckbox ? settingsCombineRandomLikesCheckbox.checked : (localStorage.getItem('r34_combine_random_likes') === 'true');
        if (currentSort === 'likes' || (currentSort === 'random' && combineEnabled)) {
            if (minLikesDebounceTimeout) clearTimeout(minLikesDebounceTimeout);
            minLikesDebounceTimeout = setTimeout(() => {
                if (appRefs.galleryController && appRefs.tagSearch) {
                    appRefs.galleryController.page = 0;
                    appRefs.galleryController.reachedEnd = false;
                    appRefs.galleryController.isInitialLoad = true;
                    if (appRefs.gallery) appRefs.gallery.realCount = undefined;
                    appRefs.galleryController.immediateLoadPosts(appRefs.tagSearch.getTagsQuery(), false);
                }
            }, 800);
        }
    });

    settingsMinLikesInput.addEventListener('change', () => {
        if (minLikesDebounceTimeout) {
            clearTimeout(minLikesDebounceTimeout);
            minLikesDebounceTimeout = null;
        }
        let val = parseInt(settingsMinLikesInput.value, 10);
        if (isNaN(val) || val < 0) val = 0;
        localStorage.setItem('r34_min_likes', val.toString());
        
        const combineEnabled = settingsCombineRandomLikesCheckbox ? settingsCombineRandomLikesCheckbox.checked : (localStorage.getItem('r34_combine_random_likes') === 'true');
        if (currentSort === 'likes' || (currentSort === 'random' && combineEnabled)) {
            if (appRefs.galleryController && appRefs.tagSearch) {
                appRefs.galleryController.page = 0;
                appRefs.galleryController.reachedEnd = false;
                appRefs.galleryController.isInitialLoad = true;
                if (appRefs.gallery) appRefs.gallery.realCount = undefined;
                appRefs.galleryController.immediateLoadPosts(appRefs.tagSearch.getTagsQuery(), false);
            }
        }
    });
        }

        // Минимальная длительность видео
        if (settingsMinDurationEnabledCheckbox) {
    settingsMinDurationEnabledCheckbox.addEventListener('change', () => {
        const enabled = settingsMinDurationEnabledCheckbox.checked;
        // «Только GIF» и фильтр длительности взаимоисключающие.
        const gifWasEnabled = !!settingsOnlyGifsCheckbox && settingsOnlyGifsCheckbox.checked;
        localStorage.setItem('r34_min_duration_enabled', enabled ? 'true' : 'false');
        if (enabled && gifWasEnabled) {
            settingsOnlyGifsCheckbox.checked = false;
            localStorage.setItem('r34_only_gifs', 'false');
        }
        updateDurationContainerUI(enabled);
        if (enabled && gifWasEnabled) {
            // Лента была загружена с тегом gif — перезагружаем её без него.
            scrollToTopForFloatingSearch();
            if (appRefs.gallery && typeof appRefs.gallery.updateCountDisplay === 'function') {
                appRefs.gallery.updateCountDisplay();
            }
            if (appRefs.galleryController && appRefs.tagSearch) {
                appRefs.galleryController.resetAndLoad(appRefs.tagSearch.getTagsQuery());
            }
            return;
        }
        if (appRefs.gallery && typeof appRefs.gallery.applyDurationFilter === 'function') {
            appRefs.gallery.applyDurationFilter();
        }
        if (appRefs.gallery && typeof appRefs.gallery.updateCountDisplay === 'function') {
            appRefs.gallery.updateCountDisplay();
        }
    });
        }

        if (settingsMinDurationInput) {
    settingsMinDurationInput.addEventListener('input', () => {
        let val = parseInt(settingsMinDurationInput.value, 10);
        if (isNaN(val)) val = 0;
        handleDurationChange(val);
    });

    settingsMinDurationInput.addEventListener('change', () => {
        let val = parseInt(settingsMinDurationInput.value, 10);
        if (isNaN(val)) val = 0;
        handleDurationChange(val);
    });
        }

        if (durationPresetBtns.length > 0) {
    durationPresetBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const val = parseInt(btn.getAttribute('data-val'), 10);
            handleDurationChange(val);
        });
    });
        }

        // HD Checkbox
        if (settingsHdCheckbox) {
    settingsHdCheckbox.addEventListener('change', () => {
        const isChecked = settingsHdCheckbox.checked;
        localStorage.setItem('r34_hd_enabled', isChecked ? 'true' : 'false');
        localStorage.setItem('r34_image_hd_enabled', isChecked ? 'true' : 'false');
        const settingsSaveDataCheckbox = document.getElementById('settingsSaveDataCheckbox');
        if (isChecked && settingsSaveDataCheckbox && settingsSaveDataCheckbox.checked) {
            settingsSaveDataCheckbox.checked = false;
            localStorage.setItem('r34_save_data', 'false');
        }
        // Reload all media containers to apply new quality setting
        document.querySelectorAll('.media-container').forEach(container => {
            container.dataset.loaded = "0";
            if (appRefs.gallery && appRefs.gallery.observer) {
                appRefs.gallery.observer.unobserve(container);
                appRefs.gallery.observer.observe(container);
            }
        });
    });
        }

        // Save Data Checkbox
        const settingsSaveDataCheckbox = document.getElementById('settingsSaveDataCheckbox');
        if (settingsSaveDataCheckbox) {
    settingsSaveDataCheckbox.addEventListener('change', () => {
        const isChecked = settingsSaveDataCheckbox.checked;
        localStorage.setItem('r34_save_data', isChecked ? 'true' : 'false');
        if (isChecked && settingsHdCheckbox && settingsHdCheckbox.checked) {
            settingsHdCheckbox.checked = false;
            localStorage.setItem('r34_hd_enabled', 'false');
            localStorage.setItem('r34_image_hd_enabled', 'false');
        }
        // Reload all media containers to apply new quality setting
        document.querySelectorAll('.media-container').forEach(container => {
            container.dataset.loaded = "0";
            if (appRefs.gallery && appRefs.gallery.observer) {
                appRefs.gallery.observer.unobserve(container);
                appRefs.gallery.observer.observe(container);
            }
        });
    });
        }

        // Только GIF
        if (settingsOnlyGifsCheckbox) {
    settingsOnlyGifsCheckbox.addEventListener('change', () => {
        const enabled = settingsOnlyGifsCheckbox.checked;
        // «Только GIF» и фильтр длительности взаимоисключающие.
        if (enabled) {
            if (settingsMinDurationEnabledCheckbox && settingsMinDurationEnabledCheckbox.checked) {
                settingsMinDurationEnabledCheckbox.checked = false;
            }
            localStorage.setItem('r34_min_duration_enabled', 'false');
            updateDurationContainerUI(false);
        }
        localStorage.setItem('r34_only_gifs', enabled ? 'true' : 'false');
        scrollToTopForFloatingSearch();
        if (appRefs.gallery && typeof appRefs.gallery.applyDurationFilter === 'function') {
            appRefs.gallery.applyDurationFilter();
        }
        if (appRefs.gallery && typeof appRefs.gallery.updateCountDisplay === 'function') {
            appRefs.gallery.updateCountDisplay();
        }
        if (appRefs.galleryController && appRefs.tagSearch) {
            appRefs.galleryController.resetAndLoad(appRefs.tagSearch.getTagsQuery());
        }
    });
        }

        // Автослайд
        if (settingsAutoSlideCheckbox) {
    settingsAutoSlideCheckbox.addEventListener('change', () => {
        localStorage.setItem('r34_auto_slide', settingsAutoSlideCheckbox.checked ? 'true' : 'false');
        if (appRefs.galleryApp && typeof appRefs.galleryApp.updateAutoSlide === 'function') {
            appRefs.galleryApp.updateAutoSlide();
        }
    });
        }

        if (settingsAutoVideoSlideCheckbox) {
    settingsAutoVideoSlideCheckbox.addEventListener('change', () => {
        localStorage.setItem('r34_auto_video_slide', settingsAutoVideoSlideCheckbox.checked ? 'true' : 'false');
    });
        }

        const settingsAutoSlideInterval = document.getElementById('settingsAutoSlideInterval');
        if (settingsAutoSlideInterval) {
    settingsAutoSlideInterval.addEventListener('change', () => {
        let val = parseInt(settingsAutoSlideInterval.value, 10);
        if (isNaN(val) || val < 1) val = 5;
        localStorage.setItem('r34_auto_slide_interval', val);
        if (appRefs.galleryApp && typeof appRefs.galleryApp.updateAutoSlide === 'function') {
            appRefs.galleryApp.updateAutoSlide();
        }
    });
        }

        if (settingsLongImageCheckbox) {
    settingsLongImageCheckbox.addEventListener('change', () => {
        localStorage.setItem('r34_long_image_protection', settingsLongImageCheckbox.checked ? 'true' : 'false');
    });
        }

        if (settingsLowPowerCheckbox) {
    settingsLowPowerCheckbox.addEventListener('change', () => {
        const enabled = settingsLowPowerCheckbox.checked;
        localStorage.setItem('r34_low_power_mode', enabled ? 'true' : 'false');
        localStorage.setItem('r34_reduced_motion', enabled ? 'true' : 'false');
        localStorage.setItem('r34_fast_open_mode', enabled ? 'true' : 'false');
        
        applyThemeSettings();
        if (appRefs.gallery && typeof appRefs.gallery.updateLowPowerMode === 'function') {
            appRefs.gallery.updateLowPowerMode(enabled);
        }
        if (appRefs.gallery && typeof appRefs.gallery.applyColumnsStyle === 'function') {
            appRefs.gallery.applyColumnsStyle();
        }
    });
        }

        if (settingsPuzzlePerformanceCheckbox) {
    settingsPuzzlePerformanceCheckbox.addEventListener('change', () => {
        localStorage.setItem('r34_puzzle_perf_mode', settingsPuzzlePerformanceCheckbox.checked ? 'true' : 'false');
    });
        }

        if (settingsPreloadSelect) {
    settingsPreloadSelect.addEventListener('change', () => {
        const value = settingsPreloadSelect.value || 'near';
        localStorage.setItem('r34_preload_mode', value);
        if (appRefs.gallery && typeof appRefs.gallery.setPreloadMode === 'function') {
            appRefs.gallery.setPreloadMode(value);
        }
    });
        }

        const settingsScrollModeSelect = document.getElementById('settingsScrollModeSelect');
        if (settingsScrollModeSelect) {
    settingsScrollModeSelect.addEventListener('change', () => {
        const value = settingsScrollModeSelect.value || 'infinite';
        localStorage.setItem('r34_scroll_mode', value);
        scrollToTopForFloatingSearch();
        
        if (appRefs.galleryController) {
            appRefs.galleryController.page = 0;
        }
        if (appRefs.gallery) appRefs.gallery.favoritesPage = 0;

        const modeProfileBtn = document.getElementById('modeProfileBtn');
        const isProfileActive = modeProfileBtn && modeProfileBtn.classList.contains('active');

        if (isProfileActive) {
            if (appRefs.gallery && typeof appRefs.gallery.renderProfileFavorites === 'function') {
                appRefs.gallery.renderProfileFavorites();
            }
        } else if (appRefs.galleryController && appRefs.tagSearch) {
            appRefs.galleryController.immediateLoadPosts(appRefs.tagSearch.getTagsQuery(), false);
        }
    });
        }

        if (settingsDeveloperModeCheckbox) {
    settingsDeveloperModeCheckbox.addEventListener('change', () => {
        const enabled = settingsDeveloperModeCheckbox.checked;
        // Панель живёт в components/devPanel.js и сама знает, как себя
        // показать и запомнить флаг. Пишем localStorage только как
        // запасной путь: в приватном режиме setItem может бросить
        // исключение, и тогда тумблер молча не сработал бы.
        if (appRefs.devPanel && typeof appRefs.devPanel.setEnabled === 'function') {
            appRefs.devPanel.setEnabled(enabled);
        } else if (typeof appRefs.ensureDevPanel === 'function') {
            appRefs.ensureDevPanel().setEnabled(enabled);
        } else {
            try {
                localStorage.setItem('r34_dev_mode', enabled ? 'true' : 'false');
            } catch (e) {
                /* хранилище недоступно — панель включится только в этой сессии */
            }
            if (appRefs.gallery && typeof appRefs.gallery.updateDeveloperPanel === 'function') {
                appRefs.gallery.updateDeveloperPanel();
            }
        }
    });
        }

        // Разворачивание живого предпросмотра на весь экран. .preview-wrapper
        // внутри модалки ограничен её backdrop-filter (создаёт containing block
        // для position:fixed) и overflow:hidden — обычный position:fixed внутри
        // просто обрезался бы по рамке модалки. Поэтому на разворот сам узел
        // переносится в document.body (тот же портал-приём, что и у
        // customDropdown.js), а при сворачивании возвращается ровно на своё
        // место — это тот же DOM-узел, а не копия, так что живой предпросмотр
        // продолжает реагировать на слайдеры без каких-либо дополнительных швов.
        const previewExpandBtn = document.getElementById('settingsPreviewExpandBtn');
        const previewCloseBtn = document.getElementById('settingsPreviewCloseBtn');
        const previewWrapperEl = document.querySelector('.preview-wrapper');
        if (previewExpandBtn && previewCloseBtn && previewWrapperEl) {
    let previewAnchor = null;
    let previewBackdrop = null;

    const closePreviewFullscreen = () => {
        if (!previewWrapperEl.classList.contains('preview-fullscreen-active')) return;
        previewWrapperEl.classList.remove('preview-fullscreen-active');
        if (previewAnchor && previewAnchor.parentNode) {
            previewAnchor.parentNode.insertBefore(previewWrapperEl, previewAnchor);
        }
        if (previewBackdrop) {
            previewBackdrop.remove();
            previewBackdrop = null;
        }
        document.dispatchEvent(new CustomEvent('r34:modals-changed'));
    };

    previewExpandBtn.addEventListener('click', () => {
        mountLivePreview();
        previewAnchor = document.createComment('preview-wrapper-anchor');
        previewWrapperEl.parentNode.insertBefore(previewAnchor, previewWrapperEl);

        previewBackdrop = document.createElement('div');
        previewBackdrop.className = 'preview-fullscreen-backdrop';
        previewBackdrop.addEventListener('click', closePreviewFullscreen);
        document.body.appendChild(previewBackdrop);

        document.body.appendChild(previewWrapperEl);
        previewWrapperEl.classList.add('preview-fullscreen-active');
        document.dispatchEvent(new CustomEvent('r34:modals-changed'));
    });

    previewCloseBtn.addEventListener('click', closePreviewFullscreen);
    collapsePreviewFullscreen = closePreviewFullscreen;

    // Esc сначала сворачивает превью, а не закрывает модалку под ним —
    // тот же приём (capture + stopPropagation), что и в customDropdown.js.
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && previewWrapperEl.classList.contains('preview-fullscreen-active')) {
            e.stopPropagation();
            closePreviewFullscreen();
        }
    }, true);
        }

        // 10. Кнопка сброса оформления (во вкладке «Оформление»)
        const settingsResetAppearanceBtn = document.getElementById('settingsResetAppearanceBtn');
        if (settingsResetAppearanceBtn) {
    settingsResetAppearanceBtn.addEventListener('click', async () => {
        const confirmed = await showConfirmModal('Сбросить оформление', 'Вы уверены, что хотите вернуть все параметры оформления и стилей к значениям по умолчанию?');
        if (!confirmed) {
            return;
        }
        if (typeof stopDemoScrollImpl === 'function') stopDemoScrollImpl();

        const appearanceDefaults = {
            'r34_theme_accent': 'pink',
            'r34_theme_bg': 'auto',
            'r34_media_radius': '20',
            'r34_media_gap': '24',
            'r34_col_width': '300',
            'r34_hover_style': 'glow',
            'r34_font_style': 'sans',
            'r34_base_font_size': '16',
            'r34_scrollbar_width': '8',
            'r34_scrollbar_thumb_color': 'rgba(255, 255, 255, 0.16)',
            'r34_custom_logo_text': '',
            'r34_card_border_width': '1',
            'r34_card_border_color': 'var(--glass-border)',
            'r34_card_transition_speed': '300',
            'r34_card_glow_intensity': '45',
            'r34_tag_size': '11',
            'r34_tags_only_on_hover': 'false',
            'r34_card_tags_display': 'true',
            'r34_header_style': 'glass',
            'r34_header_behavior': 'smart',
            'r34_header_reveal_threshold': 'auto',
            'r34_header_touch_only': 'true',
            'r34_header_two_step': 'false'
        };

        Object.keys(appearanceDefaults).forEach(key => localStorage.setItem(key, appearanceDefaults[key]));
        localStorage.removeItem('r34_forced_width');
        localStorage.removeItem('r34_forced_height');

        // Очищаем экспертные настройки
        const expertKeys = Object.keys(localStorage).filter(k => k.startsWith('r34_expert_'));
        expertKeys.forEach(k => localStorage.removeItem(k));
        const expertEditor = getExpertStylesEditor();
        if (expertEditor && typeof expertEditor.renderEditor === 'function') {
            document.documentElement.style.cssText = document.documentElement.style.cssText.replace(/--[\w-]+\s*:[^;]+;?/g, '');
            expertEditor.renderEditor();
        }

        applyThemeSettings();
        syncAccentControls();
        syncBgControls('auto');

        const appearanceInputs = [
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

        appearanceInputs.forEach(input => {
            const el = document.getElementById(input.id);
            if (el) {
                el.value = input.value;
                if (input.id.includes('Input') && typeof setRangeGradient === 'function') {
                    setRangeGradient(el);
                }
            }
        });

        const appearanceLabels = [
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
        appearanceLabels.forEach(lbl => {
            const el = document.getElementById(lbl.id);
            if (el) el.textContent = lbl.text;
        });

        const cardTagsCheckbox = document.getElementById('settingsCardTagsCheckbox');
        if (cardTagsCheckbox) {
            cardTagsCheckbox.checked = true;
        }

        const tagsOnHoverCheckbox = document.getElementById('settingsTagsOnHoverCheckbox');
        if (tagsOnHoverCheckbox) {
            tagsOnHoverCheckbox.checked = false;
        }

        const headerTouchOnlyCheckbox = document.getElementById('settingsHeaderTouchOnlyCheckbox');
        if (headerTouchOnlyCheckbox) {
            headerTouchOnlyCheckbox.checked = true;
        }
        const headerTwoStepCheckbox = document.getElementById('settingsHeaderTwoStepCheckbox');
        if (headerTwoStepCheckbox) {
            headerTwoStepCheckbox.checked = false;
        }
        notifyHeaderSettings();

        showToast('Оформление сброшено к значениям по умолчанию', 'success');
    });
        }
    return {
        collapsePreviewFullscreen,
        syncAccentControls,
        syncBgControls,
        getCurrentSort: () => currentSort,
        setCurrentSort: value => {
            currentSort = value;
            setCurrentSort(value);
        }
    };
}
