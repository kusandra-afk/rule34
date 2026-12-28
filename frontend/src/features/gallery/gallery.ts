import { isPuzzleGameActive } from '../../shared/state/puzzleState';
import { apiFetch } from '../../shared/services/backend';
import { formatCount } from '../../shared/utils/utils';
import { localeTag } from '../../shared/i18n/i18n';
import { icon } from '../../shared/utils/icons';
import { showToast } from '../../shared/utils/toast';
import { t } from '../../shared/i18n/i18n';
import { CardComponent, type CardGalleryHost } from './cardComponent';
import { FullscreenViewer } from './fullscreenViewer';
import type { FullscreenGalleryHost, FullscreenHandlers } from './fullscreen/fullscreenTypes';
import { FavoritesManager, type FavoritesGalleryHost } from './favoritesManager';
import { PhotoViewer } from './photoViewer';
import { getDefaultGalleryColumns } from '../../shared/config/galleryDefaults';
import { applyColumnsStyle, getDisplayedColumns, setColumns } from './galleryLayout';
import { GalleryVideoState } from './galleryVideoState';
import { hydrateAllPlaceholders, hydrateCard, unloadMedia, virtualizeCard } from './galleryVirtualization';
import { dropPreloadCaches, isPostFiltered, loadMedia, preloadAdjacent, releasePreload, rememberPreload } from './galleryMediaLoader';
import {
    closeDetailsDrawer,
    closeGridInspector,
    ensureDetailsDrawer,
    ensureGridInspector,
    getGridColumnCount,
    isMultiColumnGrid,
    openDetailsDrawer,
    openGridInspector,
    restoreInspectorBodyNodes,
    toggleExtraInfo,
} from './galleryInspector';
import {
    destroyVideoPlayersIn,
    displayResults as renderDisplayResults,
    appendResults as renderAppendResults,
    renderGallery as renderGalleryImpl,
    handleReveal,
    scheduleRevealFinish,
    handleIntersection as renderHandleIntersection,
    handlePlaybackIntersection as renderHandlePlaybackIntersection,
    handleVirtualIntersection as renderHandleVirtualIntersection,
} from './galleryRender';
import type { Post } from '../../shared/types/index';
import type {
    DetailsDrawerElement,
    ExtraInfoElement,
    GalleryHost,
    GalleryVideoElement,
    GridInspectorPanelElement,
    MediaCardElement,
    MediaPlaceholderElement,
    OpenGridInspectorOptions,
} from './galleryTypes';

export interface DevPanelHandle {
    refresh?(): void;
}

export interface GalleryOptions {
    resultsDiv: HTMLElement | null;
    loader: HTMLElement | null;
    r34ResultsCount: HTMLElement | null;
    getCountExpanded?: () => boolean;
    getDevPanel?: () => DevPanelHandle | null;
}

interface TagEntryLike {
    name?: string;
    tag?: string;
    value?: string;
    type?: string | number | null;
    category?: string | number | null;
}

interface GalleryPost extends Post {
    tagsWithTypes?: TagEntryLike[];
    tags_with_types?: TagEntryLike[];
    tag_info?: Array<string | TagEntryLike>;
}

interface TagSearchRef {
    activeTags: Array<{ value: string; active: boolean }>;
    updateActiveTagsDisplay(): void;
    getTagsQuery?(): string;
}

export class Gallery
    implements GalleryHost, FavoritesGalleryHost, CardGalleryHost, FullscreenGalleryHost
{
    resultsDiv: HTMLElement | null;
    profileResultsDiv: HTMLElement | null;
    loader: HTMLElement | null;
    r34ResultsCount: HTMLElement | null;
    getCountExpanded: () => boolean;
    getDevPanel: () => DevPanelHandle | null;

    currentPosts: Post[] = [];
    favoritesPosts: Post[] = [];
    favoritesPage = 0;
    isFavoritesActive = false;

    onMediaClick: ((index: number) => void) | null = null;
    onLoadMore: (() => void) | null = null;
    onTagClick: ((tag: string) => void) | null = null;
    tagSearch: TagSearchRef | null = null;
    addExcludedTag: ((tag: string) => void | Promise<void>) | null = null;
    galleryController: { reachedEnd?: boolean } | null = null;
    safeScreen: { isActive?: boolean } | null = null;

    observer: IntersectionObserver | null = null;
    _playbackObserver: IntersectionObserver | null = null;
    _virtualObserver: IntersectionObserver | null = null;
    _revealObserver: IntersectionObserver | null = null;
    _favColsResizeBound?: boolean;

    openedInfoIndex: number | null = null;

    fullscreenIdx: number | null = null;
    fullscreenContainer: HTMLDivElement | null = null;
    fullscreenViewer: FullscreenViewer;
    _fullscreenHandlers: FullscreenHandlers | null = null;
    _fullscreenTransitioning = false;
    _fullscreenReturnFocus: HTMLElement | null = null;
    _fullscreenLoadingSlide: HTMLDivElement | null = null;
    _fullscreenEndSlide: HTMLDivElement | null = null;
    _activeFullscreenPosts: Post[] | null = null;
    _pendingFullscreenNext = false;
    _photoViewer: PhotoViewer | null = null;
    _autoSlidePausedByUser = false;

    realCount = 0;
    _realCountSet = false;

    _playingGridVideos = new Set<HTMLVideoElement>();
    _pendingDurationHides: Array<{ container: MediaCardElement; extraInfo?: ExtraInfoElement | null }> = [];
    _durationHideFlushTimer: ReturnType<typeof setTimeout> | null = null;
    _virtualTransitionAt = new Map<string, number>();
    _expandedLongPostIds = new Set<string>();
    _renderGeneration = 0;
    _chunkRenderRaf: number | null = null;

    _savedVideoPositions: Record<string, number> = {};
    _savedVideoPositionTimestamps?: Record<string, number>;
    _videoPositionCleanupTimer: ReturnType<typeof setTimeout> | null = null;
    _videoPositionExpiryTimers?: Record<string, ReturnType<typeof setTimeout>>;
    videoState: GalleryVideoState;

    _preloadedImages: Record<string, HTMLImageElement> = {};
    _preloadedVideos: Record<string, HTMLVideoElement> = {};

    _gridInspector: GridInspectorPanelElement | null = null;
    _gridInspectorBackdrop: HTMLDivElement | null = null;
    _inspectorToken = 0;
    _inspectedCardEl: MediaCardElement | null = null;
    _inspectorActiveIndex: number | null = null;
    _inspectorActivePosts: Post[] | null = null;

    _lowPowerMode: boolean;
    preloadMode: string;
    currentColumns: number;
    isCustomColumns: boolean;
    watchViewerColumnOverride: number | null = null;

    _resizeTimer: ReturnType<typeof setTimeout> | null = null;
    _lastResizeWidth: number;
    private _onResize: () => void;
    private _inspectorKeyHandler: (e: KeyboardEvent) => void;

    constructor({ resultsDiv, loader, r34ResultsCount, getCountExpanded, getDevPanel }: GalleryOptions) {
        this.resultsDiv = resultsDiv;
        this.getCountExpanded = typeof getCountExpanded === 'function' ? getCountExpanded : () => false;
        this.getDevPanel = typeof getDevPanel === 'function' ? getDevPanel : () => null;
        this.loader = loader;
        this.r34ResultsCount = r34ResultsCount;
        this.fullscreenViewer = new FullscreenViewer(this);
        this.videoState = new GalleryVideoState(this);
        this.profileResultsDiv = document.getElementById('profile-results');
        this._lowPowerMode = this.isLowPowerMode();
        this.preloadMode = localStorage.getItem('r34_preload_mode') || 'near';

        const defaultCols = getDefaultGalleryColumns();
        const savedCols = localStorage.getItem('r34_gallery_cols');
        const savedIsCustom = localStorage.getItem('r34_gallery_is_custom') === 'true';
        this.currentColumns = savedCols ? (parseInt(savedCols, 10) || defaultCols) : defaultCols;
        this.isCustomColumns = savedIsCustom;

        this._lastResizeWidth = window.innerWidth;
        this._onResize = () => {
            const currentWidth = window.innerWidth;
            if (currentWidth === this._lastResizeWidth) return;
            this._lastResizeWidth = currentWidth;
            this.applyColumnsStyle();
            if (this._resizeTimer) clearTimeout(this._resizeTimer);
            this._resizeTimer = setTimeout(() => {
                this._resizeTimer = null;
                this.hydrateAllPlaceholders();
                this.applyColumnsStyle();
            }, 140);
        };
        window.addEventListener('resize', this._onResize);

        if (this.resultsDiv) {
            this.resultsDiv.innerHTML = `
                <div class="gallery-welcome-message">
                    Нажмите на поиск ${icon('search', { size: 22, className: 'inline-icon' })} для загрузки медиа
                </div>
            `;
        }

        void this.syncFavorites();

        this._inspectorKeyHandler = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            if (!this._gridInspector || this._gridInspector.hidden || !this._gridInspector.classList.contains('is-open')) {
                return;
            }
            if (this.fullscreenContainer) return;
            if (document.querySelector('.settings-modal.active, .confirm-modal.active, .game-choice-modal.active, #tutorial-modal.active')) {
                return;
            }
            e.preventDefault();
            this._closeGridInspector();
        };
        document.addEventListener('keydown', this._inspectorKeyHandler);
    }

    destroy(): void {
        window.removeEventListener('resize', this._onResize);
        document.removeEventListener('keydown', this._inspectorKeyHandler);
        if (this._resizeTimer) {
            clearTimeout(this._resizeTimer);
            this._resizeTimer = null;
        }
        if (this._durationHideFlushTimer) {
            clearTimeout(this._durationHideFlushTimer);
            this._durationHideFlushTimer = null;
        }
        if (this.observer) {
            this.observer.disconnect();
            this.observer = null;
        }
        if (this._playbackObserver) {
            this._playbackObserver.disconnect();
            this._playbackObserver = null;
        }
        if (this._virtualObserver) {
            this._virtualObserver.disconnect();
            this._virtualObserver = null;
        }
        if (this._revealObserver) {
            this._revealObserver.disconnect();
            this._revealObserver = null;
        }
        if (this._chunkRenderRaf !== null) {
            cancelAnimationFrame(this._chunkRenderRaf);
            this._chunkRenderRaf = null;
        }
        this._destroyVideoPlayersIn(this.resultsDiv);
        this._destroyVideoPlayersIn(this.profileResultsDiv);
        this._dropPreloadCaches();
        this._closeGridInspector(true);
        if (this.fullscreenContainer) {
            this._exitFullscreen();
        }
    }

    isLowPowerMode(): boolean {
        if (typeof this._lowPowerMode === 'boolean') return this._lowPowerMode;
        return localStorage.getItem('r34_low_power_mode') === 'true';
    }

    updateLowPowerMode(enabled: boolean): void {
        this._lowPowerMode = enabled;
        document.body.classList.toggle('r34-low-power-mode', Boolean(enabled));
        this._virtualTransitionAt.clear();
        this.refreshCurrentView();
    }

    _getSavedVideoPosition(post: Post): number {
        return this.videoState.getSavedPosition(post);
    }

    _saveVideoPosition(postId: string | number, currentTime: number): void {
        this.videoState.savePosition(postId, currentTime);
    }

    _cleanupExpiredVideoPositions(): void {
        this.videoState.cleanupExpired();
    }

    _scheduleSavedVideoPositionExpiry(postId: string | number): void {
        this.videoState.scheduleExpiry(postId);
    }

    _pauseAllGridVideos(): void {
        this.videoState.pauseAllGridVideos();
    }

    updateCountDisplay(): void {
        if (!this.r34ResultsCount) return;

        let countToDisplay: number;
        let suffix = '';
        if (this.isFavoritesActive) {
            countToDisplay = this.favoritesPosts ? this.favoritesPosts.length : 0;
            suffix = 'избранных';
        } else {
            countToDisplay = this.realCount || (this.currentPosts ? this.currentPosts.length : 0);
            suffix = 'результатов';
        }

        const value = this.getCountExpanded()
            ? countToDisplay.toLocaleString(localeTag())
            : formatCount(countToDisplay);
        const approximate = !this.isFavoritesActive && this.hasClientSideFilter();
        const approxHtml = approximate
            ? ' <span class="r34-count-approx" title="Фильтр применяется на клиенте: часть постов скрыта, поэтому число может быть неточным.">неточно</span>'
            : '';
        this.r34ResultsCount.innerHTML = `<span class="r34-count-value">${value}</span> <span class="r34-count-suffix">${suffix}</span>${approxHtml}`;
    }

    hasClientSideFilter(): boolean {
        if (localStorage.getItem('r34_only_gifs') === 'true') return true;
        if (localStorage.getItem('r34_min_duration_enabled') !== 'true') return false;
        const minDuration = parseInt(localStorage.getItem('r34_min_duration') || '', 10) || 30;
        return minDuration > 0;
    }

    refreshCurrentView(): void {
        if (this.isFavoritesActive) {
            void this.renderProfileFavorites();
        } else {
            this.renderGallery(false, 0);
        }
    }

    setPreloadMode(mode: string): void {
        this.preloadMode = mode || 'near';
        if (this.observer) {
            this.observer.disconnect();
            this.observer = null;
        }
        if (this._playbackObserver) {
            this._playbackObserver.disconnect();
            this._playbackObserver = null;
        }
        this.refreshCurrentView();
    }

    getObserverRootMargin(): string {
        const isMobile = window.innerWidth < 900 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
        if (this.isLowPowerMode()) {
            return isMobile ? '120px' : '220px';
        }
        if (this.preloadMode === 'page') {
            return isMobile ? '700px' : '1200px';
        }
        if (this.preloadMode === 'near') {
            return isMobile ? '260px' : '500px';
        }
        return isMobile ? '0px' : '0px';
    }

    updateDeveloperPanel(): void {
        const devPanel = this.getDevPanel();
        if (devPanel && typeof devPanel.refresh === 'function') {
            devPanel.refresh();
        }
    }

    preloadTagTypes?(posts: Post[]): void;

    async syncFavorites(): Promise<void> {
        return FavoritesManager.syncFavorites(this);
    }

    getDisplayedColumns(): number {
        return getDisplayedColumns(this);
    }

    getDisplayedFavoritesColumns(): number {
        return FavoritesManager.getDisplayedFavoritesColumns(this);
    }

    updateAutoSlide(): void {
        const autoSlideEnabled = localStorage.getItem('r34_auto_slide') !== 'false';
        const autoSlideInterval = parseInt(localStorage.getItem('r34_auto_slide_interval') || '', 10) || 5;

        if (this._photoViewer) {
            if (autoSlideEnabled) {
                if (this._photoViewer.duration !== autoSlideInterval) {
                    this._photoViewer.start(autoSlideInterval, () => this._fullscreenNext('down'));
                } else if (this._photoViewer.paused) {
                    this._photoViewer.resume();
                }
                this._autoSlidePausedByUser = false;
            } else {
                if (!this._photoViewer.paused) {
                    this._photoViewer.pause();
                }
            }
            if (this.fullscreenContainer) {
                const photoBar = this.fullscreenContainer.querySelector<HTMLElement>('.photo-controls-bar');
                if (photoBar) {
                    photoBar.style.display = '';
                    photoBar.classList.toggle('auto-slide-off', !autoSlideEnabled);
                }
                const photoPlayBtn = this.fullscreenContainer.querySelector<HTMLButtonElement>('.photo-bottom-play-btn');
                if (photoPlayBtn) {
                    if (this._photoViewer.paused) {
                        photoPlayBtn.setAttribute('aria-label', 'Продолжить слайдшоу');
                        photoPlayBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>`;
                    } else {
                        photoPlayBtn.setAttribute('aria-label', 'Пауза слайдшоу');
                        photoPlayBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" fill="currentColor"/></svg>`;
                    }
                }
            }
        }
    }

    applyColumnsStyle(): void {
        applyColumnsStyle(this);
    }

    setColumns(cols: number, isCustom = false): void {
        setColumns(this, cols, isCustom);
    }

    applyDurationFilter(): void {
        if (!this.resultsDiv) return;
        const enabled = localStorage.getItem('r34_min_duration_enabled') === 'true';
        const minDuration = enabled ? parseInt(localStorage.getItem('r34_min_duration') || '', 10) || 30 : 0;
        const containers = this.resultsDiv.querySelectorAll<MediaCardElement>('.media-container');
        containers.forEach((container) => {
            const idx = parseInt(container.dataset.idx || '', 10);
            const post = this.currentPosts[idx];
            if (!post) return;
            const isVideo = /\.(mp4|webm|mov)(?:[?#]|$)/i.test(post.file_url || '');
            if (isVideo) {
                let duration = 0;
                const cachedDuration = parseFloat(localStorage.getItem(`r34_duration_${post.id}`) || '');
                if (!isNaN(cachedDuration) && cachedDuration > 0) {
                    duration = cachedDuration;
                } else {
                    const video: GalleryVideoElement | null | undefined = container._videoEl;
                    if (video && !isNaN(video.duration) && video.duration > 0) {
                        duration = video.duration;
                    }
                }

                if (duration > 0) {
                    if (minDuration > 0 && duration < minDuration) {
                        container.style.display = 'none';
                        if (container._detailsDrawer) {
                            container._detailsDrawer.classList.remove('is-open', 'is-closing');
                            container._detailsDrawer.hidden = true;
                        }
                        if (container.extraInfo) {
                            container.extraInfo.style.display = 'none';
                            container.extraInfo.setAttribute('hidden', 'true');
                        }
                    } else {
                        container.style.display = '';
                        if (container._detailsDrawer) {
                            if (this.openedInfoIndex === idx) {
                                container._detailsDrawer.hidden = false;
                                container._detailsDrawer.classList.add('is-open');
                            } else {
                                container._detailsDrawer.classList.remove('is-open', 'is-closing');
                                container._detailsDrawer.hidden = true;
                            }
                        }
                        if (container.extraInfo) {
                            container.extraInfo.removeAttribute('hidden');
                            if (this.openedInfoIndex === idx) {
                                container.extraInfo.style.display = '';
                            } else {
                                container.extraInfo.style.display = 'none';
                                container.extraInfo.setAttribute('hidden', 'true');
                            }
                        }
                    }
                } else {
                    container.style.display = '';
                }
            }
        });
    }

    _destroyVideoPlayersIn(root: HTMLElement | null): void {
        destroyVideoPlayersIn(this, root);
    }

    displayResults(posts: Post[], realCount: number): void {
        renderDisplayResults(this, posts, realCount);
    }

    showFavoritesView(resetPage = false): void {
        FavoritesManager.showFavoritesView(this, resetPage);
    }

    showGalleryView(): void {
        FavoritesManager.showGalleryView(this);
    }

    async renderProfileFavorites(resetPage = false): Promise<void> {
        return FavoritesManager.renderProfileFavorites(this, resetPage);
    }

    appendResults(posts: Post[], realCount: number): void {
        renderAppendResults(this, posts, realCount);
    }

    renderGallery(append = false, offset = 0): void {
        renderGalleryImpl(this, append, offset);
    }

    _handleReveal(entries: IntersectionObserverEntry[]): void {
        handleReveal(this, entries);
    }

    _scheduleRevealFinish(el: HTMLElement): void {
        scheduleRevealFinish(this, el);
    }

    handleIntersection(entries: IntersectionObserverEntry[]): void {
        renderHandleIntersection(this, entries);
    }

    handlePlaybackIntersection(entries: IntersectionObserverEntry[]): void {
        renderHandlePlaybackIntersection(this, entries);
    }

    handleVirtualIntersection(entries: IntersectionObserverEntry[]): void {
        renderHandleVirtualIntersection(this, entries);
    }

    _virtualizeCard(container: MediaCardElement, precomputedHeight?: number): void {
        virtualizeCard(this, container, precomputedHeight);
    }

    _hydrateCard(placeholder: MediaPlaceholderElement): void {
        hydrateCard(this, placeholder);
    }

    hydrateAllPlaceholders(): void {
        hydrateAllPlaceholders(this);
    }

    unloadMedia(container: MediaCardElement): void {
        unloadMedia(this, container);
    }

    renderFavoritesPagination(totalCount: number, limit: number): void {
        FavoritesManager.renderFavoritesPagination(this, totalCount, limit);
    }

    createCard(post: Post, index: number): MediaCardElement {
        return CardComponent.createCard(post, index, this);
    }

    markLongPostExpanded(postId: string | number): void {
        if (postId == null) return;
        this._expandedLongPostIds.add(String(postId));
    }

    isLongPostExpanded(postId: string | number): boolean {
        if (postId == null) return false;
        return this._expandedLongPostIds.has(String(postId));
    }

    createSourceBlock(post: Post): HTMLElement {
        return CardComponent.createSourceBlock(post);
    }

    parseRule34Date(raw: unknown): Date | null {
        return CardComponent.parseRule34Date(raw);
    }

    estimateDateFromId(id: string | number): Date | null {
        return CardComponent.estimateDateFromId(id);
    }

    createExtraInfo(post: Post, index: number): ExtraInfoElement {
        return CardComponent.createExtraInfo(post, index, this);
    }

    async categorizeTagsForCard(infoEl: ExtraInfoElement, index: number): Promise<void> {
        const postsList = this.isFavoritesActive ? this.favoritesPosts : this.currentPosts;
        const post = (infoEl?._post || postsList?.[index] || this.currentPosts[index] || this.favoritesPosts?.[index]) as
            | GalleryPost
            | undefined;
        if (!post) return;

        infoEl.dataset.categorized = '1';

        const tagsListEl = infoEl.querySelector('.media-tags-list');
        if (!tagsListEl) return;

        const tagElements = Array.from(tagsListEl.querySelectorAll<HTMLElement>('.media-tag'));
        const tagNames = tagElements.map((el) => el.dataset.tag).filter((t): t is string => Boolean(t));

        if (tagNames.length === 0) return;

        const typesMap: Record<string, string> = {};

        if (isPuzzleGameActive()) {
            this.recategorizeTags(infoEl, typesMap);
            return;
        }

        const tagEntries: TagEntryLike[] = Array.isArray(post.tagsWithTypes)
            ? post.tagsWithTypes
            : Array.isArray(post.tags_with_types)
                ? post.tags_with_types
                : [];

        const tagInfoEntries = Array.isArray(post.tag_info) ? post.tag_info : [];
        const normalizedTagInfoEntries: Array<{ name: string; type: string }> = tagInfoEntries
            .map((entry) => {
                if (typeof entry === 'string') {
                    return { name: entry, type: '0' };
                }
                if (entry && typeof entry === 'object') {
                    return {
                        name: String(entry.tag || entry.name || entry.value || ''),
                        type: String(entry.type ?? entry.category ?? '0'),
                    };
                }
                return { name: '', type: '0' };
            })
            .filter((entry) => Boolean(entry.name));

        const allEntries: Array<string | TagEntryLike> = [...tagEntries, ...normalizedTagInfoEntries];
        if (allEntries.length > 0) {
            allEntries.forEach((entry) => {
                const name = typeof entry === 'string' ? entry : String(entry?.name || entry?.value || '');
                const type = typeof entry === 'string' ? '0' : String(entry?.type ?? entry?.category ?? '0');

                if (name) {
                    typesMap[name] = type;
                }
            });
        }

        this.recategorizeTags(infoEl, typesMap);
    }

    recategorizeTags(infoEl: ExtraInfoElement, typesMap: Record<string, string>): void {
        CardComponent.recategorizeTags(infoEl, typesMap);
    }

    async toggleLike(postId: string | number, _likeBtn?: HTMLButtonElement): Promise<void> {
        const normalizedPostId = String(postId);
        const isLiked = localStorage.getItem(`liked_${normalizedPostId}`) === 'true';
        const newLikedState = !isLiked;

        try {
            localStorage.setItem(`liked_${normalizedPostId}`, newLikedState ? 'true' : 'false');
        } catch (e) {
            console.warn('Failed to update like state in localStorage:', e);
        }

        const post =
            (this.currentPosts && this.currentPosts.find((p) => String(p.id) === normalizedPostId)) ||
            (this.favoritesPosts && this.favoritesPosts.find((p) => String(p.id) === normalizedPostId));

        document.querySelectorAll<HTMLButtonElement>(`.like-btn[data-post-id="${normalizedPostId}"]`).forEach((btn) => {
            const likeCountEl = btn.nextElementSibling;
            if (newLikedState) {
                btn.classList.add('liked');
                btn.title = 'Сохранено в избранное приложения (Кликните для отмены)';
                if (likeCountEl) {
                    const cur = parseInt(likeCountEl.textContent || '', 10) || 0;
                    likeCountEl.textContent = String(cur + 1);
                }
            } else {
                btn.classList.remove('liked');
                btn.title = 'Добавить в избранное приложения';
                if (likeCountEl) {
                    const cur = parseInt(likeCountEl.textContent || '', 10) || 0;
                    likeCountEl.textContent = String(Math.max(0, cur - 1));
                }
            }
        });

        try {
            await apiFetch('/api/my-favorites', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    postId: normalizedPostId,
                    action: newLikedState ? 'add' : 'delete',
                    postData: post || { id: normalizedPostId },
                }),
            });
        } catch (e) {
            console.warn('Failed to sync local favorites to server:', e);
        }

        try {
            await apiFetch('/api/favorite', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ postId: normalizedPostId, action: newLikedState ? 'add' : 'delete' }),
            });
        } catch (e) {
            console.warn('Failed to sync favorite state with Rule34:', e);
        }
    }

    getGridColumnCount(gridElement: HTMLElement | null): number {
        return getGridColumnCount(this, gridElement);
    }

    _ensureDetailsDrawer(
        container: MediaCardElement | null,
        targetSourceBlock: HTMLElement | null,
        targetInfo: ExtraInfoElement | null,
        index: number
    ): DetailsDrawerElement {
        return ensureDetailsDrawer(this, container, targetSourceBlock, targetInfo, index);
    }

    _closeDetailsDrawer(drawer: DetailsDrawerElement | null): void {
        closeDetailsDrawer(this, drawer);
    }

    _openDetailsDrawer(drawer: DetailsDrawerElement | null): void {
        openDetailsDrawer(this, drawer);
    }

    _isMultiColumnGrid(parentGrid: HTMLElement | null): boolean {
        return isMultiColumnGrid(this, parentGrid);
    }

    _ensureGridInspector(): GridInspectorPanelElement {
        return ensureGridInspector(this);
    }

    _restoreInspectorBodyNodes(): void {
        restoreInspectorBodyNodes(this);
    }

    _openGridInspector(options: OpenGridInspectorOptions): void {
        openGridInspector(this, options);
    }

    _closeGridInspector(immediate = false): void {
        closeGridInspector(this, immediate);
    }

    async toggleExtraInfo(index: number, targetContainer: MediaCardElement | null): Promise<void> {
        return toggleExtraInfo(this, index, targetContainer);
    }

    _scheduleHideCard(container: MediaCardElement, extraInfo?: ExtraInfoElement | null): void {
        this._pendingDurationHides.push({ container, extraInfo });
        if (this._durationHideFlushTimer) return;
        this._durationHideFlushTimer = setTimeout(() => {
            const batch = this._pendingDurationHides;
            this._pendingDurationHides = [];
            this._durationHideFlushTimer = null;
            batch.forEach(({ container: c, extraInfo: info }) => {
                c.style.display = 'none';
                if (c._detailsDrawer) {
                    c._detailsDrawer.classList.remove('is-open', 'is-closing');
                    c._detailsDrawer.hidden = true;
                }
                if (info) {
                    info.style.display = 'none';
                    info.setAttribute('hidden', 'true');
                }
            });
        }, 250);
    }

    loadMedia(container: MediaCardElement, post: Post, index: number): void {
        loadMedia(this, container, post, index);
    }

    _isPostFiltered(post: Post): boolean {
        return isPostFiltered(this, post);
    }

    _rememberPreload(
        bucketName: '_preloadedImages' | '_preloadedVideos',
        key: string,
        element: HTMLImageElement | HTMLVideoElement,
        limit: number
    ): void {
        rememberPreload(this, bucketName, key, element, limit);
    }

    _releasePreload(element: HTMLImageElement | HTMLVideoElement | null | undefined): void {
        releasePreload(this, element);
    }

    _dropPreloadCaches(): void {
        dropPreloadCaches(this);
    }

    _preloadAdjacent(index: number): void {
        preloadAdjacent(this, index);
    }

    openFullscreen(index: number, customPostsList?: Post[] | null): void {
        if (document.body.classList.contains('watch-viewer-active')) {
            showToast(t('Открывать посты на весь экран может только организатор'), 'info');
            return;
        }
        this._closeGridInspector(true);
        this.fullscreenViewer.openFullscreen(index, customPostsList);
    }

    _renderFullscreenMedia(direction = 'down'): void {
        this.fullscreenViewer._renderFullscreenMedia(direction);
    }

    _updateFullscreenInfoDrawer(post: Post): void {
        this.fullscreenViewer._updateFullscreenInfoDrawer(post);
    }

    _toggleFullscreenInfoDrawer(): void {
        this.fullscreenViewer._toggleFullscreenInfoDrawer();
    }

    _openFullscreenInfoDrawer(): void {
        this.fullscreenViewer._openFullscreenInfoDrawer();
    }

    _closeFullscreenInfoDrawer(): void {
        this.fullscreenViewer._closeFullscreenInfoDrawer();
    }

    _stopPhotoTimer(): void {
        this.fullscreenViewer._stopPhotoTimer();
    }

    _createDragPreviewSlide(post: Post, position: 'next' | 'prev' = 'next'): HTMLElement | null {
        return this.fullscreenViewer._createDragPreviewSlide(post, position);
    }

    _bindFullscreenHandlers(): void {
        this.fullscreenViewer._bindFullscreenHandlers();
    }

    _exitFullscreen(): void {
        this.fullscreenViewer._exitFullscreen();
    }

    _cleanupFullscreen(): void {
        this.fullscreenViewer._cleanupFullscreen();
    }

    _showFullscreenLoadingSlide(direction = 'down'): void {
        this.fullscreenViewer._showFullscreenLoadingSlide(direction);
    }

    _hideFullscreenLoadingSlide(): void {
        this.fullscreenViewer._hideFullscreenLoadingSlide();
    }

    _showFullscreenEndSlide(direction = 'down'): void {
        this.fullscreenViewer._showFullscreenEndSlide(direction);
    }

    _hideFullscreenEndSlide(): void {
        this.fullscreenViewer._hideFullscreenEndSlide();
    }

    _showFullscreenLoader(): void {
        this.fullscreenViewer._showFullscreenLoader();
    }

    _hideFullscreenLoader(): void {
        this.fullscreenViewer._hideFullscreenLoader();
    }

    _fullscreenNext(direction = 'down', force = false): void {
        this.fullscreenViewer._fullscreenNext(direction, force);
    }

    _fullscreenPrev(direction = 'up', force = false): void {
        this.fullscreenViewer._fullscreenPrev(direction, force);
    }

    _showVideoControls(): void {
        this.fullscreenViewer._showVideoControls();
    }
}
