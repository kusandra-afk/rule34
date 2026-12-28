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
