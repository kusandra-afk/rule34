/**
 * Lightweight adaptive contrast & saved expert CSS variables engine.
 * 1:1 port of R34/static/js/theme/adaptiveText.js
 */

const EXPERT_CSS_VARS = [
  '--accent', '--btn-primary-bg', '--btn-secondary-bg', '--accent-alt', '--accent-glow',
  '--dark', '--light', '--body-bg', '--modal-bg', '--error', '--success', '--tag-bg',
  '--suggestion-bg', '--glass', '--glass-bg', '--glass-bg-strong', '--glass-border',
  '--glass-border-strong', '--header-bg', '--hover-border-color', '--scrollbar-thumb-color',
  '--btn-primary-border', '--btn-secondary-border',
  '--media-radius', '--media-gap', '--grid-col-width', '--container-max-width',
  '--gallery-max-width', '--button-radius', '--input-radius', '--card-bg-opacity',
  '--card-bg-blur', '--card-border-width', '--card-border-color', '--card-tags-display',
  '--site-font', '--base-font-size', '--tag-font-size',
  '--transition-speed', '--header-backdrop-filter', '--hover-transform',
  '--hover-box-shadow', '--card-transition-speed', '--card-shadow', '--glass-blur',
  '--gradient-opacity', '--scrollbar-width', '--btn-primary-backdrop-filter',
  '--btn-secondary-backdrop-filter',
] as const;

interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

function parseColor(colorStr: string): RgbaColor {
  if (!colorStr) return { r: 12, g: 13, b: 18, a: 1 };
  let str = String(colorStr).trim();

  let depth = 0;
  while (str.includes('var(') && depth < 5) {
    const rootStyle = getComputedStyle(document.documentElement);
    str = str.replace(/var\(\s*(--[a-zA-Z0-9_-]+)(?:\s*,\s*([^)]+))?\s*\)/g, (_match, vName: string, fallback?: string) => {
      const val = rootStyle.getPropertyValue(vName).trim();
      return val || fallback || '';
    });
    depth++;
  }

  if (str.includes('gradient')) {
    const matches = str.match(/#(?:[0-9a-fA-F]{3}){1,2}|rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*(?:,\s*[\d.]+\s*)?\)|hsla?\([^)]+\)/g);
    if (matches && matches.length > 0) {
      str = matches[matches.length - 1];
    } else {
      return { r: 12, g: 13, b: 18, a: 1 };
    }
  }

  const hexMatch = str.match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
  if (hexMatch) {
    const hex = hexMatch[1];
    if (hex.length === 3) {
      return {
        r: parseInt(hex[0] + hex[0], 16),
        g: parseInt(hex[1] + hex[1], 16),
        b: parseInt(hex[2] + hex[2], 16),
        a: 1,
      };
    }
    return {
      r: parseInt(hex.substring(0, 2), 16),
      g: parseInt(hex.substring(2, 4), 16),
      b: parseInt(hex.substring(4, 6), 16),
      a: 1,
    };
  }

  const rgbMatch = str.match(/^rgba?\(\s*([\d.]+)\s*[, ]\s*([\d.]+)\s*[, ]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/i);
  if (rgbMatch) {
    return {
      r: parseFloat(rgbMatch[1]),
      g: parseFloat(rgbMatch[2]),
      b: parseFloat(rgbMatch[3]),
      a: rgbMatch[4] !== undefined ? parseFloat(rgbMatch[4]) : 1,
    };
  }

  try {
    if (document.body) {
      const dummy = document.createElement('div');
      dummy.style.color = str;
      document.body.appendChild(dummy);
      const computed = getComputedStyle(dummy).color;
      document.body.removeChild(dummy);

      if (computed) {
        const parts = computed.match(/[\d.]+/g);
        if (parts && parts.length >= 3) {
          return {
            r: parseFloat(parts[0]),
            g: parseFloat(parts[1]),
            b: parseFloat(parts[2]),
            a: parts[3] !== undefined ? parseFloat(parts[3]) : 1,
          };
        }
      }
    }
  } catch {
    // fallback
  }

  return { r: 12, g: 13, b: 18, a: 1 };
}

function getLuminance(r: number, g: number, b: number): number {
  const a = [r, g, b].map((v) => {
    const n = v / 255;
    return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
  });
  return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
}

function getContrastForSurface(surfaceColorStr: string, baseBgColorStr: string) {
  const parsedSurface = parseColor(surfaceColorStr);
  let finalR = parsedSurface.r;
  let finalG = parsedSurface.g;
  let finalB = parsedSurface.b;

  if (parsedSurface.a < 0.95) {
    const baseBg = parseColor(baseBgColorStr || '#06070c');
    const a = parsedSurface.a;
    finalR = Math.round(parsedSurface.r * a + baseBg.r * (1 - a));
    finalG = Math.round(parsedSurface.g * a + baseBg.g * (1 - a));
    finalB = Math.round(parsedSurface.b * a + baseBg.b * (1 - a));
  }

  const lum = getLuminance(finalR, finalG, finalB);
  const contrastWithWhite = (1.0 + 0.05) / (lum + 0.05);
  const contrastWithDark = (lum + 0.05) / (0.005 + 0.05);
  const yiq = (finalR * 299 + finalG * 587 + finalB * 114) / 1000;
  const prefersDark = contrastWithDark > contrastWithWhite || yiq >= 130;

  if (prefersDark) {
    return {
      main: '#0a0b10',
      muted: 'rgba(10, 11, 16, 0.72)',
      border: 'rgba(10, 11, 16, 0.18)',
      isLight: true,
    };
  }
  return {
    main: '#ffffff',
    muted: 'rgba(255, 255, 255, 0.72)',
    border: 'rgba(255, 255, 255, 0.18)',
    isLight: false,
  };
}

export function applySavedExpertVariables(): void {
  EXPERT_CSS_VARS.forEach((varName) => {
    const savedValue = localStorage.getItem('r34_expert_' + varName);
    if (savedValue) {
      document.documentElement.style.setProperty(varName, savedValue);
    }
  });
}

export function recalculateAllAdaptiveText(): void {
  const root = document.documentElement;
  const style = getComputedStyle(root);

  const darkVal = style.getPropertyValue('--dark').trim() || '#06070c';
  const bodyBgVal = style.getPropertyValue('--body-bg').trim() || darkVal;
  const accentVal = style.getPropertyValue('--accent').trim() || '#ff3b6b';
  const btnPrimaryBg = style.getPropertyValue('--btn-primary-bg').trim() || accentVal;
  const btnSecondaryBg = style.getPropertyValue('--btn-secondary-bg').trim() || 'rgba(255, 255, 255, 0.08)';
  const modalBgVal = style.getPropertyValue('--modal-bg').trim() || 'rgba(4, 5, 9, 0.72)';
  const tagBgVal = style.getPropertyValue('--tag-bg').trim() || 'rgba(255, 255, 255, 0.05)';
  const suggestionBgVal = style.getPropertyValue('--suggestion-bg').trim() || 'rgba(13, 15, 22, 0.94)';
  const glassBgVal = style.getPropertyValue('--glass-bg').trim() || 'rgba(255, 255, 255, 0.05)';

  const pageText = getContrastForSurface(bodyBgVal, darkVal);
  root.style.setProperty('--adaptive-text-main', pageText.main);
  root.style.setProperty('--adaptive-text-muted', pageText.muted);

  const primaryBtnText = getContrastForSurface(btnPrimaryBg, darkVal);
  root.style.setProperty('--btn-primary-color', primaryBtnText.main);

  const secondaryBtnText = getContrastForSurface(btnSecondaryBg, darkVal);
  root.style.setProperty('--btn-secondary-color', secondaryBtnText.main);

  const cardText = getContrastForSurface(glassBgVal, darkVal);
  root.style.setProperty('--card-text-color', cardText.main);
  root.style.setProperty('--card-text-muted', cardText.muted);

  const modalText = getContrastForSurface(modalBgVal, darkVal);
  root.style.setProperty('--modal-text-color', modalText.main);
  root.style.setProperty('--modal-text-muted', modalText.muted);

  if (modalText.isLight) {
    root.style.setProperty('--modal-control-bg', 'rgba(10, 11, 16, 0.06)');
    root.style.setProperty('--modal-control-border', 'rgba(10, 11, 16, 0.15)');
    root.style.setProperty('--modal-control-hover-bg', 'rgba(10, 11, 16, 0.09)');
    root.style.setProperty('--modal-control-hover-border', 'rgba(10, 11, 16, 0.28)');
    root.style.setProperty('--modal-placeholder-color', 'rgba(10, 11, 16, 0.45)');
    root.style.setProperty('--modal-border', 'rgba(10, 11, 16, 0.12)');
  } else {
    root.style.setProperty('--modal-control-bg', 'rgba(255, 255, 255, 0.055)');
    root.style.setProperty('--modal-control-border', 'rgba(255, 255, 255, 0.12)');
    root.style.setProperty('--modal-control-hover-bg', 'rgba(255, 255, 255, 0.095)');
    root.style.setProperty('--modal-control-hover-border', 'rgba(255, 255, 255, 0.24)');
    root.style.setProperty('--modal-placeholder-color', 'rgba(255, 255, 255, 0.35)');
    root.style.setProperty('--modal-border', 'rgba(255, 255, 255, 0.10)');
  }

  const tagText = getContrastForSurface(tagBgVal, darkVal);
  root.style.setProperty('--tag-text-color', tagText.main);

  const suggestionText = getContrastForSurface(suggestionBgVal, darkVal);
  root.style.setProperty('--suggestion-text-color', suggestionText.main);
}
