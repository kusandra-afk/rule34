/**
 * Gallery / Profile (Favorites) Mode Controller
 */

import { rememberScroll, restoreScroll } from '../scrollState.js?v=2.5.6';

export class ModeController {
    constructor(options = {}) {
        this.gallery = options.gallery;
        this.tagSearch = options.tagSearch;
        this.galleryController = options.galleryController || null;
        this.onModeChange = options.onModeChange || (() => {});
        this.loadGalleryPosts = options.loadGalleryPosts || (() => {});

        this.modeGalleryBtn = document.getElementById('modeGalleryBtn');
        this.modeProfileBtn = document.getElementById('modeProfileBtn');
        this.searchContainer = document.querySelector('.search-container');
        // Счётчик результатов вынесен из .search-container (он не должен
        // прилипать к верху вместе с панелью поиска), поэтому прятать его
        // в режиме «Избранное» нужно отдельно.
        this.resultsCountBar = document.querySelector('.r34-results-count-bar');
    }

    init() {
        if (!this.modeGalleryBtn || !this.modeProfileBtn) return;

        this.modeGalleryBtn.addEventListener('click', () => {
            this.setGalleryMode();
        });

        this.modeProfileBtn.addEventListener('click', () => {
            this.setProfileMode();
        });
    }

    setGalleryMode() {
        if (!this.modeGalleryBtn || !this.modeProfileBtn) return;

        // Возврат из «Избранного»: лента галереи все это время была скрыта,
        // и прокрутка обнулилась — ставим её обратно (см. scrollState.js).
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

    setProfileMode() {
        if (!this.modeGalleryBtn || !this.modeProfileBtn) return;

        // Лента галереи прячется целиком (display: none), документ становится
        // короче и браузер обрезает прокрутку — позицию снимаем заранее, до
        // переключения вида.
        const wasGalleryMode = !this.isProfileMode();
        if (wasGalleryMode) rememberScroll('gallery');

        this.modeProfileBtn.classList.add('active');
        this.modeGalleryBtn.classList.remove('active');

        if (this.searchContainer) this.searchContainer.style.display = 'none';
        if (this.resultsCountBar) this.resultsCountBar.style.display = 'none';

        // Баннер ошибки/rate-limit галереи (плавающий тост, не привязанный к
        // текущему экрану) относится только к загрузке страниц галереи —
        // "Избранное" грузится через свой отдельный /api/my-favorites и
        // никогда не вызывает rate-limit Rule34. Без явной очистки тост с
        // обратным отсчётом продолжал висеть поверх экрана "Избранное" до
        // истечения своего таймера, хотя к нему уже не имел отношения.
        if (this.galleryController && typeof this.galleryController._clearError === 'function') {
            this.galleryController._clearError();
        }

        if (this.gallery) {
            if (typeof this.gallery.showFavoritesView === 'function') {
                this.gallery.showFavoritesView(true);
            } else if (typeof this.gallery.renderProfileFavorites === 'function') {
                this.gallery.renderProfileFavorites(true);
            }
        }

        this.onModeChange('profile');

        // Первый заход в «Избранное» запомненной позиции не имеет — тогда
        // просто остаёмся там, куда встал браузер.
        restoreScroll('favorites');
    }

    isProfileMode() {
        return this.modeProfileBtn ? this.modeProfileBtn.classList.contains('active') : false;
    }
}
