/**
 * Core DOM / formatting / timing utilities.
 * 1:1 port of R34/static/js/utils.js
 */

interface VideoWithPlayerInstance extends HTMLVideoElement {
  _videoPlayerInstance?: { _userMuted?: boolean };
}

interface MediaProtoWithFlag {
  _r34MutePlayWrapped?: boolean;
}

export function formatCount(count: number | string | null | undefined): string | number {
  if (count === '?' || count === undefined || count === null) return '?';
  const num = Number(count);
  if (Number.isNaN(num)) return count;
  if (num >= 1e9) return (num / 1e9).toFixed(1).replace(/\.0$/, '') + 'B';
  if (num >= 1e6) return (num / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
  if (num >= 1e3) return (num / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  return num;
}

export function extractHexColor(colorStr: string | null | undefined): string {
  if (!colorStr) return '#ffffff';
  const trimmed = colorStr.trim();
  if (trimmed.startsWith('#')) {
    if (trimmed.length === 4) {
      return (
        '#' +
        trimmed[1] +
        trimmed[1] +
        trimmed[2] +
        trimmed[2] +
        trimmed[3] +
        trimmed[3]
      );
    }
    if (trimmed.length === 9) {
      return trimmed.substring(0, 7);
    }
    return trimmed;
  }
  if (trimmed.startsWith('var(')) {
    return '#ffffff';
  }
  const tempEl = document.createElement('div');
  tempEl.style.color = trimmed;
  document.body.appendChild(tempEl);
  const computed = window.getComputedStyle(tempEl).color;
  document.body.removeChild(tempEl);

  const match = computed.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (match) {
    const r = parseInt(match[1], 10).toString(16).padStart(2, '0');
    const g = parseInt(match[2], 10).toString(16).padStart(2, '0');
    const b = parseInt(match[3], 10).toString(16).padStart(2, '0');
    return `#${r}${g}${b}`;
  }
  return '#ffffff';
}

const HTML_ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (char) => HTML_ESCAPE_MAP[char]);
}

export function formatTime(sec: number): string {
  const floored = Math.floor(sec);
  const m = Math.floor(floored / 60);
  const s = floored % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function debounce<T extends (...args: never[]) => unknown>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeout: number | undefined;
  return function executedFunction(...args: Parameters<T>): void {
    const later = () => {
      window.clearTimeout(timeout);
      func(...args);
    };
    window.clearTimeout(timeout);
    timeout = window.setTimeout(later, wait);
  };
}

export function throttle<T extends (...args: never[]) => unknown>(
  func: T,
  limit: number
): (...args: Parameters<T>) => void {
  let inThrottle = false;
  return function executedFunction(...args: Parameters<T>): void {
    if (!inThrottle) {
      func(...args);
      inThrottle = true;
      window.setTimeout(() => {
        inThrottle = false;
      }, limit);
    }
  };
}

export function getMaxAllowedColumns(): number {
  const width = window.innerWidth;
  if (width < 600) return 2;
  if (width < 900) return 3;
  return 5;
}

export function setRangeGradient(range: HTMLInputElement): void {
  const min = Number(range.min) || 0;
  const max = Number(range.max) || 1;
  const val = Number(range.value) || 0;
  const percent = ((val - min) / (max - min)) * 100;
  range.style.background = `linear-gradient(90deg, var(--accent) 0%, var(--accent) ${percent}%, rgba(255, 255, 255, 0.1) ${percent}%, rgba(255, 255, 255, 0.1) 100%)`;
}

if (
  typeof document !== 'undefined' &&
  !document.documentElement.dataset.r34ExplicitMuteHandler
) {
  document.documentElement.dataset.r34ExplicitMuteHandler = 'true';

  const storeMutePreference = (video: EventTarget | null, muted: boolean): void => {
    if (!(video instanceof HTMLVideoElement)) return;
    const v = video as VideoWithPlayerInstance;
    const value = Boolean(muted);
    v.dataset.r34ExplicitMuted = String(value);
    v.dataset.r34UserMuted = String(value);
    v.defaultMuted = value;
    if (value) v.setAttribute('muted', '');
    else v.removeAttribute('muted');
    if (v._videoPlayerInstance) v._videoPlayerInstance._userMuted = value;
  };

  const enforceMutePreference = (video: EventTarget | null): void => {
    if (
      !(video instanceof HTMLVideoElement) ||
      video.dataset.r34ExplicitMuted === undefined
    ) {
      return;
    }
    const v = video as VideoWithPlayerInstance;
    const muted = v.dataset.r34ExplicitMuted === 'true';
    v.defaultMuted = muted;
    if (muted) v.setAttribute('muted', '');
    else v.removeAttribute('muted');
    if (v._videoPlayerInstance) v._videoPlayerInstance._userMuted = muted;
    if (v.muted !== muted) v.muted = muted;
  };

  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest('.video-bottom-sound-btn, .sound-toggle-btn');
    if (!button) return;
    const video =
      button.closest('.custom-video-controls')?.parentElement?.querySelector('video') ||
      button.closest('.sound-control-wrapper')?.parentElement?.querySelector('video');
    if (video) queueMicrotask(() => storeMutePreference(video, video.muted));
  });

  document.addEventListener('input', (event) => {
    if (
      !(event.target instanceof HTMLInputElement) ||
      !event.target.matches('.video-bottom-volume, .sound-volume-slider')
    ) {
      return;
    }
    const slider = event.target;
    const video =
      slider.closest('.custom-video-controls')?.parentElement?.querySelector('video') ||
      slider.closest('.sound-control-wrapper')?.parentElement?.querySelector('video');
    if (video) queueMicrotask(() => storeMutePreference(video, video.muted));
  });

  ['loadstart', 'loadedmetadata', 'canplay', 'play', 'playing'].forEach((type) => {
    document.addEventListener(type, (event) => enforceMutePreference(event.target), true);
  });

  if (typeof HTMLMediaElement !== 'undefined') {
    const proto = HTMLMediaElement.prototype as HTMLMediaElement & MediaProtoWithFlag;
    if (!proto._r34MutePlayWrapped) {
      const nativePlay = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
        enforceMutePreference(this);
        return nativePlay.call(this);
      };
      proto._r34MutePlayWrapped = true;
    }
  }
}

export function shouldAutoAdvanceMedia(viewerLocked: boolean, autoAdvance: boolean): boolean {
  return !viewerLocked && autoAdvance;
}
