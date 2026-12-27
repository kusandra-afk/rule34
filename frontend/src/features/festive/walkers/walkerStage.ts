/**
 * Сцены — полосы окна, где человечкам можно ходить:
 * кромка блока поиска, боковые поля на ПК, полоса над мобильной навигацией, блок «конец ленты».
 */
import type { WalkerLane } from './walkerBrain';

const DESKTOP_MIN_WIDTH = 1200;
const SIDE_MIN_MARGIN = 84;
const HEADER_HEADROOM = 22;

export interface WalkerRect {
    left: number;
    top: number;
    right: number;
    bottom: number;
}

const WALKER_PROTECTED_SELECTORS = [
    '.media-details-drawer',
    '.r34-grid-inspector',
    '.fullscreen-info-drawer',
    '.suggestions-container',
    '.settings-modal',
    '.game-choice-modal',
    '#game-choice-modal',
    '.confirm-modal',
    '#confirm-modal',
    '#tutorial-modal',
    '#whats-new-modal',
    '.puzzle-overlay',
    '.puzzle-completed-modal',
    '.puzzle-stats-modal',
    '.puzzle-stats-modal-overlay.open',
    '.puzzle-lib-modal-overlay.open',
    '.puzzle-lightbox-overlay.open',
    '.gm-modal-shell',
    'dialog[open]',
    '[role="dialog"]',
    '[aria-modal="true"]',
    '.mobile-bottom-nav button',
    '.mobile-bottom-nav a',
    '.mobile-bottom-nav [role="button"]',
] as const;

type WalkerVisibility = Pick<CSSStyleDeclaration, 'display' | 'visibility' | 'opacity'>;

export function collectProtectedRects(
    root: ParentNode = document,
    getStyle: (element: Element) => WalkerVisibility = (element) => window.getComputedStyle(element),
    viewport: { width: number; height: number } = { width: window.innerWidth, height: window.innerHeight },
): WalkerRect[] {
    const nodes = root.querySelectorAll<HTMLElement>(WALKER_PROTECTED_SELECTORS.join(','));
    const rects: WalkerRect[] = [];
    for (const node of nodes) {
        const style = getStyle(node);
        if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
        const rect = node.getBoundingClientRect();
        if (
            rect.width <= 0 ||
            rect.height <= 0 ||
            rect.right <= 0 ||
            rect.bottom <= 0 ||
            rect.left >= viewport.width ||
            rect.top >= viewport.height
        ) {
            continue;
        }
        rects.push({ left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom });
    }
    return rects;
}

export function intersectsProtectedRect(rect: WalkerRect, protectedRects: readonly WalkerRect[]): boolean {
    return protectedRects.some(
        (protectedRect) =>
            rect.left < protectedRect.right &&
            rect.right > protectedRect.left &&
            rect.top < protectedRect.bottom &&
            rect.bottom > protectedRect.top,
    );
}

function visibleRect(selector: string): DOMRect | null {
    const node = document.querySelector<HTMLElement>(selector);
    if (!node) return null;
    const style = window.getComputedStyle(node);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return null;
    const rect = node.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 ? rect : null;
}

export function computeLanes(_scrollIdle: boolean): WalkerLane[] {
    const lanes: WalkerLane[] = [];
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const inspector = visibleRect('.r34-grid-inspector.is-open');
    const rightBound = inspector && inspector.left > 0 ? Math.min(vw, inspector.left) : vw;

    const search = document.querySelector<HTMLElement>('.search-container');
    const searchHidden = Boolean(search && search.classList.contains('is-scrolled-away'));
    const block = searchHidden ? null : visibleRect('.r34-search-block');
    // Над блоком поиска должно быть свободное место, иначе человечек закроет заголовок или обрежется сверху.
    const title = visibleRect('h1');
    const topFloor = title && title.bottom > 0 ? title.bottom : 0;
    const headroom = block ? block.top - topFloor : 0;
    const headerRight = block ? Math.min(block.right - 14, rightBound - 12) : 0;
    if (block && headroom >= HEADER_HEADROOM && block.top < vh - 40 && headerRight - (block.left + 14) >= 72) {
        lanes.push({ id: 'header', x0: block.left + 14, x1: headerRight, y: block.top + 1 });
    }

    const results = visibleRect('#results') ?? visibleRect('#profile-results');
    if (vw >= DESKTOP_MIN_WIDTH && results) {
        if (results.left >= SIDE_MIN_MARGIN) {
            lanes.push({ id: 'left', x0: 8, x1: results.left - 12, y: vh - 4 });
        }
        if (rightBound - results.right >= SIDE_MIN_MARGIN) {
            lanes.push({ id: 'right', x0: results.right + 12, x1: rightBound - 8, y: vh - 4 });
        }
    }

    const nav = visibleRect('.mobile-bottom-nav');
    if (nav) {
        lanes.push({ id: 'nav', x0: 8, x1: vw - 8, y: nav.top - 1 });
    }

    const end = visibleRect('#end-of-results');
    if (end && end.top > 60 && end.top < (nav ? nav.top : vh) - 8) {
        lanes.push({ id: 'end', x0: end.left + 8, x1: end.right - 8, y: end.top + 4 });
    }
    return lanes;
}
