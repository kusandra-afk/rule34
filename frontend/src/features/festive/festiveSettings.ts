/**
 * Настройки новогоднего оформления: ключи localStorage и чтение значений.
 * Модуль лёгкий — входит в стартовый бандл вместе с festiveLoader.
 */
import { isWinter } from './festiveDates';

export type FestiveQuality = 'full' | 'lite' | 'static';
export type FestiveQualityChoice = 'auto' | FestiveQuality;
export type FestivePart = 'snow' | 'lights' | 'walkers' | 'games' | 'eggs' | 'theme';

export const FESTIVE_MODE_KEY = 'r34_festive_mode';
export const FESTIVE_QUALITY_KEY = 'r34_festive_quality';
export const FESTIVE_DOWNGRADE_KEY = 'r34_festive_auto_downgrade';
export const FESTIVE_CHANGED_EVENT = 'r34:festive-changed';
export const FESTIVE_PARTS: readonly FestivePart[] = ['snow', 'lights', 'walkers', 'games', 'eggs', 'theme'];

export interface FestiveSettings {
    enabled: boolean;
    quality: FestiveQualityChoice;
    downgrade: FestiveQuality | null;
    parts: Record<FestivePart, boolean>;
}

export function festivePartKey(part: FestivePart): string {
    return `r34_festive_${part}`;
}

function readKey(key: string): string | null {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

export function writeFestiveKey(key: string, value: string | null): void {
    try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
    } catch {
        /* хранилище недоступно — настройка действует до перезагрузки */
    }
}

function asQuality(value: string | null): FestiveQuality | null {
    return value === 'full' || value === 'lite' || value === 'static' ? value : null;
}

/**
 * Явный выбор пользователя ('on'/'off') главнее календаря.
 * Если выбора нет, зимой праздник включается сам.
 */
export function isFestiveEnabled(now: Date = new Date()): boolean {
    const mode = readKey(FESTIVE_MODE_KEY);
    if (mode === 'on') return true;
    if (mode === 'off') return false;
    return isWinter(now);
}

export function readFestiveSettings(): FestiveSettings {
    const parts = {} as Record<FestivePart, boolean>;
    for (const part of FESTIVE_PARTS) {
        parts[part] = readKey(festivePartKey(part)) !== 'false';
    }
    return {
        enabled: isFestiveEnabled(),
        quality: asQuality(readKey(FESTIVE_QUALITY_KEY)) ?? 'auto',
        downgrade: asQuality(readKey(FESTIVE_DOWNGRADE_KEY)),
        parts,
    };
}

export function notifyFestiveChanged(): void {
    document.dispatchEvent(new CustomEvent(FESTIVE_CHANGED_EVENT));
}
