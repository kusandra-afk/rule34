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
