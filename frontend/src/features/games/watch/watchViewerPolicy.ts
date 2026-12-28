export interface GalleryColumnState {
    currentColumns: number;
    isCustomColumns: boolean;
}

export function clampViewerSeekTime(requestedTime: number, hostTime: number, duration: number): number {
    const safeTime = Number.isFinite(requestedTime) ? Math.max(0, requestedTime) : 0;
    const hostLimit = Number.isFinite(hostTime) ? Math.max(0, hostTime) + 1 : 0;
    const durationLimit = Number.isFinite(duration) && duration > 0 ? duration : hostLimit;
    return Math.min(safeTime, hostLimit, durationLimit);
}

export function shouldBlockViewerScroll(viewerActive: boolean, insideAllowedPanel: boolean): boolean {
    return viewerActive && !insideAllowedPanel;
}

export function computeHostPlaybackTime(
    hostTime: number,
    playing: boolean,
    receivedAt: number,
    now: number,
): number {
    const base = Number.isFinite(hostTime) ? Math.max(0, hostTime) : 0;
    if (!playing) return base;
    const elapsedMs = Math.max(0, (Number.isFinite(now) ? now : receivedAt) - receivedAt);
    const elapsed = Number.isFinite(elapsedMs) ? elapsedMs / 1000 : 0;
    return base + elapsed;
}


export function applyHostColumnCount(
    ownColumns: GalleryColumnState,
    hostColumns: number,
): GalleryColumnState {
    if (!Number.isInteger(hostColumns) || hostColumns < 1) return ownColumns;
    return { currentColumns: hostColumns, isCustomColumns: true };
}

export function restoreViewerColumnCount(ownColumns: GalleryColumnState): GalleryColumnState {
    return { ...ownColumns };
}

export function getAnchorViewportY(offsetRatio: number, viewportHeight: number, contentTop: number): number {
    const safeHeight = Math.max(1, viewportHeight);
    const safeTop = Math.max(0, Math.min(safeHeight, contentTop));
    const ratio = Number.isFinite(offsetRatio) ? Math.max(-3, Math.min(3, offsetRatio)) : 0;
    return safeTop + ratio * (safeHeight - safeTop);
}

export function smoothScrollToward(
    current: number,
    target: number,
    elapsedMs: number,
    responseMs = 70,
): number {
    if (!Number.isFinite(target)) return current;
    if (!Number.isFinite(current)) return target;
    const dt = Number.isFinite(elapsedMs) ? Math.max(0, Math.min(64, elapsedMs)) : 16;
    const tau = Number.isFinite(responseMs) && responseMs > 0 ? responseMs : 70;
    if (dt <= 0) return current;
    const alpha = 1 - Math.exp(-dt / tau);
    const next = current + (target - current) * alpha;
    return Math.abs(target - next) < 0.35 ? target : next;
}

export interface AnchorCardRect {
    postIndex: number;
    top: number;
    bottom: number;
    height: number;
}

export function pickTopAnchorCandidate(
    cards: readonly AnchorCardRect[],
    contentTop: number,
): { postIndex: number; progress: number } {
    const safeTop = Number.isFinite(contentTop) ? contentTop : 0;
    let bestCrossing: AnchorCardRect | null = null;
    let bestBelow: AnchorCardRect | null = null;
    for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        if (!Number.isFinite(card.postIndex) || card.postIndex < 0) continue;
        if (!Number.isFinite(card.bottom) || card.bottom <= safeTop) continue;
        if (card.top <= safeTop + 2) {
            if (!bestCrossing || card.bottom < bestCrossing.bottom - 1 || (Math.abs(card.bottom - bestCrossing.bottom) <= 1 && card.postIndex < bestCrossing.postIndex)) {
                bestCrossing = card;
            }
        } else if (!bestBelow || card.top < bestBelow.top - 1 || (Math.abs(card.top - bestBelow.top) <= 1 && card.postIndex < bestBelow.postIndex)) {
            bestBelow = card;
        }
    }
    const chosen = bestCrossing || bestBelow;
    if (!chosen) return { postIndex: 0, progress: 0 };
    const progress = (chosen.top - safeTop) / Math.max(1, chosen.height);
    return {
        postIndex: chosen.postIndex,
        progress: Math.max(-3, Math.min(3, progress)),
    };
}

export function computeAnchorScrollTop(params: {
    cardDocTop: number;
    cardHeight: number;
    contentTop: number;
    anchorProgress: number;
}): number {
    const safeHeight = Math.max(1, Number.isFinite(params.cardHeight) ? params.cardHeight : 1);
    const safeDocTop = Number.isFinite(params.cardDocTop) ? params.cardDocTop : 0;
    const safeContentTop = Number.isFinite(params.contentTop) ? Math.max(0, params.contentTop) : 0;
    const safeProgress = Number.isFinite(params.anchorProgress)
        ? Math.max(-3, Math.min(3, params.anchorProgress))
        : 0;
    return Math.max(0, Math.round(safeDocTop - safeContentTop - safeProgress * safeHeight));
}

export type WatchScrollAnchorMode = 'top' | 'center';

export function pickCenterAnchorCandidate(
    cards: readonly AnchorCardRect[],
    contentTop: number,
    viewportHeight: number,
): { postIndex: number; progress: number } {
    const safeTop = Math.max(0, Number.isFinite(contentTop) ? contentTop : 0);
    const safeVh = Math.max(safeTop + 1, Number.isFinite(viewportHeight) ? viewportHeight : 1);
    const visibleCenter = safeTop + (safeVh - safeTop) * 0.5;
    let best: AnchorCardRect | null = null;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        if (!Number.isFinite(card.postIndex) || card.postIndex < 0) continue;
        if (!Number.isFinite(card.top) || !Number.isFinite(card.bottom)) continue;
        const cardCenter = (card.top + card.bottom) * 0.5;
        const dist = Math.abs(cardCenter - visibleCenter);
        if (dist < bestDist - 0.5 || (Math.abs(dist - bestDist) <= 0.5 && (!best || card.postIndex < best.postIndex))) {
            bestDist = dist;
            best = card;
        }
    }
    if (!best) return { postIndex: 0, progress: 0 };
    const cardHeight = Math.max(1, Number.isFinite(best.height) ? best.height : (best.bottom - best.top));
    const cardCenter = (best.top + best.bottom) * 0.5;
    const progress = (cardCenter - visibleCenter) / cardHeight;
    return {
        postIndex: best.postIndex,
        progress: Math.max(-3, Math.min(3, progress)),
    };
}

export function computeCenterAnchorScrollTop(params: {
    cardDocTop: number;
    cardHeight: number;
    contentTop: number;
    viewportHeight: number;
    anchorProgress: number;
}): number {
    const safeHeight = Math.max(1, Number.isFinite(params.cardHeight) ? params.cardHeight : 1);
    const safeDocTop = Number.isFinite(params.cardDocTop) ? params.cardDocTop : 0;
    const safeContentTop = Math.max(0, Number.isFinite(params.contentTop) ? params.contentTop : 0);
    const safeVh = Math.max(safeContentTop + 1, Number.isFinite(params.viewportHeight) ? params.viewportHeight : 1);
    const visibleCenter = safeContentTop + (safeVh - safeContentTop) * 0.5;
    const cardDocCenter = safeDocTop + safeHeight * 0.5;
    const safeProgress = Number.isFinite(params.anchorProgress)
        ? Math.max(-3, Math.min(3, params.anchorProgress))
        : 0;
    return Math.max(0, Math.round(cardDocCenter - visibleCenter - safeProgress * safeHeight));
}

export function shouldSnapScrollToTop(
    scrollPostIndex: number,
    scrollRatio: number,
    scrollAnchorProgress?: number,
    scrollAnchorMode: WatchScrollAnchorMode = 'top',
): boolean {
    if (!Number.isFinite(scrollRatio) || scrollRatio > 0.005) return false;
    if (scrollAnchorMode === 'center') return true;
    if (scrollPostIndex > 0) return false;
    if (typeof scrollAnchorProgress === 'number' && Number.isFinite(scrollAnchorProgress) && scrollAnchorProgress < -0.02) {
        return false;
    }
    return true;
}

