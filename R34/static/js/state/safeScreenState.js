// Явное состояние Safe Screen для модулей, которым нужен только факт
// активности (звук, тосты, клавиши модалок) или сам экземпляр (настройки).
let safeScreenInstance = null;

export function setSafeScreen(instance) {
    safeScreenInstance = instance || null;
}

export function getSafeScreen() {
    return safeScreenInstance;
}

export function isSafeScreenActive() {
    return Boolean(safeScreenInstance && safeScreenInstance.isActive);
}
