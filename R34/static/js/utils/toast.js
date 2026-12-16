import { appRefs } from '../state/refs.js';
import { icon } from '../icons.js';

const TOAST_DEFAULT_ICONS = { success: 'check', danger: 'ban', info: 'info', warning: 'warning' };

export function showToast(msg, type = 'info', iconName = null) {
    if (appRefs.safeScreen && appRefs.safeScreen.isActive) return;
    const toast = document.createElement('div');
    toast.className = `r34-toast r34-toast-${type}`;
    toast.innerHTML = `
        <span class="r34-toast-icon">${icon(iconName || TOAST_DEFAULT_ICONS[type] || 'info', { size: 18 })}</span>
        <span class="r34-toast-text"></span>
    `;
    toast.querySelector('.r34-toast-text').textContent = msg;
    document.body.appendChild(toast);
    // setTimeout, а не requestAnimationFrame — rAF не срабатывает вовсе,
    // пока вкладка в фоне (не в фокусе), и тост так и остаётся невидимым
    // (opacity:0) до самого удаления по таймауту ниже.
    setTimeout(() => toast.classList.add('show'), 10);
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}
