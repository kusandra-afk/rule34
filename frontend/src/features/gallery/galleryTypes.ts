import type { Post } from '../../shared/types/index';

export interface VideoPlayerInstanceRef {
  _destroy?: () => void;
  updatePlayPauseUI?: () => void;
}

export interface GalleryVideoElement extends HTMLVideoElement {
  _checkVideoDurationFn?: (() => void) | null;
  _throttledSavePositionFn?: (() => void) | null;
  _handlePauseFn?: (() => void) | null;
  _handlePlayFn?: (() => void) | null;
  _videoPlayerInstance?: VideoPlayerInstanceRef | null;
}

export interface GalleryGifImageElement extends HTMLImageElement {
  _hideTimeout?: ReturnType<typeof setTimeout> | null;
  playGif?: () => void;
  pauseGif?: () => void;
  isGifPlaying?: () => boolean;
}

export interface DetailsDrawerElement extends HTMLDivElement {
  _inner?: HTMLDivElement;
  _card?: HTMLDivElement;
  _openToken?: number;
  _openRaf?: number | null;
  _closeTimer?: ReturnType<typeof setTimeout> | null;
  _onCloseEnd?: ((e: TransitionEvent) => void) | null;
}

export interface ExtraInfoElement extends HTMLDivElement {
  _post?: Post;
}

export interface MediaCardElement extends HTMLDivElement {
  _post?: Post;
  _isFavoriteCard?: boolean;
  _detailsDrawer?: DetailsDrawerElement | null;
  _sourceBlock?: HTMLElement | null;
  extraInfo?: ExtraInfoElement | null;
  _videoEl?: GalleryVideoElement | null;
  _soundToggleBtn?: HTMLButtonElement | null;
  _soundVolumeSlider?: HTMLInputElement | null;
  _hideTimer?: ReturnType<typeof setTimeout> | null;
  _swipeHandler?: unknown;
}

export interface MediaPlaceholderElement extends HTMLDivElement {
  _hydrateTimer?: ReturnType<typeof setTimeout> | null;
}

export interface GridInspectorRefs {
  backdrop: HTMLDivElement;
  thumbImg: HTMLImageElement;
  thumbBadge: HTMLSpanElement;
  kicker: HTMLDivElement;
  submeta: HTMLDivElement;
  body: HTMLDivElement;
}

export interface GridInspectorPanelElement extends HTMLElement {
  _refs?: GridInspectorRefs;
  _token?: number;
  _openRaf?: number | null;
  _closeTimer?: ReturnType<typeof setTimeout> | null;
}

export interface GalleryPreloadBuckets {
  _preloadedImages: Record<string, HTMLImageElement>;
  _preloadedVideos: Record<string, HTMLVideoElement>;
}

export interface OpenGridInspectorOptions {
  index: number;
  post: Post;
  targetContainer: MediaCardElement | null;
  targetSourceBlock: HTMLElement | null;
  targetInfo: ExtraInfoElement | null;
  isFav: boolean;
}

export interface GalleryHost {
  resultsDiv: HTMLElement | null;
  profileResultsDiv: HTMLElement | null;
  currentPosts: Post[];
  favoritesPosts: Post[] | null;
  realCount: number;
  currentColumns: number;
  isCustomColumns: boolean;
  watchViewerColumnOverride?: number | null;
  isFavoritesActive: boolean;
  openedInfoIndex: number | null;

  observer: IntersectionObserver | null;
  _playbackObserver: IntersectionObserver | null;
  _virtualObserver: IntersectionObserver | null;
  _revealObserver: IntersectionObserver | null;

  _virtualTransitionAt: Map<string, number>;
  _renderGeneration: number;
  _chunkRenderRaf: number | null;

  _savedVideoPositions: Record<string, number>;
  _savedVideoPositionTimestamps?: Record<string, number>;
  _videoPositionCleanupTimer: ReturnType<typeof setTimeout> | null;
  _videoPositionExpiryTimers?: Record<string, ReturnType<typeof setTimeout>>;

  _preloadedImages: Record<string, HTMLImageElement>;
  _preloadedVideos: Record<string, HTMLVideoElement>;

  _activeFullscreenPosts: Post[] | null;
  _pendingFullscreenNext: boolean;
  _fullscreenLoadingSlide: HTMLElement | null;

  _gridInspector: GridInspectorPanelElement | null;
  _gridInspectorBackdrop: HTMLDivElement | null;
  _inspectorToken: number;
  _inspectedCardEl: MediaCardElement | null;
  _inspectorActiveIndex: number | null;
  _inspectorActivePosts: Post[] | null;

  // Methods invoked by gallery/* helpers
  isLowPowerMode(): boolean;
  getObserverRootMargin(): string;
  createCard(post: Post, index: number): MediaCardElement;
  createExtraInfo(post: Post, index: number): ExtraInfoElement;
  createSourceBlock(post: Post): HTMLElement;
  categorizeTagsForCard(infoEl: ExtraInfoElement, index: number): Promise<void> | void;
  updateCountDisplay(): void;
  updateDeveloperPanel(): void;
  applyColumnsStyle(): void;
  hydrateAllPlaceholders(): void;
  loadMedia(container: MediaCardElement, post: Post, index: number): void;
  unloadMedia(container: MediaCardElement): void;
  _virtualizeCard(container: MediaCardElement, precomputedHeight?: number): void;
  _hydrateCard(placeholder: MediaPlaceholderElement): void;
  _scheduleHideCard(container: MediaCardElement, extraInfo?: ExtraInfoElement | null): void;
  _getSavedVideoPosition(post: Post): number;
  _saveVideoPosition(postId: string | number, currentTime: number): void;
  _isPostFiltered(post: Post): boolean;
  _rememberPreload(
    bucketName: '_preloadedImages' | '_preloadedVideos',
    key: string,
    element: HTMLImageElement | HTMLVideoElement,
    limit: number
  ): void;
  _releasePreload(element: HTMLImageElement | HTMLVideoElement | null | undefined): void;
  _dropPreloadCaches(): void;
  getGridColumnCount(gridElement: HTMLElement | null): number;
  _isMultiColumnGrid(parentGrid: HTMLElement | null): boolean;
  _ensureDetailsDrawer(
    container: MediaCardElement | null,
    targetSourceBlock: HTMLElement | null,
    targetInfo: ExtraInfoElement | null,
    index: number
  ): DetailsDrawerElement;
  _openDetailsDrawer(drawer: DetailsDrawerElement | null): void;
  _closeDetailsDrawer(drawer: DetailsDrawerElement | null): void;
  _ensureGridInspector(): GridInspectorPanelElement;
  _restoreInspectorBodyNodes(): void;
  _openGridInspector(options: OpenGridInspectorOptions): void;
  _closeGridInspector(immediate?: boolean): void;
  toggleExtraInfo(index: number, targetContainer: MediaCardElement | null): Promise<void>;
  openFullscreen(index: number, postsList?: Post[] | null): void;
  _fullscreenNext?(): void;
  _showFullscreenEndSlide?(direction: 'up' | 'down'): void;
}
