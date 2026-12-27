/**
 * Стартовая часть праздника: решает, включено ли новогоднее оформление,
 * и лениво подгружает основной модуль. Здесь же — связь с тумблерами настроек.
 */
import {
    FESTIVE_CHANGED_EVENT,
    FESTIVE_DOWNGRADE_KEY,
    FESTIVE_MODE_KEY,
    FESTIVE_PARTS,
    FESTIVE_QUALITY_KEY,
    festivePartKey,
    isFestiveEnabled,
    notifyFestiveChanged,
    readFestiveSettings,
    writeFestiveKey,
    type FestivePart,
} from './festiveSettings';
import { SETTINGS_OPENED_EVENT } from '../../shared/events';
import { applyFestiveIcon } from './festiveIcon';

type FestiveModule = typeof import('./festiveController');

const PART_INPUT_IDS: Record<FestivePart, string> = {
    snow: 'settingsFestiveSnowCheckbox',
    lights: 'settingsFestiveLightsCheckbox',
    walkers: 'settingsFestiveWalkersCheckbox',
    games: 'settingsFestiveGamesCheckbox',
    eggs: 'settingsFestiveEggsCheckbox',
    theme: 'settingsFestiveThemeCheckbox',
};
const MODE_INPUT_ID = 'settingsFestiveModeCheckbox';
const QUALITY_SELECT_ID = 'settingsFestiveQualitySelect';

let modulePromise: Promise<FestiveModule> | null = null;
let settingsOpenedAbort: AbortController | null = null;

function loadModule(): Promise<FestiveModule> {
    if (!modulePromise) {
        modulePromise = import('./festiveController').catch((error: unknown) => {
            modulePromise = null;
            throw error;
        });
    }
    return modulePromise;
}

/** Применяет текущее состояние настроек: запускает, обновляет или выключает праздник. */
export function refreshFestive(): void {
    const enabled = isFestiveEnabled();
    applyFestiveIcon(enabled);
    if (!enabled) {
        if (modulePromise) void modulePromise.then((mod) => mod.stopFestive()).catch(() => undefined);
        return;
    }
    void loadModule()
        .then((mod) => {
            if (isFestiveEnabled()) mod.startFestive();
            else mod.stopFestive();
        })
        .catch(() => undefined);
}

/** Выставляет тумблеры раздела «Новогоднее оформление» по сохранённым значениям. */
function syncFestiveSettingsUI(): void {
    const settings = readFestiveSettings();
    const mode = document.getElementById(MODE_INPUT_ID) as HTMLInputElement | null;
    if (mode) mode.checked = settings.enabled;
    for (const part of FESTIVE_PARTS) {
        const input = document.getElementById(PART_INPUT_IDS[part]) as HTMLInputElement | null;
        if (input) {
            input.checked = settings.parts[part];
            input.disabled = !settings.enabled;
        }
    }
    const quality = document.getElementById(QUALITY_SELECT_ID) as HTMLSelectElement | null;
    if (quality) {
        quality.value = settings.quality;
        quality.disabled = !settings.enabled;
    }
}

function handleSettingsChange(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLElement) || !target.id.startsWith('settingsFestive')) return;

    if (target instanceof HTMLInputElement && target.id === MODE_INPUT_ID) {
        writeFestiveKey(FESTIVE_MODE_KEY, target.checked ? 'on' : 'off');
    } else if (target instanceof HTMLSelectElement && target.id === QUALITY_SELECT_ID) {
        writeFestiveKey(FESTIVE_QUALITY_KEY, target.value === 'auto' ? null : target.value);
        // Ручной выбор качества сбрасывает автоматическое упрощение.
        writeFestiveKey(FESTIVE_DOWNGRADE_KEY, null);
    } else if (target instanceof HTMLInputElement) {
        const part = FESTIVE_PARTS.find((name) => PART_INPUT_IDS[name] === target.id);
        if (!part) return;
        writeFestiveKey(festivePartKey(part), target.checked ? 'true' : 'false');
    } else {
        return;
    }
    syncFestiveSettingsUI();
    notifyFestiveChanged();
}

/**
 * Подключает праздник к приложению. Сам модуль грузится в простое,
 * после первой отрисовки ленты. Возвращает функцию очистки.
 */
export function initFestive(): () => void {
    const abort = new AbortController();
    if (!settingsOpenedAbort) {
        settingsOpenedAbort = new AbortController();
        document.addEventListener(
            SETTINGS_OPENED_EVENT,
            syncFestiveSettingsUI,
            { signal: settingsOpenedAbort.signal },
        );
    }
    document.addEventListener('change', handleSettingsChange, { signal: abort.signal });
    document.addEventListener(FESTIVE_CHANGED_EVENT, refreshFestive, { signal: abort.signal });

    let idleId = 0;
    let timerId = 0;
    if (typeof window.requestIdleCallback === 'function') {
        idleId = window.requestIdleCallback(refreshFestive, { timeout: 2500 });
    } else {
        timerId = window.setTimeout(refreshFestive, 1200);
    }

    return () => {
        abort.abort();
        settingsOpenedAbort?.abort();
        settingsOpenedAbort = null;
        if (idleId && typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idleId);
        if (timerId) window.clearTimeout(timerId);
        if (modulePromise) void modulePromise.then((mod) => mod.stopFestive()).catch(() => undefined);
    };
}
