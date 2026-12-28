import {
    computePostsSignature,
    type WatchFullscreenState,
    type WatchGalleryBridge,
    type WatchMediaItemState,
    type WatchPost,
    type WatchSafeScreenState,
    type WatchServices,
} from './watchTypes';
import type { WatchRoomManager } from './watchRoom';
import type { Post } from '../../../shared/types/index';
import {
    applyHostColumnCount,
    computeAnchorScrollTop,
    computeCenterAnchorScrollTop,
    computeHostPlaybackTime,
    getAnchorViewportY,
    pickCenterAnchorCandidate,
    restoreViewerColumnCount,
    shouldBlockViewerScroll,
    shouldSnapScrollToTop,
    smoothScrollToward,
    type AnchorCardRect,
    type WatchScrollAnchorMode,
} from './watchViewerPolicy';
import { t } from '../../../shared/i18n/i18n';
import { getSafeScreen } from '../../../shared/state/safeScreenState';
import { setWatchSessionChromeLocked } from './watchViewerChrome';

interface ViewerBackupState {
    currentPosts: Post[];
    realCount: number;
    isFavoritesActive: boolean;
    scrollY: number;
    modeWasFavorites: boolean;
    currentColumns: number | null;
    isCustomColumns: boolean;
}

interface GifImageBridge extends HTMLImageElement {
    playGif?: () => void;
    pauseGif?: () => void;
    isGifPlaying?: () => boolean;
}

interface ManagedVideoBridge extends HTMLVideoElement {
    _videoPlayerInstance?: {
        _setMuted?: (muted: boolean) => void;
        _setWatchHostState?: (hostTime: number, playing: boolean, onUserSeek?: () => void) => void;
        _setWatchControlLock?: (locked: boolean) => void;
    } | null;
}

export interface WatchGallerySyncCallbacks {
    onStatusChange?: () => void;
    onAutoplayBlocked?: (blocked: boolean) => void;
    onViewerFullscreenDetached?: (detached: boolean) => void;
}

const HOST_POLL_MS = 350;
const HOST_SCROLL_THROTTLE_MS = 50;
const HOST_VIDEO_DRIFT_MS = 1500;
const VIDEO_SEEK_THRESHOLD_SEC = 1.1;
const WATCH_SCROLL_ALLOWED = '.watch-hud, .r34-grid-inspector, .media-details-drawer, .fullscreen-info-drawer, .settings-modal, .gallery-video-controls-wrapper, input[type="range"]';

const WATCH_CARD_SELECTOR = '.media-container[data-idx], .media-placeholder-slot[data-idx]';

function getVisibleContentBounds(): { contentTop: number; contentBottom: number } {
    const vh = window.innerHeight || 1;
    let contentTop = 0;
    document.querySelectorAll<HTMLElement>('.r34-search-block, .r34-search-mini').forEach((element) => {
        if (element.classList.contains('r34-search-block') && element.closest('.search-container.is-scrolled-away')) {
            return;
        }
        const style = window.getComputedStyle(element);
        if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return;
        const rect = element.getBoundingClientRect();
        if (rect.height <= 0) return;
        if (rect.bottom > 0 && rect.top < vh) {
            contentTop = Math.max(contentTop, Math.min(vh, rect.bottom));
        }
    });
    let contentBottom = vh;
    const bottomNav = document.querySelector<HTMLElement>('.mobile-bottom-nav');
    if (bottomNav) {
        const style = window.getComputedStyle(bottomNav);
        if (style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) > 0) {
            const rect = bottomNav.getBoundingClientRect();
            if (rect.height > 0 && rect.top < vh && rect.bottom > contentTop) {
                contentBottom = Math.min(contentBottom, Math.max(contentTop + 1, rect.top));
            }
        }
    }
    return { contentTop, contentBottom };
}

function getCurrentScrollRatio(): number {
    const doc = document.documentElement;
    const maxScroll = Math.max(0, (doc.scrollHeight || document.body.scrollHeight || 0) - window.innerHeight);
    if (maxScroll <= 0) return 0;
    return Math.max(0, Math.min(1, window.scrollY / maxScroll));
}

function findCardByIndex(root: HTMLElement, idx: number): HTMLElement | null {
    return root.querySelector<HTMLElement>(
        `.media-container[data-idx="${idx}"], .media-placeholder-slot[data-idx="${idx}"]`,
    );
}

function getTopVisibleCardInfo(root: HTMLElement | null): { index: number; offsetRatio: number } {
    if (!root) return { index: 0, offsetRatio: 0 };
    const cards = root.querySelectorAll<HTMLElement>(WATCH_CARD_SELECTOR);
    if (cards.length === 0) return { index: 0, offsetRatio: 0 };
    const { contentTop, contentBottom } = getVisibleContentBounds();
    const targetY = getAnchorViewportY(0.25, contentBottom, contentTop);
    let bestIdx = 0;
    let bestOffsetRatio = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < cards.length; i++) {
        const el = cards[i];
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;
        if (rect.bottom < 0 || rect.top > contentBottom) continue;
        const dist = Math.abs(rect.top - targetY);
        if (dist < bestDist) {
            bestDist = dist;
            const parsed = Number.parseInt(el.dataset.idx || '0', 10);
            if (Number.isFinite(parsed) && parsed >= 0) {
                bestIdx = parsed;
                bestOffsetRatio = (rect.top - contentTop) / Math.max(1, contentBottom - contentTop);
            }
        }
    }
    return { index: bestIdx, offsetRatio: bestOffsetRatio };
}

/** Опорная карточка в центре видимой области и её сдвиг в долях высоты карточки. */
function getCenterAnchorCardInfo(root: HTMLElement | null): { postIndex: number; progress: number } {
    if (!root) return { postIndex: 0, progress: 0 };
    const cards = root.querySelectorAll<HTMLElement>(WATCH_CARD_SELECTOR);
    if (cards.length === 0) return { postIndex: 0, progress: 0 };
    const { contentTop, contentBottom } = getVisibleContentBounds();
    const rects: AnchorCardRect[] = [];
    for (let i = 0; i < cards.length; i++) {
        const el = cards[i];
        const parsed = Number.parseInt(el.dataset.idx || '', 10);
        if (!Number.isFinite(parsed) || parsed < 0) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;
        rects.push({
            postIndex: parsed,
            top: rect.top,
            bottom: rect.bottom,
            height: rect.height,
        });
    }
    return pickCenterAnchorCandidate(rects, contentTop, contentBottom);
}

function isFullscreenInfoDrawerOpen(container: HTMLElement | null): boolean {
    if (!container) return false;
    const drawer = container.querySelector('.fullscreen-info-drawer');
    return Boolean(drawer && drawer.classList.contains('open'));
}

function getPostIdFromMediaElement(
    el: HTMLElement,
    gallery: WatchGalleryBridge | null,
    posts: Post[],
): string | number | null {
    if (el.closest('.media-fullscreen-container') && gallery && gallery.fullscreenIdx !== null) {
        const activeList = gallery._activeFullscreenPosts || posts;
        return activeList[gallery.fullscreenIdx]?.id ?? null;
    }
    const card = el.closest<HTMLElement>('[data-idx]');
    if (!card) return null;
    const idx = Number.parseInt(card.dataset.idx || '', 10);
    if (!Number.isFinite(idx) || idx < 0) return null;
    return posts[idx]?.id ?? null;
}

export class WatchGallerySync {
    private room: WatchRoomManager;
    private services: WatchServices;
    private callbacks: WatchGallerySyncCallbacks;
    private mode: 'idle' | 'host' | 'viewer' = 'idle';

    // Host state
    private pollTimer: ReturnType<typeof setInterval> | null = null;
    private videoTimer: ReturnType<typeof setInterval> | null = null;
    private scrollTimer: ReturnType<typeof setTimeout> | null = null;
    private postExitScrollTimer: ReturnType<typeof setTimeout> | null = null;
    private hostMicroRaf: number | null = null;
    private lastScrollSentAt = 0;
    private lastPostsSig = '';
    private lastQuery = '';
    private lastIsFav = false;
    private lastInspectorIdx: number | null = null;
    private lastFsOpen = false;
    private lastFsIdx = -1;
    private lastFsInfoOpen = false;
    private boundScrollHandler: (() => void) | null = null;
    private boundDocPlay: ((e: Event) => void) | null = null;
    private boundDocPause: ((e: Event) => void) | null = null;
    private boundDocSeeked: ((e: Event) => void) | null = null;
    private hostBodyObserver: MutationObserver | null = null;
    private hostFsInnerObserver: MutationObserver | null = null;
    private observedHostFsContainer: HTMLElement | null = null;
    private hostProfileObserver: MutationObserver | null = null;
    private hostGifObserver: MutationObserver | null = null;

    // Viewer state
    private backup: ViewerBackupState | null = null;
    private viewerPosts: WatchPost[] = [];
    private viewerIsFavorites = false;
    private viewerQuery = '';
    private hasReceivedFirstPosts = false;
    private isRemoteUpdate = false;
    private isApplyingRemoteMedia = false;
    private viewerOpenedFullscreen = false;
    private viewerDetachedFullscreen = false;
    private lastHostFsIndex = -1;
    private lastHostFsPostId: string | number | null = null;
    private autoplayBlocked = false;
    private viewerFsObserver: MutationObserver | null = null;
    private viewerGridObserver: MutationObserver | null = null;
    private viewerMediaStates = new Map<string, WatchMediaItemState>();
    private viewerMediaReceivedAt = new Map<string, number>();
    private boundViewerScrollLock: ((event: WheelEvent | TouchEvent) => void) | null = null;
    private boundViewerKeyLock: ((event: KeyboardEvent) => void) | null = null;
    private lastColumnCount = -1;
    private viewerSeekNeedsResync = false;
    private lastSafeScreenKey = '';
    private viewerSyncedSafeScreen = false;
    private viewerScrollTarget: number | null = null;
    private viewerScrollRaf: number | null = null;
    private viewerScrollLastTs = 0;
    private viewerResizeRaf: number | null = null;
    private boundViewerResize: (() => void) | null = null;
    private viewerGridResizeObserver: ResizeObserver | null = null;
    private lastViewerScrollHeight = 0;
    private viewerNeedsAnchorResync = false;

    constructor(
        room: WatchRoomManager,
        services: WatchServices,
        callbacks: WatchGallerySyncCallbacks = {},
    ) {
        this.room = room;
        this.services = services;
        this.callbacks = callbacks;
    }

    getMode(): 'idle' | 'host' | 'viewer' {
        return this.mode;
    }

    isViewerFullscreenDetached(): boolean {
        return this.viewerDetachedFullscreen;
    }

    isViewerFullscreenOverlay(): boolean {
        if (this.mode !== 'viewer' || !this.viewerOpenedFullscreen) return false;
        const container = this.getGallery()?.fullscreenContainer;
        return Boolean(container && container.classList.contains('media-fullscreen-container--overlay') && !document.fullscreenElement);
    }

    isAutoplayBlocked(): boolean {
        return this.autoplayBlocked;
    }

    getViewerQueryLabel(): string {
        if (this.viewerIsFavorites) return 'Избранное';
        return this.viewerQuery ? `Поиск: ${this.viewerQuery}` : 'Лента';
    }

    private getGallery(): WatchGalleryBridge | null {
        return this.services.gallery || null;
    }

    private getHostActivePosts(): Post[] {
        const g = this.getGallery();
        if (!g) return [];
        return g.isFavoritesActive ? (g.favoritesPosts || []) : (g.currentPosts || []);
    }

    private getActiveQuery(): string {
        const ctrlQuery = this.services.galleryController?.getActiveQuery?.();
        if (typeof ctrlQuery === 'string' && ctrlQuery.trim()) return ctrlQuery.trim();
        const lastQuery = this.services.galleryController?.lastTagsQuery;
        if (typeof lastQuery === 'string' && lastQuery.trim()) return lastQuery.trim();
        const tsQuery = this.services.tagSearch?.getTagsQuery?.();
        if (typeof tsQuery === 'string' && tsQuery.trim()) return tsQuery.trim();
        const activeTags = this.services.tagSearch?.activeTags;
        if (Array.isArray(activeTags)) {
            return activeTags.filter((tag) => tag.active).map((tag) => tag.value).join(' ').trim();
        }
        return '';
    }

    private scheduleHostSnapshot(): void {
        if (this.mode !== 'host' || this.hostMicroRaf !== null) return;
        this.hostMicroRaf = requestAnimationFrame(() => {
            this.hostMicroRaf = null;
            if (this.mode === 'host') {
                this.captureHostSnapshot(false);
            }
        });
    }

    startHost(): void {
        this.stop();
        this.mode = 'host';
        setWatchSessionChromeLocked('host');
        this.captureHostSnapshot(true);

        this.boundScrollHandler = () => {
            if (this.mode !== 'host') return;
            const g = this.getGallery();
            if (g?.fullscreenContainer) return;
            const now = Date.now();
            const remaining = HOST_SCROLL_THROTTLE_MS - (now - this.lastScrollSentAt);
            if (remaining <= 0) {
                this.lastScrollSentAt = now;
                this.pushHostScroll();
            } else if (!this.scrollTimer) {
                this.scrollTimer = setTimeout(() => {
                    this.scrollTimer = null;
                    this.lastScrollSentAt = Date.now();
                    if (this.mode === 'host' && !this.getGallery()?.fullscreenContainer) {
                        this.pushHostScroll();
                    }
                }, remaining);
            }
        };
        window.addEventListener('scroll', this.boundScrollHandler, { passive: true });

        // Capture play/pause/seeked on every video (inline grid + fullscreen).
        const onVideoStateChange = (event: Event, kind: 'play' | 'pause' | 'seeked') => {
            if (this.mode !== 'host') return;
            const target = event.target;
            if (!(target instanceof HTMLVideoElement)) return;
            const isFullscreen = Boolean(target.closest('.media-fullscreen-container'));
            const g = this.getGallery();
            const postId = getPostIdFromMediaElement(target, g, this.getHostActivePosts());
            if (postId === null) return;

            this.room.hostUpdateMedia({
                postId,
                mediaType: 'video',
                playing: !target.paused,
                currentTime: target.currentTime || 0,
                isFullscreen,
            });
            if (isFullscreen) {
                this.room.hostUpdateVideo(target.currentTime || 0, target.paused, postId);
            }
        };

        this.boundDocPlay = (e: Event) => onVideoStateChange(e, 'play');
        this.boundDocPause = (e: Event) => onVideoStateChange(e, 'pause');
        this.boundDocSeeked = (e: Event) => onVideoStateChange(e, 'seeked');
        document.addEventListener('play', this.boundDocPlay, true);
        document.addEventListener('pause', this.boundDocPause, true);
        document.addEventListener('seeked', this.boundDocSeeked, true);

        // Observe GIF toggle attribute changes in both gallery and favorites grids.
        const g = this.getGallery();
        this.hostGifObserver = new MutationObserver((mutations) => {
            if (this.mode !== 'host') return;
            const gallery = this.getGallery();
            const activePosts = this.getHostActivePosts();
            for (const m of mutations) {
                const target = m.target;
                if (!(target instanceof HTMLImageElement)) continue;
                if (target.dataset.isGif !== 'true') continue;
                const currentVal = target.dataset.gifPlaying || 'false';
                if (m.oldValue === null && currentVal === 'false') continue;
                if (m.oldValue === currentVal) continue;
                const postId = getPostIdFromMediaElement(target, gallery, activePosts);
                if (postId === null) continue;
                this.room.hostUpdateMedia({
                    postId,
                    mediaType: 'gif',
                    playing: currentVal === 'true',
                    currentTime: 0,
                    isFullscreen: false,
                });
            }
        });
        [g?.resultsDiv, g?.profileResultsDiv].forEach((root) => {
            if (root && this.hostGifObserver) {
                this.hostGifObserver.observe(root, {
                    attributes: true,
                    subtree: true,
                    attributeFilter: ['data-gif-playing'],
                    attributeOldValue: true,
                });
            }
        });

        // React immediately to fullscreen open/close on document.body.
        this.hostBodyObserver = new MutationObserver(() => {
            if (this.mode === 'host') {
                this.captureHostSnapshot(false);
            }
        });
        this.hostBodyObserver.observe(document.body, { childList: true });

        // React immediately when async /api/enrich-favorites populates profile grid cards.
        const profileRoot = g?.profileResultsDiv || document.getElementById('profile-results');
        if (profileRoot) {
            this.hostProfileObserver = new MutationObserver(() => {
                if (this.mode === 'host') {
                    this.scheduleHostSnapshot();
                }
            });
            this.hostProfileObserver.observe(profileRoot, { childList: true, subtree: true });
        }

        this.pollTimer = setInterval(() => {
            if (this.mode === 'host') {
                this.captureHostSnapshot(false);
            }
        }, HOST_POLL_MS);

        this.videoTimer = setInterval(() => {
            if (this.mode === 'host') {
                this.syncHostVideoTick();
            }
        }, HOST_VIDEO_DRIFT_MS);
    }

    startViewer(): void {
        this.stop();
        this.mode = 'viewer';
        this.viewerDetachedFullscreen = false;
        this.viewerOpenedFullscreen = false;
        this.autoplayBlocked = false;
        this.hasReceivedFirstPosts = false;
        this.viewerMediaStates.clear();
        this.viewerMediaReceivedAt.clear();
        this.lastColumnCount = -1;
        document.body.classList.add('watch-viewer-active');
        setWatchSessionChromeLocked('viewer');

        const g = this.getGallery();
        const modeProfileBtn = document.getElementById('modeProfileBtn');
        if (g) {
            this.backup = {
                currentPosts: Array.isArray(g.currentPosts) ? [...g.currentPosts] : [],
                realCount: g.realCount || 0,
                isFavoritesActive: Boolean(g.isFavoritesActive),
                scrollY: window.scrollY || 0,
                modeWasFavorites: Boolean(modeProfileBtn?.classList.contains('active')),
                currentColumns: Number.isInteger(g.currentColumns) ? Number(g.currentColumns) : null,
                isCustomColumns: Boolean(g.isCustomColumns),
            };
        }
        this.installViewerInputLocks();
        const photoViewer = (g as (WatchGalleryBridge & { _photoViewer?: { pause?: () => void } }) | null)?._photoViewer;
        photoViewer?.pause?.();
        this.startViewerFullscreenWatcher();
        this.startViewerGridObserver();
        this.installViewerLayoutResync();
        this.applyHostColumns(this.room.state.columnCount || 0);
        this.lastSafeScreenKey = '';
        this.viewerSyncedSafeScreen = false;
        this.applySafeScreen(this.room.state.safeScreen || null);
    }

    stop(restoreViewer = true): void {
        if (this.pollTimer) {
            clearInterval(this.pollTimer);
            this.pollTimer = null;
        }
        if (this.videoTimer) {
            clearInterval(this.videoTimer);
            this.videoTimer = null;
        }
        if (this.scrollTimer) {
            clearTimeout(this.scrollTimer);
            this.scrollTimer = null;
        }
        if (this.postExitScrollTimer) {
            clearTimeout(this.postExitScrollTimer);
            this.postExitScrollTimer = null;
        }
        this.cancelViewerScroll();
        if (this.hostMicroRaf !== null) {
            cancelAnimationFrame(this.hostMicroRaf);
            this.hostMicroRaf = null;
        }
        if (this.boundScrollHandler) {
            window.removeEventListener('scroll', this.boundScrollHandler);
            this.boundScrollHandler = null;
        }
        if (this.boundDocPlay) {
            document.removeEventListener('play', this.boundDocPlay, true);
            this.boundDocPlay = null;
        }
        if (this.boundDocPause) {
            document.removeEventListener('pause', this.boundDocPause, true);
            this.boundDocPause = null;
        }
        if (this.boundDocSeeked) {
            document.removeEventListener('seeked', this.boundDocSeeked, true);
            this.boundDocSeeked = null;
        }
        if (this.hostBodyObserver) {
            this.hostBodyObserver.disconnect();
            this.hostBodyObserver = null;
        }
        if (this.hostFsInnerObserver) {
            this.hostFsInnerObserver.disconnect();
            this.hostFsInnerObserver = null;
        }
        this.observedHostFsContainer = null;
        if (this.hostProfileObserver) {
            this.hostProfileObserver.disconnect();
            this.hostProfileObserver = null;
        }
        if (this.hostGifObserver) {
            this.hostGifObserver.disconnect();
            this.hostGifObserver = null;
        }
        if (this.viewerFsObserver) {
            this.viewerFsObserver.disconnect();
            this.viewerFsObserver = null;
        }
        if (this.boundFsChangeHandler) {
            document.removeEventListener('fullscreenchange', this.boundFsChangeHandler);
            this.boundFsChangeHandler = null;
        }
        if (this.viewerGridObserver) {
            this.viewerGridObserver.disconnect();
            this.viewerGridObserver = null;
        }
        this.removeViewerLayoutResync();
        this.removeViewerInputLocks();
        this.clearViewerVideoLocks();
        if (this.mode === 'viewer' && this.viewerSyncedSafeScreen) {
            const handle = getSafeScreen();
            if (handle?.isActive) handle.close?.();
        }
        this.viewerSyncedSafeScreen = false;
        this.lastSafeScreenKey = '';

        if (this.mode === 'viewer' && restoreViewer) {
            this.restoreViewerGallery();
        } else {
            const gallery = this.getGallery();
            if (gallery) gallery.watchViewerColumnOverride = null;
            this.setViewerFavoritesChrome(false, false);
        }

        this.mode = 'idle';
        document.body.classList.remove('watch-viewer-active');
        setWatchSessionChromeLocked(null);
        this.viewerOpenedFullscreen = false;
        this.viewerDetachedFullscreen = false;
        this.autoplayBlocked = false;
        this.hasReceivedFirstPosts = false;
        this.viewerMediaStates.clear();
        this.viewerMediaReceivedAt.clear();
        this.viewerSeekNeedsResync = false;
        this.lastColumnCount = -1;
        this.viewerNeedsAnchorResync = false;
        this.lastPostsSig = '';
        this.lastFsOpen = false;
        this.lastFsIdx = -1;
        this.lastFsInfoOpen = false;
        this.lastInspectorIdx = null;
    }

    private setViewerFavoritesChrome(isFavorites: boolean, restoreOriginal: boolean): void {
        document.body.classList.toggle('watch-viewer-favorites', isFavorites);
        const modeGalleryBtn = document.getElementById('modeGalleryBtn');
        const modeProfileBtn = document.getElementById('modeProfileBtn');
        const mobileGalleryBtn = document.getElementById('mobileNavGallery');
        const mobileFavBtn = document.getElementById('mobileNavFavorites');
        const activeFav = restoreOriginal ? Boolean(this.backup?.modeWasFavorites) : isFavorites;
        modeGalleryBtn?.classList.toggle('active', !activeFav);
        modeProfileBtn?.classList.toggle('active', activeFav);
        mobileGalleryBtn?.classList.toggle('active', !activeFav);
        mobileFavBtn?.classList.toggle('active', activeFav);
    }

    private restoreViewerGallery(): void {
        const g = this.getGallery();
        if (!g) return;
        this.isRemoteUpdate = true;
        try {
            if (this.viewerOpenedFullscreen && g.fullscreenContainer) {
                g.fullscreenViewer._exitFullscreen();
            }
            this.setViewerFavoritesChrome(false, true);
            if (this.backup) {
                const restored = restoreViewerColumnCount({
                    currentColumns: this.backup.currentColumns ?? (Number(g.currentColumns) || 1),
                    isCustomColumns: this.backup.isCustomColumns,
                });
                g.watchViewerColumnOverride = null;
                g.currentColumns = restored.currentColumns;
                g.isCustomColumns = restored.isCustomColumns;
                if (this.backup.isFavoritesActive && typeof g.showFavoritesView === 'function') {
                    g.showFavoritesView(false);
                } else {
                    g.showGalleryView();
                    g.displayResults(this.backup.currentPosts, this.backup.realCount);
                }
                g.applyColumnsStyle?.();
                g.updateAutoSlide?.();
                const restoreY = this.backup.scrollY;
                requestAnimationFrame(() => {
                    window.scrollTo({ top: restoreY, behavior: 'auto' });
                });
            }
        } finally {
            this.backup = null;
            this.isRemoteUpdate = false;
        }
    }

    private syncHostFsObserver(fsContainer: HTMLDivElement | null): void {
        if (fsContainer === this.observedHostFsContainer) return;
        if (this.hostFsInnerObserver) {
            this.hostFsInnerObserver.disconnect();
            this.hostFsInnerObserver = null;
        }
        this.observedHostFsContainer = fsContainer;
        if (!fsContainer) return;

        this.hostFsInnerObserver = new MutationObserver(() => {
            if (this.mode === 'host') {
                this.scheduleHostSnapshot();
            }
        });
        this.hostFsInnerObserver.observe(fsContainer, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['class'],
        });
    }

    private installViewerInputLocks(): void {
        this.boundViewerScrollLock = (event) => {
            const target = event.target instanceof Element ? event.target : null;
            const allowed = Boolean(target?.closest(WATCH_SCROLL_ALLOWED));
            if (shouldBlockViewerScroll(this.mode === 'viewer', allowed)) event.preventDefault();
        };
        this.boundViewerKeyLock = (event) => {
            if (!['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) return;
            const target = event.target instanceof Element ? event.target : null;
            const allowed = Boolean(target?.closest(
                `${WATCH_SCROLL_ALLOWED}, input, textarea, select, [contenteditable="true"]`,
            ));
            if (shouldBlockViewerScroll(this.mode === 'viewer', allowed)) event.preventDefault();
        };
        document.addEventListener('wheel', this.boundViewerScrollLock, { capture: true, passive: false });
        document.addEventListener('touchmove', this.boundViewerScrollLock, { capture: true, passive: false });
        document.addEventListener('keydown', this.boundViewerKeyLock, true);
    }

    private removeViewerInputLocks(): void {
        if (this.boundViewerScrollLock) {
            document.removeEventListener('wheel', this.boundViewerScrollLock, true);
            document.removeEventListener('touchmove', this.boundViewerScrollLock, true);
            this.boundViewerScrollLock = null;
        }
        if (this.boundViewerKeyLock) {
            document.removeEventListener('keydown', this.boundViewerKeyLock, true);
            this.boundViewerKeyLock = null;
        }
    }

    private scheduleViewerScrollResync(): void {
        if (this.mode !== 'viewer' || this.viewerResizeRaf !== null) return;
        this.viewerResizeRaf = requestAnimationFrame(() => {
            this.viewerResizeRaf = null;
            if (this.mode !== 'viewer' || this.room.state.fullscreen.open) return;
            const g = this.getGallery();
            if (!g || g.fullscreenContainer) return;
            const docHeight = document.documentElement.scrollHeight || document.body.scrollHeight || 0;
            this.lastViewerScrollHeight = docHeight;
            this.applyScroll(
                this.room.state.scrollRatio,
                this.room.state.scrollPostIndex,
                this.room.state.scrollOffsetRatio,
                'offset',
                this.room.state.scrollAnchorPostIndex,
                this.room.state.scrollAnchorProgress,
                true,
                this.room.state.scrollAnchorMode,
            );
        });
    }

    private installViewerLayoutResync(): void {
        this.removeViewerLayoutResync();
        this.lastViewerScrollHeight = document.documentElement.scrollHeight || document.body.scrollHeight || 0;
        this.boundViewerResize = () => {
            this.scheduleViewerScrollResync();
        };
        window.addEventListener('resize', this.boundViewerResize, { passive: true });
        if (typeof ResizeObserver !== 'undefined') {
            const resultsDiv = this.getGallery()?.resultsDiv;
            if (resultsDiv) {
                this.viewerGridResizeObserver = new ResizeObserver(() => {
                    if (this.mode !== 'viewer' || this.room.state.fullscreen.open) return;
                    const docHeight = document.documentElement.scrollHeight || document.body.scrollHeight || 0;
                    if (Math.abs(docHeight - this.lastViewerScrollHeight) < 8) return;
                    this.scheduleViewerScrollResync();
                });
                this.viewerGridResizeObserver.observe(resultsDiv);
            }
        }
    }

    private removeViewerLayoutResync(): void {
        if (this.viewerResizeRaf !== null) {
            cancelAnimationFrame(this.viewerResizeRaf);
            this.viewerResizeRaf = null;
        }
        if (this.boundViewerResize) {
            window.removeEventListener('resize', this.boundViewerResize);
            this.boundViewerResize = null;
        }
        if (this.viewerGridResizeObserver) {
            this.viewerGridResizeObserver.disconnect();
            this.viewerGridResizeObserver = null;
        }
        this.lastViewerScrollHeight = 0;
    }

    private clearViewerVideoLocks(): void {
        const g = this.getGallery();
        const videos = new Set<HTMLVideoElement>();
        g?.resultsDiv?.querySelectorAll<HTMLVideoElement>('video').forEach((video) => videos.add(video));
        g?.fullscreenContainer?.querySelectorAll<HTMLVideoElement>('video').forEach((video) => videos.add(video));
        videos.forEach((video) => {
            (video as ManagedVideoBridge)._videoPlayerInstance?._setWatchControlLock?.(false);
            delete video.dataset.watchHostLocked;
        });
    }

    applyHostColumns(columnCount: number): void {
        if (this.mode !== 'viewer') return;
        const g = this.getGallery();
        if (!g || !Number.isInteger(columnCount) || columnCount < 1 || columnCount > 12) return;
        const applied = applyHostColumnCount({
            currentColumns: Number(g.currentColumns) || columnCount,
            isCustomColumns: Boolean(g.isCustomColumns),
        }, columnCount);
        g.watchViewerColumnOverride = columnCount;
        g.currentColumns = applied.currentColumns;
        g.isCustomColumns = applied.isCustomColumns;
        g.applyColumnsStyle?.();
        if (g.isFavoritesActive && typeof g.renderProfileFavorites === 'function') {
            void g.renderProfileFavorites(false);
        }
    }

    private captureHostSnapshot(force: boolean): void {
        const g = this.getGallery();
        if (!g) return;

        const isFav = Boolean(g.isFavoritesActive);
        const posts = isFav ? (g.favoritesPosts || []) : (g.currentPosts || []);
        const query = this.getActiveQuery();
        const sig = computePostsSignature(posts);

        if (force || sig !== this.lastPostsSig || isFav !== this.lastIsFav || query !== this.lastQuery) {
            this.lastPostsSig = sig;
            this.lastIsFav = isFav;
            this.lastQuery = query;
            this.room.hostSetPosts(posts, {
                query,
                isFavorites: isFav,
                totalCount: isFav ? posts.length : (g.realCount || posts.length),
            });
            this.callbacks.onStatusChange?.();
        }

        if (force) {
            this.pushHostScroll();
        }

        const inspectorIdx = typeof g._inspectorActiveIndex === 'number' ? g._inspectorActiveIndex : null;
        if (force || inspectorIdx !== this.lastInspectorIdx) {
            this.lastInspectorIdx = inspectorIdx;
            this.room.hostUpdateInspector(inspectorIdx);
        }
        const columnCount = g.getDisplayedColumns?.() ?? g.currentColumns;
        if (typeof columnCount === 'number' && Number.isInteger(columnCount) && columnCount > 0
            && (force || columnCount !== this.lastColumnCount)) {
            this.lastColumnCount = columnCount;
            this.room.hostUpdateColumns(columnCount);
        }
        this.syncHostSafeScreen(force);

        const fsOpen = Boolean(g.fullscreenContainer && g.fullscreenIdx !== null);
        this.syncHostFsObserver(fsOpen ? g.fullscreenContainer : null);
        const fsIdx = fsOpen && g.fullscreenIdx !== null ? g.fullscreenIdx : 0;
        const fsInfoOpen = fsOpen ? isFullscreenInfoDrawerOpen(g.fullscreenContainer) : false;

        if (force || fsOpen !== this.lastFsOpen || fsIdx !== this.lastFsIdx || fsInfoOpen !== this.lastFsInfoOpen) {
            const wasFsOpen = this.lastFsOpen;
            const prevFsIdx = this.lastFsIdx;
            this.lastFsOpen = fsOpen;
            this.lastFsIdx = fsIdx;
            this.lastFsInfoOpen = fsInfoOpen;

            const currentPost = fsOpen ? posts[fsIdx] : null;
            const video = fsOpen ? g.fullscreenContainer?.querySelector<HTMLVideoElement>('video') : null;
            const root = isFav ? g.profileResultsDiv : g.resultsDiv;
            const exitInfo = !fsOpen ? getTopVisibleCardInfo(root) : undefined;
            const exitAnchor = !fsOpen ? getCenterAnchorCardInfo(root) : undefined;
            const exitPostIdx = !fsOpen
                ? (wasFsOpen && prevFsIdx > 0 && (!exitInfo || exitInfo.index <= 0) ? prevFsIdx : (exitInfo?.index ?? 0))
                : undefined;
            const exitOffsetRatio = !fsOpen
                ? (wasFsOpen && prevFsIdx > 0 && (!exitInfo || exitInfo.index <= 0) ? 0.35 : exitInfo?.offsetRatio)
                : undefined;
            const rawExitRatio = !fsOpen ? getCurrentScrollRatio() : undefined;
            const exitRatio = !fsOpen
                ? (rawExitRatio && rawExitRatio > 0.015
                    ? rawExitRatio
                    : (wasFsOpen && prevFsIdx > 0 && posts.length > 1 ? prevFsIdx / (posts.length - 1) : (rawExitRatio ?? 0)))
                : undefined;

            this.room.hostUpdateFullscreen({
                open: fsOpen,
                index: fsIdx,
                postId: currentPost?.id ?? null,
                infoOpen: fsInfoOpen,
                videoTime: video ? video.currentTime : 0,
                videoPaused: video ? video.paused : true,
                updatedAt: Date.now(),
                scrollRatio: exitRatio,
                scrollPostIndex: exitPostIdx,
                scrollOffsetRatio: exitOffsetRatio,
                scrollAnchorPostIndex: exitAnchor?.postIndex,
                scrollAnchorProgress: exitAnchor?.progress,
                scrollAnchorMode: exitAnchor ? 'center' : undefined,
            });

            if (wasFsOpen && !fsOpen) {
                this.lastScrollSentAt = 0;
                if (this.postExitScrollTimer) clearTimeout(this.postExitScrollTimer);
                this.postExitScrollTimer = setTimeout(() => {
                    this.postExitScrollTimer = null;
                    if (this.mode === 'host' && !this.getGallery()?.fullscreenContainer) {
                        this.pushHostScroll();
                    }
                }, 95);
            }
        }
    }

    private syncHostSafeScreen(force: boolean): void {
        const handle = getSafeScreen();
        const active = Boolean(handle?.isActive);
        const item = active ? handle?.currentItem || null : null;
        const key = active && item
            ? `${item.type}:${item.filename}:${item.url}`
            : (active ? 'active' : '');
        if (!force && key === this.lastSafeScreenKey) return;
        this.lastSafeScreenKey = key;
        this.room.hostUpdateSafeScreen({
            active,
            item: item
                ? { filename: item.filename, url: item.url, type: item.type }
                : null,
        });
    }

    applySafeScreen(safeScreen: WatchSafeScreenState | null | undefined): void {
        if (this.mode !== 'viewer') return;
        const handle = getSafeScreen();
        if (!handle) return;
        const active = Boolean(safeScreen?.active);
        const item = active ? safeScreen?.item || null : null;
        const key = active
            ? `1:${item?.type || ''}:${item?.filename || ''}:${item?.url || ''}`
            : '0';
        if (key === this.lastSafeScreenKey) return;
        this.lastSafeScreenKey = key;
        if (!active) {
            if (this.viewerSyncedSafeScreen && handle.isActive) handle.close?.();
            this.viewerSyncedSafeScreen = false;
            return;
        }
        this.viewerSyncedSafeScreen = true;
        if (item && item.url && typeof handle.open === 'function') {
            handle.open(
                {
                    filename: item.filename || 'safe-screen',
                    url: item.url,
                    type: item.type,
                },
                {
                    onLoadError: () => {
                        if (!this.viewerSyncedSafeScreen) return;
                        if (handle.isActive) handle.close?.();
                        void handle.trigger?.();
                    },
                },
            );
            return;
        }
        void handle.trigger?.();
    }

    private pushHostScroll(): void {
        const g = this.getGallery();
        if (!g) return;
        const root = g.isFavoritesActive ? g.profileResultsDiv : g.resultsDiv;
        const info = getTopVisibleCardInfo(root);
        const anchor = getCenterAnchorCardInfo(root);
        this.room.hostUpdateScroll(
            getCurrentScrollRatio(),
            info.index,
            info.offsetRatio,
            anchor.postIndex,
            anchor.progress,
            'center',
        );
    }

    private syncHostVideoTick(): void {
        const g = this.getGallery();
        if (!g) return;
        const posts = this.getHostActivePosts();
        const video = this.lastFsOpen ? g.fullscreenContainer?.querySelector<HTMLVideoElement>('video') : null;
        if (video && !video.paused && video.readyState >= 2) {
            const postId = posts[this.lastFsIdx]?.id ?? null;
            this.room.hostUpdateVideo(video.currentTime, false, postId);
        }
        const root = g.isFavoritesActive ? g.profileResultsDiv : g.resultsDiv;
        root?.querySelectorAll<HTMLVideoElement>('video').forEach((gridVideo) => {
            if (gridVideo.paused || gridVideo.ended) return;
            const postId = getPostIdFromMediaElement(gridVideo, g, posts);
            if (postId === null) return;
            this.room.hostUpdateMedia({
                postId,
                mediaType: 'video',
                playing: true,
                currentTime: gridVideo.currentTime || 0,
                isFullscreen: false,
            });
        });
    }

    private boundFsChangeHandler: (() => void) | null = null;

    private startViewerFullscreenWatcher(): void {
        if (this.viewerFsObserver) this.viewerFsObserver.disconnect();
        this.viewerFsObserver = new MutationObserver(() => {
            if (this.mode !== 'viewer' || this.isRemoteUpdate) return;
            const g = this.getGallery();
            if (this.viewerOpenedFullscreen && !g?.fullscreenContainer && this.room.state.fullscreen.open) {
                this.viewerOpenedFullscreen = false;
                this.viewerDetachedFullscreen = true;
                this.callbacks.onViewerFullscreenDetached?.(true);
            }
        });
        this.viewerFsObserver.observe(document.body, { childList: true });

        if (this.boundFsChangeHandler) {
            document.removeEventListener('fullscreenchange', this.boundFsChangeHandler);
        }
        this.boundFsChangeHandler = () => {
            this.callbacks.onStatusChange?.();
        };
        document.addEventListener('fullscreenchange', this.boundFsChangeHandler);
    }

    private startViewerGridObserver(): void {
        if (this.viewerGridObserver) this.viewerGridObserver.disconnect();
        const resultsDiv = this.getGallery()?.resultsDiv;
        if (!resultsDiv) return;
        this.viewerGridObserver = new MutationObserver(() => {
            if (this.mode !== 'viewer') return;
            this.syncAllViewerGridMedia();
            this.lockUncontrolledViewerVideos();
            if (this.viewerNeedsAnchorResync && !this.room.state.fullscreen.open) {
                const anchorIdx = this.room.state.scrollAnchorPostIndex;
                const fallbackIdx = this.room.state.scrollPostIndex;
                const wantedIdx = typeof anchorIdx === 'number' && anchorIdx >= 0 ? anchorIdx : fallbackIdx;
                if (typeof wantedIdx === 'number' && wantedIdx >= 0 && findCardByIndex(resultsDiv, wantedIdx)) {
                    this.viewerNeedsAnchorResync = false;
                    this.scheduleViewerScrollResync();
                }
            }
        });
        this.viewerGridObserver.observe(resultsDiv, { childList: true, subtree: true });
    }

    private updateViewerFavoritesCount(totalCount: number): void {
        const countEl = this.getGallery()?.r34ResultsCount || document.getElementById('r34ResultsCount');
        if (!countEl) return;
        const val = document.createElement('span');
        val.className = 'r34-count-value';
        val.textContent = String(totalCount);
        const suffix = document.createElement('span');
        suffix.className = 'r34-count-suffix';
        suffix.textContent = t(' избранных · хост');
        countEl.replaceChildren(val, suffix);
    }

    // --- Viewer incoming handlers ---
    applyPosts(
        posts: WatchPost[],
        meta: { query: string; isFavorites: boolean; totalCount: number; complete: boolean },
    ): void {
        if (this.mode !== 'viewer') return;
        const g = this.getGallery();
        this.viewerQuery = meta.query;
        this.viewerIsFavorites = meta.isFavorites;
        if (meta.complete) {
            const isFirstBatch = !this.hasReceivedFirstPosts;
            this.hasReceivedFirstPosts = true;
            this.viewerPosts = posts;
            if (g) {
                this.isRemoteUpdate = true;
                try {
                    this.setViewerFavoritesChrome(meta.isFavorites, false);
                    g.showGalleryView();
                    this.applyHostColumns(this.room.state.columnCount || 0);
                    g.displayResults(posts, meta.totalCount);
                    this.applyHostColumns(this.room.state.columnCount || 0);
                    if (meta.isFavorites) {
                        this.updateViewerFavoritesCount(meta.totalCount);
                        if (posts.length === 0 && meta.totalCount > 0 && g.resultsDiv) {
                            const loadingMsg = document.createElement('div');
                            loadingMsg.className = 'gallery-loading-msg';
                            loadingMsg.textContent = t('Загрузка избранного организатора...');
                            g.resultsDiv.replaceChildren(loadingMsg);
                        }
                    }
                    if (g.fullscreenContainer) {
                        g._activeFullscreenPosts = posts;
                        g.fullscreenViewer._syncFullscreenNavState?.();
                    }
                } finally {
                    this.isRemoteUpdate = false;
                }
            }
            if (!this.room.state.fullscreen.open) {
                this.applyScroll(
                    this.room.state.scrollRatio,
                    this.room.state.scrollPostIndex,
                    this.room.state.scrollOffsetRatio,
                    'offset',
                    this.room.state.scrollAnchorPostIndex,
                    this.room.state.scrollAnchorProgress,
                    false,
                    this.room.state.scrollAnchorMode,
                );
                requestAnimationFrame(() => {
                    if (this.mode === 'viewer' && !this.room.state.fullscreen.open) {
                        this.applyScroll(
                            this.room.state.scrollRatio,
                            this.room.state.scrollPostIndex,
                            this.room.state.scrollOffsetRatio,
                            'offset',
                            this.room.state.scrollAnchorPostIndex,
                            this.room.state.scrollAnchorProgress,
                            false,
                            this.room.state.scrollAnchorMode,
                        );
                    }
                });
            }
            this.applyFullscreen(this.room.state.fullscreen, isFirstBatch);
            this.syncAllViewerGridMedia();
            this.lockUncontrolledViewerVideos();
            this.callbacks.onStatusChange?.();
            return;
        }

        // Fast-path for late joiners: if host is in fullscreen and target post already
        // arrived inside the priority chunk, open fullscreen without waiting for rest.
        const targetFs = this.room.state.fullscreen;
        if (targetFs.open && targetFs.postId !== null && g && !g.fullscreenContainer && !this.viewerDetachedFullscreen) {
            const matchIdx = posts.findIndex((item) => String(item.id) === String(targetFs.postId));
            if (matchIdx >= 0) {
                this.viewerPosts = posts;
                this.applyFullscreen({ ...targetFs, index: matchIdx }, true);
            }
        }
        this.callbacks.onStatusChange?.();
    }

    applyScroll(
        scrollRatio: number,
        scrollPostIndex: number,
        scrollOffsetRatio?: number,
        alignMode: 'offset' | 'center' = 'offset',
        scrollAnchorPostIndex?: number,
        scrollAnchorProgress?: number,
        instant = false,
        scrollAnchorMode: WatchScrollAnchorMode = 'top',
    ): void {
        if (this.mode !== 'viewer') return;
        const g = this.getGallery();
        if (g?.fullscreenContainer) return;

        const doc = document.documentElement;
        const docHeight = doc.scrollHeight || document.body.scrollHeight || 0;
        const maxScroll = Math.max(0, docHeight - window.innerHeight);
        this.lastViewerScrollHeight = docHeight;
        const root = g?.isFavoritesActive ? g.profileResultsDiv : g?.resultsDiv;
        const { contentTop, contentBottom } = getVisibleContentBounds();

        let targetTop: number | null = null;
        let matchedAnchor = false;
        if (shouldSnapScrollToTop(scrollPostIndex, scrollRatio, scrollAnchorProgress, scrollAnchorMode)) {
            targetTop = 0;
            matchedAnchor = true;
        } else if (scrollRatio >= 0.99 && maxScroll > 0) {
            targetTop = maxScroll;
            matchedAnchor = true;
        } else if (
            alignMode === 'offset'
            && root
            && typeof scrollAnchorPostIndex === 'number'
            && scrollAnchorPostIndex >= 0
            && typeof scrollAnchorProgress === 'number'
            && Number.isFinite(scrollAnchorProgress)
        ) {
            const anchorCard = findCardByIndex(root, scrollAnchorPostIndex);
            if (anchorCard) {
                const rect = anchorCard.getBoundingClientRect();
                if (rect.width > 0 && rect.height > 0) {
                    const anchorParams = {
                        cardDocTop: window.scrollY + rect.top,
                        cardHeight: rect.height,
                        contentTop,
                        anchorProgress: scrollAnchorProgress,
                    };
                    targetTop = scrollAnchorMode === 'center'
                        ? computeCenterAnchorScrollTop({ ...anchorParams, viewportHeight: contentBottom })
                        : computeAnchorScrollTop(anchorParams);
                    matchedAnchor = true;
                }
            }
        }
        if (targetTop === null && root && scrollPostIndex >= 0) {
            const targetCard = findCardByIndex(root, scrollPostIndex);
            if (targetCard) {
                const rect = targetCard.getBoundingClientRect();
                if (rect.width > 0 && rect.height > 0) {
                    const cardDocTop = window.scrollY + rect.top;
                    if (alignMode === 'center') {
                        const anchorY = getAnchorViewportY(0.5, contentBottom, contentTop);
                        targetTop = Math.max(0, Math.round(cardDocTop + rect.height * 0.5 - anchorY));
                    } else if (typeof scrollOffsetRatio === 'number' && Number.isFinite(scrollOffsetRatio)) {
                        targetTop = Math.max(0, Math.round(cardDocTop - getAnchorViewportY(scrollOffsetRatio, contentBottom, contentTop)));
                    }
                    matchedAnchor = targetTop !== null;
                }
            }
        }
        this.viewerNeedsAnchorResync = Boolean(
            root
            && !matchedAnchor
            && ((typeof scrollAnchorPostIndex === 'number' && scrollAnchorPostIndex >= 0) || scrollPostIndex >= 0),
        );

        if (targetTop === null) {
            if (maxScroll <= 0) return;
            targetTop = Math.round(scrollRatio * maxScroll);
        }

        targetTop = Math.max(0, Math.min(maxScroll, targetTop));
        if (instant) {
            this.cancelViewerScroll();
            this.scrollViewerTo(targetTop);
            return;
        }
        this.animateViewerScroll(targetTop);
    }

    private animateViewerScroll(targetTop: number): void {
        const current = window.scrollY || 0;
        const viewportHeight = window.innerHeight || 1;
        if (Math.abs(targetTop - current) > viewportHeight * 3) {
            this.cancelViewerScroll();
            this.scrollViewerTo(targetTop);
            return;
        }
        this.viewerScrollTarget = targetTop;
        if (this.viewerScrollRaf !== null) return;
        this.viewerScrollLastTs = performance.now();
        const step = (timestamp: number) => {
            this.viewerScrollRaf = null;
            if (this.mode !== 'viewer' || this.viewerScrollTarget === null) return;
            const g = this.getGallery();
            if (!g || g.fullscreenContainer) {
                this.viewerScrollTarget = null;
                return;
            }
            const doc = document.documentElement;
            const maxScroll = Math.max(0, (doc.scrollHeight || document.body.scrollHeight || 0) - window.innerHeight);
            const target = Math.max(0, Math.min(maxScroll, this.viewerScrollTarget));
            const now = window.scrollY || 0;
            const elapsed = timestamp - this.viewerScrollLastTs;
            this.viewerScrollLastTs = timestamp;
            const next = smoothScrollToward(now, target, elapsed);
            if (Math.abs(target - next) < 0.5 || Math.round(next) === Math.round(now)) {
                this.viewerScrollTarget = null;
                this.scrollViewerTo(target);
                return;
            }
            this.scrollViewerTo(next);
            this.viewerScrollRaf = requestAnimationFrame(step);
        };
        this.viewerScrollRaf = requestAnimationFrame(step);
    }

    private cancelViewerScroll(): void {
        if (this.viewerScrollRaf !== null) {
            cancelAnimationFrame(this.viewerScrollRaf);
            this.viewerScrollRaf = null;
        }
        this.viewerScrollTarget = null;
    }

    private scrollViewerTo(top: number): void {
        this.isRemoteUpdate = true;
        try {
            window.scrollTo({ top, behavior: 'instant' });
        } finally {
            this.isRemoteUpdate = false;
        }
    }

    applyInspector(inspectorIndex: number | null): void {
        if (this.mode !== 'viewer') return;
        const g = this.getGallery();
        if (!g) return;
        if (inspectorIndex === null) {
            g._closeGridInspector?.(false);
            return;
        }
        if (g.fullscreenContainer) return;
        const card = g.resultsDiv?.querySelector<HTMLElement>(`[data-idx="${inspectorIndex}"]`) || null;
        if (card && typeof g.toggleExtraInfo === 'function') {
            if (g._inspectorActiveIndex !== inspectorIndex) {
                void g.toggleExtraInfo(inspectorIndex, card);
            }
        }
    }

    applyFullscreen(fullscreen: WatchFullscreenState, forceReattach = false): void {
        if (this.mode !== 'viewer') return;
        const g = this.getGallery();
        if (!g) return;

        if (!fullscreen.open) {
            this.viewerDetachedFullscreen = false;
            this.callbacks.onViewerFullscreenDetached?.(false);
            const fallbackExitIdx = Math.max(0, this.lastHostFsIndex);
            if (g.fullscreenContainer && this.viewerOpenedFullscreen) {
                this.isRemoteUpdate = true;
                try {
                    g.fullscreenViewer._exitFullscreen();
                } finally {
                    this.isRemoteUpdate = false;
                }
                this.viewerOpenedFullscreen = false;
            }
            this.lastHostFsIndex = -1;
            this.lastHostFsPostId = null;

            const ratio = typeof fullscreen.scrollRatio === 'number' ? fullscreen.scrollRatio : this.room.state.scrollRatio;
            const postIdx = typeof fullscreen.scrollPostIndex === 'number' && fullscreen.scrollPostIndex >= 0
                ? fullscreen.scrollPostIndex
                : (this.room.state.scrollPostIndex >= 0 ? this.room.state.scrollPostIndex : fallbackExitIdx);
            const offsetRatio = typeof fullscreen.scrollOffsetRatio === 'number' ? fullscreen.scrollOffsetRatio : undefined;
            const exitAnchorIdx = typeof fullscreen.scrollAnchorPostIndex === 'number' && fullscreen.scrollAnchorPostIndex >= 0
                ? fullscreen.scrollAnchorPostIndex
                : (typeof this.room.state.scrollAnchorPostIndex === 'number' && this.room.state.scrollAnchorPostIndex >= 0
                    ? this.room.state.scrollAnchorPostIndex
                    : undefined);
            const exitAnchorProgress = typeof fullscreen.scrollAnchorProgress === 'number'
                ? fullscreen.scrollAnchorProgress
                : this.room.state.scrollAnchorProgress;
            const exitAnchorMode = fullscreen.scrollAnchorMode || this.room.state.scrollAnchorMode;
            this.applyScroll(ratio, postIdx, offsetRatio, 'center', exitAnchorIdx, exitAnchorProgress, false, exitAnchorMode);
            requestAnimationFrame(() => {
                if (this.mode === 'viewer' && !this.room.state.fullscreen.open && !g.fullscreenContainer) {
                    const liveRatio = this.room.state.scrollRatio;
                    const liveIdx = this.room.state.scrollPostIndex >= 0 ? this.room.state.scrollPostIndex : postIdx;
                    const liveOffset = this.room.state.scrollOffsetRatio ?? offsetRatio;
                    this.applyScroll(liveRatio, liveIdx, liveOffset, 'offset', exitAnchorIdx, exitAnchorProgress, false, exitAnchorMode);
                }
            });
            if (this.postExitScrollTimer) clearTimeout(this.postExitScrollTimer);
            this.postExitScrollTimer = setTimeout(() => {
                this.postExitScrollTimer = null;
                if (this.mode === 'viewer' && !this.room.state.fullscreen.open && !g.fullscreenContainer) {
                    const settledRatio = this.room.state.scrollRatio;
                    const settledIdx = this.room.state.scrollPostIndex >= 0 ? this.room.state.scrollPostIndex : postIdx;
                    const settledOffset = this.room.state.scrollOffsetRatio;
                    const settledAnchorIdx = typeof this.room.state.scrollAnchorPostIndex === 'number' && this.room.state.scrollAnchorPostIndex >= 0
                        ? this.room.state.scrollAnchorPostIndex
                        : exitAnchorIdx;
                    const settledAnchorProgress = this.room.state.scrollAnchorProgress ?? exitAnchorProgress;
                    const settledAnchorMode = this.room.state.scrollAnchorMode || exitAnchorMode;
                    this.applyScroll(
                        settledRatio,
                        settledIdx,
                        settledOffset,
                        settledOffset !== undefined ? 'offset' : 'center',
                        settledAnchorIdx,
                        settledAnchorProgress,
                        false,
                        settledAnchorMode,
                    );
                }
            }, 80);
            return;
        }

        this.lastHostFsIndex = fullscreen.index;
        this.lastHostFsPostId = fullscreen.postId;

        if (forceReattach) {
            this.viewerDetachedFullscreen = false;
            this.callbacks.onViewerFullscreenDetached?.(false);
        } else if (this.viewerDetachedFullscreen) {
            return;
        }

        const posts = this.viewerPosts.length > 0 ? this.viewerPosts : this.room.viewerPosts;
        if (!posts || posts.length === 0) return;

        let targetIdx = fullscreen.index;
        if (fullscreen.postId !== null) {
            const byId = posts.findIndex((item) => String(item.id) === String(fullscreen.postId));
            if (byId >= 0) targetIdx = byId;
        }
        targetIdx = Math.max(0, Math.min(posts.length - 1, targetIdx));

        this.isRemoteUpdate = true;
        try {
            g._activeFullscreenPosts = posts;
            if (!g.fullscreenContainer) {
                g.fullscreenViewer.openFullscreen(targetIdx, posts, {
                    allowOverlayFallback: true,
                    onOverlayFallback: () => this.callbacks.onStatusChange?.(),
                });
                this.viewerOpenedFullscreen = true;
            } else if (g.fullscreenIdx !== targetIdx) {
                const dir = targetIdx < (g.fullscreenIdx ?? 0) ? 'up' : 'down';
                g._fullscreenTransitioning = false;
                g.fullscreenIdx = targetIdx;
                g.fullscreenViewer._renderFullscreenMedia?.(dir);
                g.fullscreenViewer._syncFullscreenNavState?.();
            }

            if (fullscreen.infoOpen) {
                g.fullscreenViewer._openFullscreenInfoDrawer();
            } else {
                g.fullscreenViewer._closeFullscreenInfoDrawer();
            }
            const photoViewer = (g as WatchGalleryBridge & { _photoViewer?: { pause?: () => void } })._photoViewer;
            photoViewer?.pause?.();
        } finally {
            this.isRemoteUpdate = false;
        }

        this.applyVideo({
            postId: fullscreen.postId,
            videoTime: fullscreen.videoTime,
            videoPaused: fullscreen.videoPaused,
            updatedAt: fullscreen.updatedAt,
        });
    }

    applyVideo(payload: { postId: string | number | null; videoTime: number; videoPaused: boolean; updatedAt: number }): void {
        if (this.mode !== 'viewer') return;
        const g = this.getGallery();
        const video = g?.fullscreenContainer?.querySelector<HTMLVideoElement>('video');
        if (!video) return;

        // Host timestamps come from another device clock, so never extrapolate with them.
        // Each host tick resends the current time; compare against it directly.
        const expectedTime = Number.isFinite(payload.videoTime) ? Math.max(0, payload.videoTime) : video.currentTime;

        (video as ManagedVideoBridge)._videoPlayerInstance?._setWatchHostState?.(
            payload.videoTime,
            !payload.videoPaused,
            () => { this.viewerSeekNeedsResync = true; },
        );
        const localPaused = video.dataset.manuallyPaused === 'true';
        if (
            Number.isFinite(expectedTime)
            && (this.viewerSeekNeedsResync || Math.abs(video.currentTime - expectedTime) > VIDEO_SEEK_THRESHOLD_SEC)
        ) {
            try {
                video.currentTime = expectedTime;
                this.viewerSeekNeedsResync = false;
            } catch {
                // ignore seek before metadata loaded
            }
        }

        if (payload.videoPaused) {
            if (localPaused) video.dataset.manuallyPaused = 'false';
            if (!video.paused) video.pause();
            this.setAutoplayBlocked(false);
        } else if (video.paused && !localPaused) {
            const playPromise = video.play();
            if (playPromise && typeof playPromise.catch === 'function') {
                playPromise
                    .then(() => this.setAutoplayBlocked(false))
                    .catch(() => this.setAutoplayBlocked(true));
            }
        }
    }

    applyMedia(payload: WatchMediaItemState): void {
        if (this.mode !== 'viewer') return;
        const key = String(payload.postId);
        this.viewerMediaReceivedAt.set(key, Date.now());
        if (!payload.isFullscreen) {
            this.viewerMediaStates.set(key, payload);
        }

        if (payload.isFullscreen) {
            this.applyVideo({
                postId: payload.postId,
                videoTime: payload.currentTime,
                videoPaused: !payload.playing,
                updatedAt: payload.updatedAt,
            });
            return;
        }

        this.applyGridMediaState(payload, true);
    }

    private lockUncontrolledViewerVideos(): void {
        if (this.mode !== 'viewer') return;
        const g = this.getGallery();
        const roots = [g?.resultsDiv, g?.profileResultsDiv];
        roots.forEach((root) => {
            root?.querySelectorAll<ManagedVideoBridge>('video').forEach((video) => {
                if (video.dataset.watchHostLocked === 'true') return;
                video.dataset.watchHostLocked = 'true';
                video._videoPlayerInstance?._setWatchControlLock?.(true);
            });
        });
    }

    private syncAllViewerGridMedia(): void {
        if (this.mode !== 'viewer' || this.isApplyingRemoteMedia) return;
        const stored = this.room.state.mediaStates;
        if (stored) {
            Object.values(stored).forEach((item) => {
                const key = String(item.postId);
                const existing = this.viewerMediaStates.get(key);
                if (!existing || item.updatedAt > existing.updatedAt) {
                    this.viewerMediaStates.set(key, item);
                }
            });
        }
        this.viewerMediaStates.forEach((item) => {
            if (!item.isFullscreen) {
                this.applyGridMediaState(item, false);
            }
        });
    }

    private applyGridMediaState(payload: WatchMediaItemState, fresh = false): void {
        const g = this.getGallery();
        if (!g?.resultsDiv) return;
        const posts = this.viewerPosts.length > 0 ? this.viewerPosts : this.room.viewerPosts;
        const idx = posts.findIndex((p) => String(p.id) === String(payload.postId));
        if (idx < 0) return;

        const card = g.resultsDiv.querySelector<HTMLElement>(`[data-idx="${idx}"]`);
        if (!card) return;

        this.isApplyingRemoteMedia = true;
        try {
            if (payload.mediaType === 'gif') {
                const gifImg = card.querySelector<GifImageBridge>('img[data-is-gif="true"]');
                if (!gifImg) return;
                gifImg.dataset.watchHostPlaying = payload.playing ? 'true' : 'false';
                const currentlyPlaying = gifImg.isGifPlaying ? gifImg.isGifPlaying() : gifImg.dataset.gifPlaying === 'true';
                const localPaused = gifImg.dataset.userPaused === 'true';
                if (payload.playing && !currentlyPlaying && !localPaused) {
                    gifImg.playGif?.();
                    gifImg.dataset.userPaused = 'false';
                } else if (!payload.playing) {
                    if (currentlyPlaying) gifImg.pauseGif?.();
                    gifImg.dataset.userPaused = 'false';
                }
                return;
            }

            const video = card.querySelector<ManagedVideoBridge>('video');
            if (!video) return;
            video.dataset.watchHostLocked = 'true';
            video._videoPlayerInstance?._setWatchHostState?.(
                payload.currentTime,
                payload.playing,
                () => { this.viewerSeekNeedsResync = true; },
            );
            const localPaused = video.dataset.manuallyPaused === 'true';

            const now = Date.now();
            const receivedAt = this.viewerMediaReceivedAt.get(String(payload.postId));
            const isRecent = fresh || (receivedAt !== undefined && now - receivedAt <= 5000);
            const expectedTime = computeHostPlaybackTime(
                payload.currentTime,
                payload.playing,
                receivedAt ?? now,
                now,
            );

            if (
                Number.isFinite(expectedTime)
                && (isRecent || !payload.playing)
                && Math.abs(video.currentTime - expectedTime) > VIDEO_SEEK_THRESHOLD_SEC
            ) {
                try {
                    video.currentTime = expectedTime;
                } catch {
                    // ignore seek before metadata loaded
                }
            }

            if (payload.playing) {
                if (!localPaused && isRecent && video.paused) {
                    const playPromise = video.play();
                    if (playPromise && typeof playPromise.catch === 'function') {
                        playPromise
                            .then(() => this.setAutoplayBlocked(false))
                            .catch(() => {
                                // Browser blocked unmuted grid autoplay: fall back cleanly to muted play
                                // and show the one-tap sound/play prompt in the HUD.
                                if (video._videoPlayerInstance?._setMuted) {
                                    video._videoPlayerInstance._setMuted(true);
                                } else {
                                    video.muted = true;
                                }
                                const mutedAttempt = video.play();
                                if (mutedAttempt && typeof mutedAttempt.catch === 'function') {
                                    mutedAttempt.catch(() => this.setAutoplayBlocked(true));
                                }
                                this.setAutoplayBlocked(true);
                            });
                    }
                }
            } else {
                if (localPaused) video.dataset.manuallyPaused = 'false';
                if (!video.paused) video.pause();
            }
        } finally {
            this.isApplyingRemoteMedia = false;
        }
    }

    reattachFullscreen(): void {
        const g = this.getGallery();
        if (g?.fullscreenContainer && this.viewerOpenedFullscreen) {
            g.fullscreenViewer.promoteOverlayToFullscreen?.();
            return;
        }
        this.viewerDetachedFullscreen = false;
        this.callbacks.onViewerFullscreenDetached?.(false);
        this.applyFullscreen(this.room.state.fullscreen, true);
    }

    resumeBlockedVideo(): void {
        const g = this.getGallery();
        const fsVideo = g?.fullscreenContainer?.querySelector<HTMLVideoElement>('video');
        let anyFailed = false;
        if (fsVideo) {
            fsVideo.play()
                .then(() => this.setAutoplayBlocked(false))
                .catch(() => this.setAutoplayBlocked(true));
            return;
        }

        const resultsDiv = g?.resultsDiv;
        const posts = this.viewerPosts.length > 0 ? this.viewerPosts : this.room.viewerPosts;
        this.viewerMediaStates.forEach((item) => {
            if (!item.playing || item.mediaType !== 'video' || !resultsDiv) return;
            const idx = posts.findIndex((p) => String(p.id) === String(item.postId));
            if (idx < 0) return;
            const vid = resultsDiv.querySelector<ManagedVideoBridge>(`[data-idx="${idx}"] video`);
            if (!vid) return;
            if (vid._videoPlayerInstance?._setMuted) {
                vid._videoPlayerInstance._setMuted(false);
            } else {
                vid.muted = false;
            }
            const res = vid.play();
            if (res && typeof res.catch === 'function') {
                res.catch(() => {
                    anyFailed = true;
                    this.setAutoplayBlocked(true);
                });
            }
        });
        if (!anyFailed) {
            this.setAutoplayBlocked(false);
        }
    }

    private setAutoplayBlocked(blocked: boolean): void {
        if (this.autoplayBlocked === blocked) return;
        this.autoplayBlocked = blocked;
        this.callbacks.onAutoplayBlocked?.(blocked);
    }
}
