import type { Post } from '../../../shared/types/index';
import type { ExtraInfoElement } from '../galleryTypes';
import type { PhotoViewer } from '../photoViewer';

export interface FullscreenHandlers {
    touchStart: (e: TouchEvent) => void;
    touchMove: (e: TouchEvent) => void;
    touchEnd: () => void;
    touchCancel: () => void;
    keyHandler: (e: KeyboardEvent) => void;
    fsHandler: () => void;
    wheel: (e: WheelEvent) => void;
}

export interface FullscreenGalleryHost {
    fullscreenContainer: HTMLDivElement | null;
    fullscreenIdx: number | null;
    _activeFullscreenPosts: Post[] | null;
    isFavoritesActive: boolean;
    favoritesPosts: Post[] | null;
    currentPosts: Post[];
    resultsDiv: HTMLElement | null;
    profileResultsDiv: HTMLElement | null;
    _fullscreenTransitioning: boolean;
    _autoSlidePausedByUser: boolean;
    _fullscreenReturnFocus: HTMLElement | null;
    _fullscreenLoadingSlide: HTMLDivElement | null;
    _fullscreenEndSlide: HTMLDivElement | null;
    _photoViewer: PhotoViewer | null;
    _fullscreenHandlers: FullscreenHandlers | null;
    _pendingFullscreenNext: boolean;
    galleryController?: { reachedEnd?: boolean } | null;
    safeScreen?: { isActive?: boolean } | null;
    onLoadMore?: (() => void) | null;
    createExtraInfo(post: Post, index: number): ExtraInfoElement;
    createSourceBlock(post: Post): HTMLElement;
    categorizeTagsForCard(infoEl: ExtraInfoElement, index: number): Promise<void>;
    _preloadAdjacent(index: number): void;
    _isPostFiltered(post: Post): boolean;
    _getSavedVideoPosition(post: Post): number;
    _saveVideoPosition(postId: string | number, currentTime: number): void;
    _scheduleSavedVideoPositionExpiry(postId: string | number): void;
    _pauseAllGridVideos(): void;
}

export interface FullscreenViewerLike {
    gallery: FullscreenGalleryHost;
    downloadButton: HTMLButtonElement | null;
    _stopPhotoTimer(): void;
    _showFullscreenLoader(): void;
    _hideFullscreenLoader(): void;
    _fullscreenNext(direction?: string, force?: boolean): void;
    _fullscreenPrev(direction?: string, force?: boolean): void;
    _updateFullscreenInfoDrawer(post: Post): void;
    _syncFullscreenNavState(): void;
    _openFullscreenInfoDrawer(): void;
    _closeFullscreenInfoDrawer(): void;
    _toggleFullscreenInfoDrawer(): void;
    _exitFullscreen(): void;
    _cleanupFullscreen(): void;
    _getCurrentFullscreenSlide(): HTMLElement | null;
}
