import { getClipboardBridge } from '../services/androidBridge';

/**
 * Copy text to clipboard with Android bridge and execCommand fallbacks.
 * 1:1 port of R34/static/js/clipboard.js
 */
export async function copyText(text: unknown): Promise<boolean> {
  const value = String(text == null ? '' : text);
  if (!value) return false;

  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fall through to Android bridge
  }

  try {
    const bridge = getClipboardBridge();
    if (bridge && bridge.copyText(value)) {
      return true;
    }
  } catch {
    // Fall through to execCommand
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
  } catch {
    return false;
  }
}
