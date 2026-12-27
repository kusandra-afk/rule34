/**
 * Праздничные даты: зимний сезон и окно полуночи 1 января.
 */

const MIDNIGHT_WINDOW_MS = 10 * 60_000;

/** Зима: декабрь, январь, февраль. Зимой праздник включается сам, если выбор не сохранён. */
export function isWinter(now: Date): boolean {
    const month = now.getMonth();
    return month === 11 || month === 0 || month === 1;
}

/** Первые 10 минут 1 января — время салюта. */
export function isNewYearMoment(now: Date): boolean {
    if (now.getMonth() !== 0 || now.getDate() !== 1) return false;
    const midnight = new Date(now.getFullYear(), 0, 1).getTime();
    return now.getTime() - midnight < MIDNIGHT_WINDOW_MS;
}

export function newYearShownKey(now: Date): string {
    return `r34_festive_ny_shown_${now.getFullYear()}`;
}
