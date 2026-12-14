/**
 * Копирование в буфер обмена с запасными путями.
 *
 * В браузере работает navigator.clipboard. В APK WebView иногда отвечает
 * отказом (нет фокуса, другой контекст), поэтому есть мост в Android
 * (window.R34Clipboard) и старый способ через execCommand.
 */
export async function copyText(text) {
    const value = String(text == null ? '' : text);
    if (!value) return false;

    try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(value);
            return true;
        }
    } catch (error) {
        // Переходим к следующему способу.
    }

    try {
        const bridge = window.R34Clipboard;
        if (bridge && typeof bridge.copyText === 'function' && bridge.copyText(value)) {
            return true;
        }
    } catch (error) {
        // Переходим к следующему способу.
    }

    try {
        const area = document.createElement('textarea');
        area.value = value;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.top = '-1000px';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        const ok = document.execCommand('copy');
        area.remove();
        return Boolean(ok);
    } catch (error) {
        return false;
    }
}
