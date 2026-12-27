import { icon } from './icons';

export type ToastType = 'success' | 'danger' | 'info' | 'warning';

const TOAST_DEFAULT_ICONS: Record<ToastType, string> = {
  success: 'check',
  danger: 'ban',
  info: 'info',
  warning: 'warning',
};

let toastSuppressor: (() => boolean) | null = null;

export function setToastSuppressor(suppressor: () => boolean): void {
  toastSuppressor = suppressor;
}

/**
 * 1:1 port of R34/static/js/utils/toast.js
 */
export function showToast(
  msg: string,
  type: ToastType = 'info',
  iconName: string | null = null
): void {
  if (toastSuppressor?.()) return;
  const toast = document.createElement('div');
  toast.className = `r34-toast r34-toast-${type}`;
  toast.innerHTML = `
    <span class="r34-toast-icon">${icon(iconName || TOAST_DEFAULT_ICONS[type] || 'info', { size: 18 })}</span>
    <span class="r34-toast-text"></span>
  `;
  const textEl = toast.querySelector('.r34-toast-text');
  if (textEl) textEl.textContent = msg;
  document.body.appendChild(toast);
  window.setTimeout(() => toast.classList.add('show'), 10);
  window.setTimeout(() => {
    toast.classList.remove('show');
    window.setTimeout(() => toast.remove(), 300);
  }, 3500);
}
