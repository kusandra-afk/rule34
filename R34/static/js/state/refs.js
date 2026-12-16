/**
 * Общее состояние frontend-модулей.
 *
 * Заменяет legacy-глобалы `window.*`: модули читают и пишут поля через
 * ES-импорт. Состав полей описан в docs/architecture/LEGACY_GLOBALS.md.
 */
export const appRefs = {};
