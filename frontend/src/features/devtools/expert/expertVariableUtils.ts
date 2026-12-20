/** Разбор значений, генераторы и справка для CSS-переменных. */
import type { RangeSpec } from './expertVariableDefinitions';

export interface ParsedColor {
    r: number;
    g: number;
    b: number;
    a: number;
    isHex: boolean;
}

export interface ExternalLink {
    name: string;
    url: string;
}

export function parseColorString(raw: unknown): ParsedColor | null {
    if (!raw || typeof raw !== 'string') return null;
    const str = raw.trim();
    const hexMatch = str.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (hexMatch) {
        let hex = hexMatch[1];
        if (hex.length === 3) {
            hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
        }
        return {
            r: parseInt(hex.slice(0, 2), 16),
            g: parseInt(hex.slice(2, 4), 16),
            b: parseInt(hex.slice(4, 6), 16),
            a: 1,
            isHex: true
        };
    }
    const rgbMatch = str.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
    if (rgbMatch) {
        const clampByte = (n: string) => Math.max(0, Math.min(255, Math.round(Number(n) || 0)));
        const a = rgbMatch[4] !== undefined ? Math.max(0, Math.min(1, parseFloat(rgbMatch[4]))) : 1;
        return {
            r: clampByte(rgbMatch[1]),
            g: clampByte(rgbMatch[2]),
            b: clampByte(rgbMatch[3]),
            a: Number.isFinite(a) ? a : 1,
            isHex: false
        };
    }
    return null;
}

export function rgbToHex(r: number, g: number, b: number): string {
    const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function formatColorValue(r: number, g: number, b: number, a: number, preferHex = false): string {
    const alpha = Math.round(Math.max(0, Math.min(1, a)) * 100) / 100;
    if (preferHex && alpha >= 1) {
        return rgbToHex(r, g, b);
    }
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function resolveColorForPicker(varName: string, rawVal: string): ParsedColor {
    const direct = parseColorString(rawVal);
    if (direct) return direct;
    try {
        const computed = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
        const parsedComputed = parseColorString(computed);
        if (parsedComputed) return parsedComputed;
    } catch {
        /* ignore */
    }
    return { r: 255, g: 59, b: 107, a: 1, isHex: true };
}

export function parseNumericToken(rawVal: string, spec: RangeSpec): number | null {
    if (!rawVal || !spec) return null;
    const str = String(rawVal).trim();
    if (spec.unit === 's' && str.endsWith('ms')) {
        const ms = parseFloat(str);
        return Number.isFinite(ms) ? Math.round((ms / 1000) * 100) / 100 : null;
    }
    const re = spec.unit ? new RegExp(`^(-?[\\d.]+)\\s*${spec.unit}$`, 'i') : /^(-?[\d.]+)$/;
    const m = str.match(re);
    if (!m) return null;
    const num = parseFloat(m[1]);
    return Number.isFinite(num) ? num : null;
}

export function getVariableGenerators(name: string): ExternalLink[] {
    const map: Record<string, ExternalLink[]> = {
        '--accent': [
            { name: 'Coolors', url: 'https://coolors.co' },
            { name: 'Realtime Colors', url: 'https://www.realtimecolors.com' }
        ],
        '--btn-primary-bg': [
            { name: 'CSS Gradient', url: 'https://cssgradient.io' },
            { name: 'Coolors', url: 'https://coolors.co' }
        ],
        '--btn-secondary-bg': [
            { name: 'Realtime Colors', url: 'https://www.realtimecolors.com' },
            { name: 'CSS Gradient', url: 'https://cssgradient.io' }
        ],
        '--transition-speed': [
            { name: 'Cubic Bezier', url: 'https://cubic-bezier.com' },
            { name: 'Animista', url: 'https://animista.net' }
        ],
        '--accent-alt': [
            { name: 'CSS Gradient', url: 'https://cssgradient.io' },
            { name: 'uiGradients', url: 'https://uigradients.com' }
        ],
        '--accent-glow': [{ name: 'Brumm Shadows', url: 'https://shadows.brumm.af' }],
        '--dark': [
            { name: 'Realtime Colors', url: 'https://www.realtimecolors.com' },
            { name: 'Color Hunt', url: 'https://colorhunt.co' }
        ],
        '--light': [{ name: 'WebAIM Contrast', url: 'https://webaim.org/resources/contrastchecker/' }],
        '--body-bg': [
            { name: 'CSS Gradient', url: 'https://cssgradient.io' },
            { name: 'Hypercolor', url: 'https://hypercolor.dev' }
        ],
        '--site-font': [
            { name: 'Google Fonts', url: 'https://fonts.google.com' },
            { name: 'Fontpair', url: 'https://www.fontpair.co' }
        ],
        '--base-font-size': [{ name: 'Type Scale', url: 'https://type-scale.com' }],
        '--tag-font-size': [{ name: 'Type Scale', url: 'https://type-scale.com' }],
        '--hover-transform': [
            { name: 'Animista', url: 'https://animista.net' },
            { name: 'Cubic Bezier', url: 'https://cubic-bezier.com' }
        ],
        '--hover-box-shadow': [{ name: 'Brumm Shadows', url: 'https://shadows.brumm.af' }],
        '--card-shadow': [{ name: 'Brumm Shadows', url: 'https://shadows.brumm.af' }],
        '--card-transition-speed': [
            { name: 'Cubic Bezier', url: 'https://cubic-bezier.com' },
            { name: 'Animista', url: 'https://animista.net' }
        ],
        '--glass-blur': [
            { name: 'CSS Generators', url: 'https://css-generators.com' },
            { name: 'Glassmorphism', url: 'https://css.glass' }
        ],
        '--glass': [{ name: 'Glassmorphism', url: 'https://css.glass' }],
        '--glass-bg': [{ name: 'Glassmorphism', url: 'https://css.glass' }],
        '--glass-bg-strong': [{ name: 'Glassmorphism', url: 'https://css.glass' }],
        '--glass-border': [{ name: 'Glassmorphism', url: 'https://css.glass' }],
        '--glass-border-strong': [{ name: 'Glassmorphism', url: 'https://css.glass' }],
        '--header-bg': [{ name: 'Glassmorphism', url: 'https://css.glass' }],
        '--modal-bg': [{ name: 'Glassmorphism', url: 'https://css.glass' }],
        '--tag-bg': [{ name: 'Glassmorphism', url: 'https://css.glass' }],
        '--suggestion-bg': [{ name: 'Glassmorphism', url: 'https://css.glass' }],
        '--card-bg-blur': [{ name: 'Glassmorphism', url: 'https://css.glass' }],
        '--header-backdrop-filter': [{ name: 'Glassmorphism', url: 'https://css.glass' }],
        '--btn-primary-backdrop-filter': [{ name: 'Glassmorphism', url: 'https://css.glass' }],
        '--btn-secondary-backdrop-filter': [{ name: 'Glassmorphism', url: 'https://css.glass' }]
    };
    return map[name] || [];
}

const MDN_BASE = 'https://developer.mozilla.org/en-US/docs/Web/CSS/';

export function getVariableDocs(name: string): ExternalLink[] {
    const map: Record<string, ExternalLink[]> = {
        '--site-font': [{ name: 'MDN: font-family', url: MDN_BASE + 'font-family' }],
        '--base-font-size': [{ name: 'MDN: font-size', url: MDN_BASE + 'font-size' }],
        '--tag-font-size': [{ name: 'MDN: font-size', url: MDN_BASE + 'font-size' }],
        '--button-radius': [{ name: 'MDN: border-radius', url: MDN_BASE + 'border-radius' }],
        '--input-radius': [{ name: 'MDN: border-radius', url: MDN_BASE + 'border-radius' }],
        '--media-radius': [{ name: 'MDN: border-radius', url: MDN_BASE + 'border-radius' }],
        '--hover-transform': [{ name: 'MDN: transform', url: MDN_BASE + 'transform' }],
        '--hover-box-shadow': [{ name: 'MDN: box-shadow', url: MDN_BASE + 'box-shadow' }],
        '--card-shadow': [{ name: 'MDN: box-shadow', url: MDN_BASE + 'box-shadow' }],
        '--transition-speed': [{ name: 'MDN: transition', url: MDN_BASE + 'transition' }],
        '--card-transition-speed': [{ name: 'MDN: transition', url: MDN_BASE + 'transition' }],
        '--glass-blur': [{ name: 'MDN: backdrop-filter', url: MDN_BASE + 'backdrop-filter' }],
        '--card-bg-blur': [{ name: 'MDN: backdrop-filter', url: MDN_BASE + 'backdrop-filter' }],
        '--header-backdrop-filter': [{ name: 'MDN: backdrop-filter', url: MDN_BASE + 'backdrop-filter' }],
        '--btn-primary-backdrop-filter': [{ name: 'MDN: backdrop-filter', url: MDN_BASE + 'backdrop-filter' }],
        '--btn-secondary-backdrop-filter': [{ name: 'MDN: backdrop-filter', url: MDN_BASE + 'backdrop-filter' }],
        '--body-bg': [{ name: 'MDN: radial-gradient()', url: MDN_BASE + 'gradient/radial-gradient' }],
        '--media-gap': [{ name: 'MDN: gap', url: MDN_BASE + 'gap' }],
        '--grid-col-width': [{ name: 'MDN: grid-template-columns', url: MDN_BASE + 'grid-template-columns' }],
        '--accent-glow': [{ name: 'MDN: box-shadow', url: MDN_BASE + 'box-shadow' }]
    };
    return map[name] || [];
}
