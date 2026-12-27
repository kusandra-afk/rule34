import { colorPresets, bgPresets } from '../../../shared/theme/themePresets';
import { setAccent } from '../../../shared/theme/themeManager';

export interface AppearanceAccentDeps {
    applyThemeSettings: () => void;
    debouncedApplyThemeSettings: () => void;
    updateTabColors: () => void;
}

export interface AppearanceAccentApi {
    syncAccentControls: (value?: string) => void;
    syncBgControls: (value?: string) => void;
}

export function initAppearanceAccent({
    applyThemeSettings,
    debouncedApplyThemeSettings,
    updateTabColors
}: AppearanceAccentDeps): AppearanceAccentApi {
    // 1. Акцентный цвет
    // Источник правды один — r34_theme_accent. И кружки, и пикер, и ручное
    // поле, и пресеты из режима разработчика идут через setAccent(), так что
    // они больше не перекрывают друг друга и всегда обновляют всю палитру
    // (--accent, --accent-alt, --accent-glow, --accent-rgb).
    const colorDots = document.querySelectorAll<HTMLElement>('#settingsThemeColors .theme-color-dot');
    const settingsAccentColorPicker = document.getElementById('settingsAccentColorPicker') as HTMLInputElement | null;
    const settingsAccentManual = document.getElementById('settingsAccentManual') as HTMLInputElement | null;

    const normalizeAccentHex = (value: unknown): string => {
        if (typeof value !== 'string') return '';
        const hex = value.trim();
        if (!/^#([0-9a-f]{3}){1,2}$/i.test(hex)) return '';
        return hex.length === 4
            ? '#' + hex.slice(1).split('').map((c) => c + c).join('').toLowerCase()
            : hex.toLowerCase();
    };

    const syncAccentControls = (value?: string): void => {
        const current = (value || localStorage.getItem('r34_theme_accent') || 'pink').trim();
        const isCustom = current.startsWith('#');
        // Кастомный цвет, совпадающий с пресетом, подсвечивает его кружок.
        const presetKey = Object.keys(colorPresets).find(
            (key) => colorPresets[key].accent.toLowerCase() === current.toLowerCase()
        );
        const activeKey = isCustom ? presetKey : current;

        colorDots.forEach((dot) => {
            const isActive = dot.getAttribute('data-color') === activeKey;
            dot.classList.toggle('active', isActive);
        });

        const hex = isCustom
            ? normalizeAccentHex(current)
            : (colorPresets[current] || colorPresets.pink).accent;
        if (settingsAccentColorPicker && hex) settingsAccentColorPicker.value = hex;
        // Не переписываем поле под курсором, пока его редактируют вручную.
        if (settingsAccentManual && document.activeElement !== settingsAccentManual) {
            settingsAccentManual.value = isCustom ? current : hex;
        }
    };

    // Клик по готовым точкам
    colorDots.forEach((dot) => {
        dot.addEventListener('click', () => {
            const color = dot.getAttribute('data-color');
            if (color) setAccent(color);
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
    window.addEventListener('r34:accent-changed', (e: Event) => {
        const detail = (e as CustomEvent<{ accent?: string }>).detail;
        syncAccentControls(detail && detail.accent);
    });

    // Собственный фон (градиент/картинка) не выражается селектом —
    // добавляем для него отдельный пункт, а не показываем чужую тему.
    const syncBgControls = (value?: string): void => {
        const select = document.getElementById('settingsBgSelect') as HTMLSelectElement | null;
        const manual = document.getElementById('settingsBgManual') as HTMLInputElement | null;
        const cur = (value || localStorage.getItem('r34_theme_bg') || 'auto').trim();
        if (select) {
            if (bgPresets[cur]) {
                select.value = cur;
            } else {
                let opt = select.querySelector<HTMLOptionElement>('option[value="__custom__"]');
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
        if (manual) {
            manual.classList.toggle('r34-hidden', select ? select.value !== '__custom__' : false);
        }
    };

    // То же для фона: пресеты в редакторе стилей меняют тему целиком
    window.addEventListener('r34:bg-changed', (e: Event) => {
        const detail = (e as CustomEvent<{ bg?: string }>).detail;
        syncBgControls(detail && detail.bg);
    });

    // 2. Фон интерфейса
    const settingsBgSelect = document.getElementById('settingsBgSelect') as HTMLSelectElement | null;
    const settingsBgManual = document.getElementById('settingsBgManual') as HTMLInputElement | null;

    if (settingsBgSelect) {
        settingsBgSelect.addEventListener('change', () => {
            const val = settingsBgSelect.value;
            if (settingsBgManual) {
                settingsBgManual.classList.toggle('r34-hidden', val !== '__custom__');
            }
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

    return {
        syncAccentControls,
        syncBgControls
    };
}
