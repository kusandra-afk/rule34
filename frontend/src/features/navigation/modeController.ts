/**
 * Gallery / Profile (Favorites) Mode Controller
 */

import { rememberScroll, restoreScroll } from '../../shared/utils/scrollState';
import type { AppMode, Post } from '../../shared/types/index';

export interface ModeControllerGalleryRef {
    currentPosts?: Post[];
    showGalleryView?(): void;
    showFavoritesView?(resetPage?: boolean): void;
    renderProfileFavorites?(resetPage?: boolean): void | Promise<void>;
}

export interface ModeControllerOptions {
    gallery?: ModeControllerGalleryRef | null;
    tagSearch?: unknown;
    galleryController?: { _clearError?(): void } | null;
    onModeChange?: (mode: AppMode) => void;
    loadGalleryPosts?: () => void;
}

export class ModeController {
    gallery: ModeControllerGalleryRef | null;
    tagSearch: unknown;
    galleryController: { _clearError?(): void } | null;
    onModeChange: (mode: AppMode) => void;
    loadGalleryPosts: () => void;

    modeGalleryBtn: HTMLElement | null;
    modeProfileBtn: HTMLElement | null;
    searchContainer: HTMLElement | null;
    resultsCountBar: HTMLElement | null;

    private _onGalleryClick: () => void;
    private _onProfileClick: () => void;

    constructor(options: ModeControllerOptions = {}) {
        this.gallery = options.gallery || null;
        this.tagSearch = options.tagSearch || null;
        this.galleryController = options.galleryController || null;
        this.onModeChange = options.onModeChange || (() => {});
        this.loadGalleryPosts = options.loadGalleryPosts || (() => {});

        this.modeGalleryBtn = document.getElementById('modeGalleryBtn');
        this.modeProfileBtn = document.getElementById('modeProfileBtn');
        this.searchContainer = document.querySelector<HTMLElement>('.search-container');
        this.resultsCountBar = document.querySelector<HTMLElement>('.r34-results-count-bar');

        this._onGalleryClick = () => this.setGalleryMode();
        this._onProfileClick = () => this.setProfileMode();
    }

    init(): void {
        if (!this.modeGalleryBtn || !this.modeProfileBtn) return;

        this.modeGalleryBtn.addEventListener('click', this._onGalleryClick);
        this.modeProfileBtn.addEventListener('click', this._onProfileClick);
    }

    destroy(): void {
        this.modeGalleryBtn?.removeEventListener('click', this._onGalleryClick);
        this.modeProfileBtn?.removeEventListener('click', this._onProfileClick);
    }

    setGalleryMode(): void {
        if (!this.modeGalleryBtn || !this.modeProfileBtn) return;

        const wasProfileMode = this.isProfileMode();
        if (wasProfileMode) rememberScroll('favorites');

        this.modeGalleryBtn.classList.add('active');
        this.modeProfileBtn.classList.remove('active');

        if (this.searchContainer) this.searchContainer.style.display = '';
        if (this.resultsCountBar) this.resultsCountBar.style.display = '';

        if (this.gallery) {
            if (typeof this.gallery.showGalleryView === 'function') {
                this.gallery.showGalleryView();
            }
            if (!this.gallery.currentPosts || this.gallery.currentPosts.length === 0) {
                this.loadGalleryPosts();
            }
        } else {
            this.loadGalleryPosts();
        }

        this.onModeChange('gallery');

        if (wasProfileMode) restoreScroll('gallery');
    }

    setProfileMode(): void {
        if (!this.modeGalleryBtn || !this.modeProfileBtn) return;

        const wasGalleryMode = !this.isProfileMode();
        if (wasGalleryMode) rememberScroll('gallery');

        this.modeProfileBtn.classList.add('active');
        this.modeGalleryBtn.classList.remove('active');

        if (this.searchContainer) this.searchContainer.style.display = 'none';
        if (this.resultsCountBar) this.resultsCountBar.style.display = 'none';

        if (this.galleryController && typeof this.galleryController._clearError === 'function') {
            this.galleryController._clearError();
        }

        if (this.gallery) {
            if (typeof this.gallery.showFavoritesView === 'function') {
                this.gallery.showFavoritesView(true);
            } else if (typeof this.gallery.renderProfileFavorites === 'function') {
                void this.gallery.renderProfileFavorites(true);
            }
        }

        this.onModeChange('profile');

        restoreScroll('favorites');
    }

    isProfileMode(): boolean {
        return this.modeProfileBtn ? this.modeProfileBtn.classList.contains('active') : false;
    }
}
