import { icon } from '../../icons.js';
import { setRangeGradient } from '../../utils.js';
import { copyText } from '../../clipboard.js';
import { applyThemeSettings, setAccent, setBackground, syncScrollbarStyles } from '../../theme/themeManager.js?v=2.0.1';
import { showConfirmModal } from '../../modals/confirmModal.js?v=1.0.1';
import { defaultVariables, categoryMap, RANGE_SPECS, COLOR_TOKEN_MODE, QUICK_CHIPS } from './expertVariableDefinitions.js';
import { parseColorString, rgbToHex, formatColorValue, resolveColorForPicker, parseNumericToken, getVariableGenerators, getVariableDocs } from './expertVariableUtils.js';

export function renderExpertEditor(editor) {
    const applyAccentColor = (value) => {
        setAccent(value);
    };

        editor.variablesList.innerHTML = '';

        if (editor._resizeHandler) {
            window.removeEventListener('resize', editor._resizeHandler);
            editor._resizeHandler = null;
        }

        if (!document.getElementById('expert-live-styles')) {
            const style = document.createElement('style');
            style.id = 'expert-live-styles';
            style.textContent = `
                @keyframes livePulseGlow {
                    0%, 100% { box-shadow: 0 0 10px var(--accent-glow), 0 0 20px var(--accent-glow); transform: scale(1); }
                    50% { box-shadow: 0 0 28px var(--accent-glow), 0 0 50px var(--accent-glow); transform: scale(1.03); }
                }
                @keyframes liveMovingGradient {
                    0% { background-position: 0% 50%; }
                    50% { background-position: 100% 50%; }
                    100% { background-position: 0% 50%; }
                }
                .expert-scrollbar-demo::-webkit-scrollbar {
                    width: var(--scrollbar-width, 8px);
                    height: var(--scrollbar-width, 8px);
                }
                .expert-scrollbar-demo::-webkit-scrollbar-track {
                    background: rgba(0, 0, 0, 0.3);
                    border-radius: 4px;
                }
                .expert-scrollbar-demo::-webkit-scrollbar-thumb {
                    background: var(--scrollbar-thumb-color, rgba(255, 255, 255, 0.2));
                    border-radius: 4px;
                }
            `;
            document.head.appendChild(style);
        }

        let activeCategory = 'all';
        let onlyModified = false;
        let searchQuery = '';

        const controlsDiv = document.createElement('div');
        controlsDiv.className = 'expert-controls-bar';

        // Top row
        const topRow = document.createElement('div');
        topRow.className = 'expert-controls-top';

        const searchInput = document.createElement('input');
        searchInput.type = 'search';
        searchInput.className = 'expert-search-input';
        const updateSearchPlaceholder = () => {
            searchInput.placeholder = window.innerWidth <= 640 ? 'Поиск переменных...' : 'Поиск переменных (accent, radius, font)...';
        };
        updateSearchPlaceholder();
        editor._resizeHandler = updateSearchPlaceholder;
        window.addEventListener('resize', editor._resizeHandler, { passive: true });
        searchInput.setAttribute('aria-label', 'Поиск CSS-переменных');

        const actionsWrap = document.createElement('div');
        actionsWrap.className = 'expert-controls-actions';

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'expert-preset-btn expert-copy-btn';
        copyBtn.innerHTML = `${icon('copy', { size: 14 })}<span>Скопировать как CSS</span>`;
        copyBtn.title = 'Скопировать текущие переопределения переменных как CSS-код';
        copyBtn.addEventListener('click', async () => {
            const overrides = Object.keys(defaultVariables)
                .map(varName => {
                    const saved = localStorage.getItem('r34_expert_' + varName);
                    if (saved) return `  ${varName}: ${saved};`;
                    if (varName === '--accent') {
                        const themeAccent = localStorage.getItem('r34_theme_accent') || 'pink';
                        if (themeAccent !== 'pink') {
                            const computedAccent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
                            if (computedAccent) return `  --accent: ${computedAccent};`;
                        }
                    }
                    return null;
                })
                .filter(Boolean);

            const cssText = overrides.length > 0
                ? `:root {\n${overrides.join('\n')}\n}`
                : '';

            const original = copyBtn.innerHTML;
            if (!cssText) {
                copyBtn.innerHTML = '<span>Нет изменённых переменных</span>';
            } else {
                try {
                    if (!(await copyText(cssText))) throw new Error('copy failed');
                    copyBtn.innerHTML = `${icon('check', { size: 14 })}<span>Скопировано!</span>`;
                } catch (_) {
                    copyBtn.innerHTML = '<span>Не удалось скопировать</span>';
                }
            }
            setTimeout(() => { copyBtn.innerHTML = original; }, 1800);
        });

        const resetBtn = document.createElement('button');
        resetBtn.type = 'button';
        resetBtn.className = 'expert-reset-btn';
        resetBtn.innerHTML = `${icon('rotateCcw', { size: 14 })}<span>Сбросить все настройки</span>`;
        resetBtn.title = 'Сбросить все экспертные переменные к значениям по умолчанию';
        resetBtn.addEventListener('click', async () => {
            const confirmed = await showConfirmModal('Сбросить настройки', 'Сбросить все экспертные настройки стиля к значениям по умолчанию?');
            if (confirmed) {
                Object.keys(defaultVariables).forEach(varName => {
                    localStorage.removeItem('r34_expert_' + varName);
                    document.documentElement.style.removeProperty(varName);
                    editor.applyAdaptiveText(varName, defaultVariables[varName].val);
                });
                syncScrollbarStyles();
                applyThemeSettings();
                editor.renderEditor();
            }
        });

        actionsWrap.appendChild(copyBtn);
        actionsWrap.appendChild(resetBtn);

        topRow.appendChild(searchInput);
        topRow.appendChild(actionsWrap);
        controlsDiv.appendChild(topRow);

        // Presets row with visual swatches
        const presetsRow = document.createElement('div');
        presetsRow.className = 'expert-presets-row';
        const presetsLabel = document.createElement('span');
        presetsLabel.className = 'expert-presets-label';
        presetsLabel.textContent = 'Пресеты:';
        presetsRow.appendChild(presetsLabel);

        const presets = [
            { name: 'Стандарт (Розовый)', accent: '#ff3b6b', swatchBg: '#0c0d12' },
            { name: 'Киберпанк (Неон)', accent: '#00f0ff', swatchBg: '#081218' },
            { name: 'Изумрудный', accent: '#10b981', swatchBg: '#081410' },
            { name: 'Светлая тема', accent: '#6366f1', bg: '#f8fafc', swatchBg: '#f8fafc' }
        ];

        const currentAccent = (localStorage.getItem('r34_theme_accent') || 'pink').toLowerCase();
        const currentBg = (localStorage.getItem('r34_theme_bg') || 'auto').toLowerCase();

        presets.forEach(preset => {
            const pBtn = document.createElement('button');
            pBtn.type = 'button';
            pBtn.className = 'expert-preset-btn';
            const isActivePreset = (
                (preset.accent === '#ff3b6b' && (currentAccent === 'pink' || currentAccent === '#ff3b6b') && currentBg === 'auto') ||
                (currentAccent === preset.accent.toLowerCase() && currentBg === (preset.bg || 'auto').toLowerCase())
            );
            pBtn.classList.toggle('is-active', isActivePreset);

            const swatch = document.createElement('span');
            swatch.className = 'expert-preset-swatch';
            swatch.style.background = `linear-gradient(135deg, ${preset.accent} 55%, ${preset.swatchBg} 55%)`;

            const pText = document.createElement('span');
            pText.textContent = preset.name;

            pBtn.appendChild(swatch);
            pBtn.appendChild(pText);
            pBtn.addEventListener('click', () => {
                applyAccentColor(preset.accent);
                const presetBg = preset.bg || 'auto';
                setBackground(presetBg);
                editor.renderEditor();
            });
            presetsRow.appendChild(pBtn);
        });
        controlsDiv.appendChild(presetsRow);

        // Categories + Modified filter row
        const categories = [
            { id: 'all', name: 'Все переменные' },
            { id: 'colors', name: 'Цвета & Темы' },
            { id: 'layout', name: 'Сетка & Карточки' },
            { id: 'typography', name: 'Шрифты & Текст' },
            { id: 'effects', name: 'Эффекты & Анимация' }
        ];

        const categoryBar = document.createElement('div');
        categoryBar.className = 'expert-pills-row';

        const categoryBtns = {};
        categories.forEach(cat => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'expert-pill';
            btn.classList.toggle('active', cat.id === activeCategory);
            btn.textContent = cat.name;

            btn.addEventListener('click', () => {
                activeCategory = cat.id;
                Object.keys(categoryBtns).forEach(k => {
                    categoryBtns[k].classList.toggle('active', k === activeCategory);
                });
                renderVariables();
            });

            categoryBtns[cat.id] = btn;
            categoryBar.appendChild(btn);
        });

        const modifiedFilterBtn = document.createElement('button');
        modifiedFilterBtn.type = 'button';
        modifiedFilterBtn.className = 'expert-pill expert-modified-pill';
        const modifiedTextSpan = document.createElement('span');
        modifiedTextSpan.textContent = 'Изменённые';
        const modifiedCountBadge = document.createElement('span');
        modifiedCountBadge.className = 'expert-count-badge';
        modifiedFilterBtn.appendChild(modifiedTextSpan);
        modifiedFilterBtn.appendChild(modifiedCountBadge);

        const updateModifiedBadge = () => {
            const modCount = editor._getModifiedCount();
            modifiedCountBadge.textContent = String(modCount);
            modifiedFilterBtn.classList.toggle('has-items', modCount > 0);
        };
        updateModifiedBadge();

        modifiedFilterBtn.addEventListener('click', () => {
            onlyModified = !onlyModified;
            modifiedFilterBtn.classList.toggle('active', onlyModified);
            modifiedFilterBtn.setAttribute('aria-pressed', onlyModified ? 'true' : 'false');
            renderVariables();
        });
        modifiedFilterBtn.setAttribute('aria-pressed', 'false');
        categoryBar.appendChild(modifiedFilterBtn);

        controlsDiv.appendChild(categoryBar);
        editor.variablesList.appendChild(controlsDiv);

        // Внешние генераторы — компактный спойлер
        const generatorsSpoiler = document.createElement('div');
        generatorsSpoiler.className = 'expert-generators-spoiler';

        const generatorsToggle = document.createElement('button');
        generatorsToggle.type = 'button';
        generatorsToggle.className = 'expert-generators-toggle';
        generatorsToggle.setAttribute('aria-expanded', 'false');
        generatorsToggle.innerHTML = `
            <span class="expert-generators-toggle-left">
                <span class="expert-generators-icon">${icon('globe', { size: 15 })}</span>
                <span>Внешние генераторы</span>
            </span>
            <svg class="expert-generators-chevron" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
        `;

        const toolsBlock = document.createElement('div');
        toolsBlock.className = 'expert-generators-body';
        toolsBlock.hidden = true;

        const toolLink = (url, iconName, label) =>
            `<a href="${url}" target="_blank" rel="noopener noreferrer" class="expert-generator-link">${icon(iconName, { size: 14 })}<span>${label}</span></a>`;

        toolsBlock.innerHTML = `
            <div class="expert-generators-desc">
                Инструменты для подбора идеальных палитр, градиентов, эффекта стекла, теней и шрифтов:
            </div>
            <div class="expert-generators-links">
                ${toolLink('https://coolors.co', 'palette', 'Coolors (Палитры)')}
                ${toolLink('https://www.realtimecolors.com', 'eye', 'Realtime Colors')}
                ${toolLink('https://cssgradient.io', 'rainbow', 'CSS Gradient')}
                ${toolLink('https://css.glass', 'glass', 'Glassmorphism')}
                ${toolLink('https://css-generators.com', 'sparkles', 'CSS Generators')}
                ${toolLink('https://shadows.brumm.af', 'box', 'Brumm Box Shadow')}
                ${toolLink('https://fonts.google.com', 'type', 'Google Fonts')}
                ${toolLink('https://webaim.org/resources/contrastchecker/', 'contrast', 'WebAIM Contrast')}
                ${toolLink('https://uiverse.io', 'wand', 'Uiverse.io (UI)')}
            </div>
        `;

        generatorsToggle.addEventListener('click', () => {
            const isOpen = toolsBlock.hidden;
            toolsBlock.hidden = !isOpen;
            generatorsToggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
            generatorsSpoiler.classList.toggle('is-open', isOpen);
        });

        generatorsSpoiler.appendChild(generatorsToggle);
        generatorsSpoiler.appendChild(toolsBlock);
        editor.variablesList.appendChild(generatorsSpoiler);

        const listContainer = document.createElement('div');
        listContainer.className = 'expert-variables-grid';
        listContainer.addEventListener('click', (e) => {
            const demoEl = e.target.closest('.expert-hover-demo');
            if (!demoEl) return;
            demoEl.classList.toggle('is-demo-active');
        });
        editor.variablesList.appendChild(listContainer);

        const renderVariables = () => {
            listContainer.innerHTML = '';
            let count = 0;
            updateModifiedBadge();

            Object.keys(defaultVariables).forEach(varName => {
                const savedValue = localStorage.getItem('r34_expert_' + varName);
                const itemCat = categoryMap[varName] || 'colors';

                if (activeCategory !== 'all' && itemCat !== activeCategory) {
                    return;
                }

                if (onlyModified && !savedValue) {
                    return;
                }

                if (searchQuery) {
                    const q = searchQuery.toLowerCase();
                    const desc = (defaultVariables[varName].desc || '').toLowerCase();
                    if (!varName.toLowerCase().includes(q) && !desc.includes(q)) {
                        return;
                    }
                }

                count++;

                if (savedValue) {
                    document.documentElement.style.setProperty(varName, savedValue);
                }

                const defVal = defaultVariables[varName].val;
                const activeThemeAccent = varName === '--accent'
                    ? (getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || defVal)
                    : null;
                const currentVal = savedValue || activeThemeAccent || defVal;

                const row = document.createElement('div');
                row.className = 'expert-card-row';
                row.classList.toggle('is-modified', Boolean(savedValue));

                const labelContainer = document.createElement('div');
                labelContainer.className = 'expert-card-meta';

                const labelRow = document.createElement('div');
                labelRow.className = 'expert-card-top';

                const nameGroup = document.createElement('div');
                nameGroup.className = 'expert-name-group';

                const label = document.createElement('label');
                label.className = 'expert-var-name';
                label.textContent = varName;

                const modBadge = document.createElement('span');
                modBadge.className = 'expert-modified-badge';
                modBadge.textContent = 'Изменено';
                modBadge.hidden = !savedValue;

                nameGroup.appendChild(label);
                nameGroup.appendChild(modBadge);

                const topActions = document.createElement('div');
                topActions.className = 'expert-card-top-actions';

                const singleResetBtn = document.createElement('button');
                singleResetBtn.type = 'button';
                singleResetBtn.className = 'expert-single-reset-btn';
                singleResetBtn.innerHTML = icon('rotateCcw', { size: 14 });
                singleResetBtn.title = 'Сбросить переменную';
                singleResetBtn.setAttribute('aria-label', 'Сбросить переменную');
                singleResetBtn.hidden = !savedValue;

                const infoBtn = document.createElement('button');
                infoBtn.type = 'button';
                infoBtn.className = 'expert-info-btn';
                infoBtn.setAttribute('aria-expanded', 'false');
                infoBtn.textContent = 'Пример и справка';
                infoBtn.title = 'Показать примеры и описание';

                topActions.appendChild(singleResetBtn);
                topActions.appendChild(infoBtn);
                labelRow.appendChild(nameGroup);
                labelRow.appendChild(topActions);

                const desc = document.createElement('div');
                desc.className = 'expert-var-desc';
                desc.textContent = defaultVariables[varName].desc;

                const docs = getVariableDocs(varName);
                const gens = getVariableGenerators(varName);
                let genContainer = null;
                if ((docs && docs.length > 0) || (gens && gens.length > 0)) {
                    genContainer = document.createElement('div');
                    genContainer.className = 'expert-links-container';

                    const genTitle = document.createElement('span');
                    genTitle.className = 'expert-links-title';
                    genTitle.innerHTML = icon('link', { size: 12 }) + ' Документация и источники:';
                    genContainer.appendChild(genTitle);

                    const linksRow = document.createElement('div');
                    linksRow.className = 'expert-links-row';

                    (docs || []).forEach(d => {
                        const link = document.createElement('a');
                        link.href = d.url;
                        link.target = '_blank';
                        link.rel = 'noopener noreferrer';
                        link.className = 'expert-link-item expert-link-docs';
                        link.innerHTML = icon('book', { size: 12 }) + ' ' + d.name;
                        linksRow.appendChild(link);
                    });

                    (gens || []).forEach(g => {
                        const link = document.createElement('a');
                        link.href = g.url;
                        link.target = '_blank';
                        link.rel = 'noopener noreferrer';
                        link.className = 'expert-link-item expert-link-tools';
                        link.innerHTML = icon('wand', { size: 12 }) + ' ' + g.name;
                        linksRow.appendChild(link);
                    });

                    genContainer.appendChild(linksRow);
                }

                const helpBox = document.createElement('div');
                helpBox.className = 'expert-help-panel';
                helpBox.innerHTML = defaultVariables[varName].help;

                infoBtn.addEventListener('click', () => {
                    const isHidden = helpBox.style.display === 'none' || !helpBox.style.display;
                    helpBox.style.display = isHidden ? 'block' : 'none';
                    infoBtn.classList.toggle('active', isHidden);
                    infoBtn.setAttribute('aria-expanded', isHidden ? 'true' : 'false');
                });

                labelContainer.appendChild(labelRow);
                labelContainer.appendChild(desc);
                if (genContainer) labelContainer.appendChild(genContainer);
                labelContainer.appendChild(helpBox);

                // Controls section: direct visual controls + raw CSS input
                const controlsWrap = document.createElement('div');
                controlsWrap.className = 'expert-controls-wrap';

                const inputWrapper = document.createElement('div');
                inputWrapper.className = 'expert-input-row';

                const input = document.createElement('input');
                input.type = 'text';
                input.className = 'expert-var-input';
                input.value = currentVal;
                input.placeholder = defVal;
                input.setAttribute('aria-label', varName);

                let colorPicker = null;
                let alphaSlider = null;
                let alphaReadout = null;
                let rangeSlider = null;
                let rangeBadge = null;
                let chipsEls = [];

                const colorMode = COLOR_TOKEN_MODE[varName] || null;
                const rangeSpec = RANGE_SPECS[varName] || null;
                const quickChips = QUICK_CHIPS[varName] || null;

                const markModifiedState = (isCustom) => {
                    row.classList.toggle('is-modified', isCustom);
                    modBadge.hidden = !isCustom;
                    singleResetBtn.hidden = !isCustom;
                    updateModifiedBadge();
                };

                const syncVisualControlsFromText = (valText) => {
                    if (colorPicker && colorMode) {
                        const parsed = resolveColorForPicker(varName, valText);
                        colorPicker.value = rgbToHex(parsed.r, parsed.g, parsed.b);
                        if (alphaSlider && alphaReadout) {
                            const pct = Math.round(parsed.a * 100);
                            alphaSlider.value = String(pct);
                            alphaReadout.textContent = `${pct}%`;
                            setRangeGradient(alphaSlider);
                        }
                    }
                    if (rangeSlider && rangeSpec) {
                        const num = parseNumericToken(valText, rangeSpec);
                        if (num !== null) {
                            const clamped = Math.max(rangeSpec.min, Math.min(rangeSpec.max, num));
                            rangeSlider.value = String(clamped);
                            if (rangeBadge) rangeBadge.textContent = `${clamped}${rangeSpec.unit}`;
                            setRangeGradient(rangeSlider);
                        }
                    }
                    if (chipsEls.length > 0) {
                        const norm = valText.trim();
                        chipsEls.forEach(({ btn, val }) => {
                            btn.classList.toggle('active', norm === val.trim());
                        });
                    }
                };

                const commitValue = (rawNextVal, { save = true, syncControls = true } = {}) => {
                    const trimmed = rawNextVal.trim();
                    const activeVal = trimmed || defVal;
                    input.value = activeVal;

                    if (varName === '--accent') {
                        if (/^#([0-9a-f]{3}){1,2}$/i.test(activeVal)) {
                            applyAccentColor(activeVal);
                        } else {
                            document.documentElement.style.setProperty(varName, activeVal);
                        }
                        markModifiedState(Boolean(trimmed && trimmed.toLowerCase() !== defVal.toLowerCase()));
                        if (syncControls) syncVisualControlsFromText(activeVal);
                        return;
                    }

                    document.documentElement.style.setProperty(varName, activeVal);
                    editor._syncVariableEffects(varName, activeVal);

                    const isCustom = Boolean(save && trimmed && trimmed !== defVal);
                    if (isCustom) {
                        localStorage.setItem('r34_expert_' + varName, trimmed);
                    } else {
                        localStorage.removeItem('r34_expert_' + varName);
                    }
                    markModifiedState(isCustom);
                    if (syncControls) syncVisualControlsFromText(activeVal);
                };

                if (colorMode) {
                    const initialColor = resolveColorForPicker(varName, currentVal);
                    colorPicker = document.createElement('input');
                    colorPicker.type = 'color';
                    colorPicker.className = 'expert-color-picker';
                    colorPicker.value = rgbToHex(initialColor.r, initialColor.g, initialColor.b);
                    colorPicker.title = 'Выбрать цвет на палитре';
                    colorPicker.setAttribute('aria-label', `${varName} палитра`);

                    colorPicker.addEventListener('input', () => {
                        const picked = parseColorString(colorPicker.value);
                        if (!picked) return;
                        if (colorMode === 'hex') {
                            commitValue(colorPicker.value, { syncControls: false });
                            return;
                        }
                        const alpha = alphaSlider ? parseInt(alphaSlider.value, 10) / 100 : initialColor.a;
                        const preferHex = alpha >= 1 && currentVal.trim().startsWith('#');
                        const formatted = formatColorValue(picked.r, picked.g, picked.b, alpha, preferHex);
                        commitValue(formatted, { syncControls: false });
                    });

                    inputWrapper.appendChild(colorPicker);
                }

                inputWrapper.appendChild(input);
                controlsWrap.appendChild(inputWrapper);

                // Alpha slider for translucent color tokens
                if (colorMode === 'rgba') {
                    const initialColor = resolveColorForPicker(varName, currentVal);
                    const alphaPct = Math.round(initialColor.a * 100);

                    const alphaRow = document.createElement('div');
                    alphaRow.className = 'expert-slider-row';

                    const alphaLabel = document.createElement('span');
                    alphaLabel.className = 'expert-slider-label';
                    alphaLabel.textContent = 'Прозрачность';

                    alphaSlider = document.createElement('input');
                    alphaSlider.type = 'range';
                    alphaSlider.className = 'r34-range r34-range-gradient expert-var-range';
                    alphaSlider.min = '0';
                    alphaSlider.max = '100';
                    alphaSlider.step = '2';
                    alphaSlider.value = String(alphaPct);
                    alphaSlider.setAttribute('aria-label', `${varName} прозрачность`);

                    alphaReadout = document.createElement('span');
                    alphaReadout.className = 'expert-slider-value';
                    alphaReadout.textContent = `${alphaPct}%`;

                    setRangeGradient(alphaSlider);

                    alphaSlider.addEventListener('input', () => {
                        const pct = parseInt(alphaSlider.value, 10);
                        alphaReadout.textContent = `${pct}%`;
                        setRangeGradient(alphaSlider);
                        const parsed = parseColorString(colorPicker ? colorPicker.value : '') || resolveColorForPicker(varName, input.value);
                        const formatted = formatColorValue(parsed.r, parsed.g, parsed.b, pct / 100, false);
                        commitValue(formatted, { syncControls: false });
                    });

                    alphaRow.appendChild(alphaLabel);
                    alphaRow.appendChild(alphaSlider);
                    alphaRow.appendChild(alphaReadout);
                    controlsWrap.appendChild(alphaRow);
                }

                // Numeric range slider
                if (rangeSpec) {
                    const parsedNum = parseNumericToken(currentVal, rangeSpec);
                    const fallbackNum = parseNumericToken(defVal, rangeSpec) ?? rangeSpec.min;
                    const initNum = parsedNum !== null ? parsedNum : fallbackNum;

                    const rangeRow = document.createElement('div');
                    rangeRow.className = 'expert-slider-row';

                    rangeSlider = document.createElement('input');
                    rangeSlider.type = 'range';
                    rangeSlider.className = 'r34-range r34-range-gradient expert-var-range';
                    rangeSlider.min = String(rangeSpec.min);
                    rangeSlider.max = String(rangeSpec.max);
                    rangeSlider.step = String(rangeSpec.step);
                    rangeSlider.value = String(Math.max(rangeSpec.min, Math.min(rangeSpec.max, initNum)));
                    rangeSlider.setAttribute('aria-label', `${varName} ползунок`);

                    rangeBadge = document.createElement('span');
                    rangeBadge.className = 'expert-slider-value';
                    rangeBadge.textContent = `${initNum}${rangeSpec.unit}`;

                    setRangeGradient(rangeSlider);

                    rangeSlider.addEventListener('input', () => {
                        const valNum = parseFloat(rangeSlider.value);
                        const formatted = `${valNum}${rangeSpec.unit}`;
                        rangeBadge.textContent = formatted;
                        setRangeGradient(rangeSlider);
                        commitValue(formatted, { syncControls: false });
                    });

                    rangeRow.appendChild(rangeSlider);
                    rangeRow.appendChild(rangeBadge);
                    controlsWrap.appendChild(rangeRow);
                }

                // Quick option chips
                if (quickChips && quickChips.length > 0) {
                    const chipsRow = document.createElement('div');
                    chipsRow.className = 'expert-quick-chips';
                    quickChips.forEach(chip => {
                        const cBtn = document.createElement('button');
                        cBtn.type = 'button';
                        cBtn.className = 'expert-quick-chip';
                        cBtn.textContent = chip.label;
                        cBtn.classList.toggle('active', currentVal.trim() === chip.val.trim());
                        cBtn.addEventListener('click', () => {
                            commitValue(chip.val);
                        });
                        chipsEls.push({ btn: cBtn, val: chip.val });
                        chipsRow.appendChild(cBtn);
                    });
                    controlsWrap.appendChild(chipsRow);
                }

                input.addEventListener('input', () => {
                    const raw = input.value;
                    const val = raw.trim();
                    const activeVal = val || defVal;

                    if (varName === '--accent') {
                        if (/^#([0-9a-f]{3}){1,2}$/i.test(activeVal)) {
                            applyAccentColor(activeVal);
                        }
                        syncVisualControlsFromText(activeVal);
                        return;
                    }

                    document.documentElement.style.setProperty(varName, activeVal);
                    editor._syncVariableEffects(varName, activeVal);

                    const isCustom = Boolean(val && val !== defVal);
                    if (isCustom) {
                        localStorage.setItem('r34_expert_' + varName, val);
                    } else {
                        localStorage.removeItem('r34_expert_' + varName);
                    }
                    markModifiedState(isCustom);
                    syncVisualControlsFromText(activeVal);
                });

                singleResetBtn.addEventListener('click', () => {
                    localStorage.removeItem('r34_expert_' + varName);
                    document.documentElement.style.removeProperty(varName);
                    if (varName === '--accent') {
                        applyAccentColor('pink');
                    } else {
                        editor._syncVariableEffects(varName, defVal);
                    }
                    if (onlyModified) {
                        renderVariables();
                        return;
                    }
                    const restored = varName === '--accent'
                        ? (getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || defVal)
                        : defVal;
                    input.value = restored;
                    syncVisualControlsFromText(restored);
                    markModifiedState(false);
                });

                row.appendChild(labelContainer);
                row.appendChild(controlsWrap);
                listContainer.appendChild(row);
            });

            if (count === 0) {
                const emptyDiv = document.createElement('div');
                emptyDiv.className = 'expert-empty-state';
                emptyDiv.textContent = onlyModified ? 'Нет изменённых переменных' : 'Переменные не найдены';
                listContainer.appendChild(emptyDiv);
            }
        };

        searchInput.addEventListener('input', (e) => {
            searchQuery = e.target.value.trim();
            renderVariables();
        });

        renderVariables();

}
