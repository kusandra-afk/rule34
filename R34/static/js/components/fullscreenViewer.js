import { downloadMedia } from '../mediaDownload.js';
import { renderFullscreenMedia } from './fullscreen/fullscreenMedia.js';
import {
    updateFullscreenInfoDrawer,
    toggleFullscreenInfoDrawer,
    openFullscreenInfoDrawer,
    closeFullscreenInfoDrawer
} from './fullscreen/fullscreenInfoPanel.js';
import { bindFullscreenHandlers, createDragPreviewSlide } from './fullscreen/fullscreenGestures.js';
import {
    showFullscreenLoadingSlide,
    hideFullscreenLoadingSlide,
    showFullscreenEndSlide,
    hideFullscreenEndSlide,
    showFullscreenLoader,
    hideFullscreenLoader
} from './fullscreen/fullscreenSlides.js';

export class FullscreenViewer {
    constructor(gallery) {
        this.gallery = gallery;
    }

    openFullscreen(index, customPostsList) {
        const g = this.gallery;
        g._activeFullscreenPosts = customPostsList || (g.isFavoritesActive ? g.favoritesPosts : g.currentPosts);
        const post = g._activeFullscreenPosts ? g._activeFullscreenPosts[index] : null;
        if (!post) return;

        g._fullscreenTransitioning = false;
        g._autoSlidePausedByUser = false;
        g._fullscreenReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

        let fsContainer = document.createElement('div');
        fsContainer.className = 'media-fullscreen-container';
        fsContainer.setAttribute('role', 'dialog');
        fsContainer.setAttribute('aria-modal', 'true');
        fsContainer.setAttribute('aria-label', 'Полноэкранный просмотр медиа');
        fsContainer.style.opacity = '0';
        fsContainer.style.transition = 'opacity 0.2s ease';

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'fullscreen-close-btn';
        closeBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;
        closeBtn.title = 'Закрыть полноэкранный режим';
        closeBtn.setAttribute('aria-label', 'Закрыть полноэкранный режим');
        closeBtn.onclick = (e) => {
            e.stopPropagation();
            this._exitFullscreen();
        };
        fsContainer.appendChild(closeBtn);

        const infoBtn = document.createElement('button');
        infoBtn.type = 'button';
        infoBtn.className = 'fullscreen-info-toggle-btn';
        infoBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>`;
        infoBtn.title = 'Теги и источник (Свайп влево)';
        infoBtn.setAttribute('aria-label', 'Теги и источник');
        infoBtn.setAttribute('aria-expanded', 'false');
        infoBtn.onclick = (e) => {
            e.stopPropagation();
            this._toggleFullscreenInfoDrawer();
        };
        fsContainer.appendChild(infoBtn);

        const prevNavBtn = document.createElement('button');
        prevNavBtn.type = 'button';
        prevNavBtn.className = 'fullscreen-nav-btn fullscreen-nav-btn--prev';
        prevNavBtn.title = 'Предыдущий пост (← / ↑)';
        prevNavBtn.setAttribute('aria-label', 'Предыдущий пост');
        prevNavBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="15 18 9 12 15 6"></polyline></svg>`;
        prevNavBtn.onclick = (e) => {
            e.stopPropagation();
            g._autoSlidePausedByUser = false;
            this._fullscreenPrev('up');
        };
        fsContainer.appendChild(prevNavBtn);

        const nextNavBtn = document.createElement('button');
        nextNavBtn.type = 'button';
        nextNavBtn.className = 'fullscreen-nav-btn fullscreen-nav-btn--next';
        nextNavBtn.title = 'Следующий пост (→ / ↓)';
        nextNavBtn.setAttribute('aria-label', 'Следующий пост');
        nextNavBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>`;
        nextNavBtn.onclick = (e) => {
            e.stopPropagation();
            g._autoSlidePausedByUser = false;
            this._fullscreenNext('down');
        };
        fsContainer.appendChild(nextNavBtn);

        // Скачивание текущего медиа. Ссылка идёт через собственный /proxy:
        // файлы лежат на api-cdn.rule34.xxx, а браузер игнорирует атрибут
        // download для чужого origin — вместо сохранения открылась бы
        // вкладка с картинкой. Через прокси адрес свой, download работает,
        // и файл при этом не держится целиком в памяти (сервер стримит).
        const downloadBtn = document.createElement('button');
        downloadBtn.type = 'button';
        downloadBtn.className = 'fullscreen-download-btn';
        downloadBtn.title = 'Скачать';
        downloadBtn.setAttribute('aria-label', 'Скачать текущее медиа');
        downloadBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>`;
        downloadBtn.onclick = (e) => {
            e.stopPropagation();
            this._downloadCurrentMedia();
        };
        this.downloadButton = downloadBtn;
        fsContainer.appendChild(downloadBtn);

        const backdrop = document.createElement('div');
        backdrop.className = 'fullscreen-info-backdrop';
        backdrop.onclick = (e) => {
            e.stopPropagation();
            this._closeFullscreenInfoDrawer();
        };
        fsContainer.appendChild(backdrop);

        const drawer = document.createElement('div');
        drawer.className = 'fullscreen-info-drawer';
        drawer.setAttribute('role', 'region');
        drawer.setAttribute('aria-label', 'Информация о медиа');
        drawer.setAttribute('aria-hidden', 'true');
        drawer.innerHTML = `
            <div class="fullscreen-info-header">
                <div class="fullscreen-info-title">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
                    Информация о медиа
                </div>
                <button type="button" class="fullscreen-info-close" title="Закрыть панель" aria-label="Закрыть панель информации">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                </button>
            </div>
            <div class="fullscreen-info-body"></div>
        `;
        const drawerCloseBtn = drawer.querySelector('.fullscreen-info-close');
        if (drawerCloseBtn) {
            drawerCloseBtn.onclick = (e) => {
                e.stopPropagation();
                this._closeFullscreenInfoDrawer();
            };
        }
        fsContainer.appendChild(drawer);

        const mediaWrapper = document.createElement('div');
        mediaWrapper.className = 'fullscreen-media-wrapper';
        fsContainer.appendChild(mediaWrapper);

        document.body.appendChild(fsContainer);

        g._pauseAllGridVideos();

        g.fullscreenIdx = index;
        g.fullscreenContainer = fsContainer;

        // В APK оболочка сама скрывает системные полосы. WebView рисует
        // элемент настоящего полного экрана отдельным слоем, из-за этого
        // при открытии была видна вспышка и дрожание. Здесь достаточно
        // своего слоя поверх страницы.
        const nativeShell = window.R34AppShell;
        if (nativeShell && typeof nativeShell.enterFullscreen === 'function') {
            try {
                nativeShell.enterFullscreen();
                if (typeof nativeShell.keepAwake === 'function') nativeShell.keepAwake(true);
            } catch (e) {}
            // Фон под просмотром делаем чёрным: иначе сквозь него видна
            // галерея и полный экран выглядит как обычная модалка.
            document.documentElement.classList.add('r34-native-fullscreen');
            requestAnimationFrame(() => {
                fsContainer.style.opacity = '1';
                if (typeof closeBtn.focus === 'function') {
                    try { closeBtn.focus({ preventScroll: true }); } catch (err) {}
                }
            });
            this._renderFullscreenMedia();
            this._bindFullscreenHandlers();
            return;
        }

        const requestFs = fsContainer.requestFullscreen
            || fsContainer.webkitRequestFullscreen
            || fsContainer.msRequestFullscreen;
        if (!requestFs) {
            this._cleanupFullscreen();
            this._notifyFullscreenUnavailable();
            return;
        }
        try {
            const fsPromise = requestFs.call(fsContainer);
            if (fsPromise && typeof fsPromise.catch === 'function') {
                fsPromise.catch(() => {
                    this._cleanupFullscreen();
                    this._notifyFullscreenUnavailable();
                });
            }
            requestAnimationFrame(() => {
                fsContainer.style.opacity = '1';
                if (typeof closeBtn.focus === 'function') {
                    try { closeBtn.focus({ preventScroll: true }); } catch (err) {}
                }
            });
        } catch (e) {
            this._cleanupFullscreen();
            this._notifyFullscreenUnavailable();
            return;
        }

        this._renderFullscreenMedia();

        this._bindFullscreenHandlers();
    }

    _notifyFullscreenUnavailable() {
        const toast = document.createElement('div');
        toast.className = 'r34-toast r34-toast-danger';
        toast.innerHTML = '<span class="r34-toast-text"></span>';
        toast.querySelector('.r34-toast-text').textContent = window.R34AppShell
            ? 'Не удалось открыть полный экран. Попробуйте ещё раз.'
            : 'Браузер не разрешил полноэкранный режим. Разрешите его для этого сайта и попробуйте снова.';
        document.body.appendChild(toast);
        setTimeout(() => toast.classList.add('show'), 10);
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 300);
        }, 4000);
    }

    _downloadCurrentMedia() {
        const g = this.gallery;
        const posts = g._activeFullscreenPosts
            || (g.isFavoritesActive ? g.favoritesPosts : g.currentPosts);
        const post = posts ? posts[g.fullscreenIdx] : null;
        if (!post || !post.file_url) return;

        downloadMedia(post, this.downloadButton);
    }

    _renderFullscreenMedia(direction = 'down') {
        renderFullscreenMedia(this, direction);
    }

    _syncFullscreenNavState() {
        const g = this.gallery;
        if (!g.fullscreenContainer) return;
        const prevBtn = g.fullscreenContainer.querySelector('.fullscreen-nav-btn--prev');
        const nextBtn = g.fullscreenContainer.querySelector('.fullscreen-nav-btn--next');
        const postsList = g._activeFullscreenPosts || (g.isFavoritesActive ? g.favoritesPosts : g.currentPosts) || [];
        const isAtStart = g.fullscreenIdx == null || g.fullscreenIdx <= 0;
        const isFiniteList = !!g.isFavoritesActive;
        const reachedEnd = !!(g.galleryController && g.galleryController.reachedEnd);
        const isAtEnd = (reachedEnd || isFiniteList) && g.fullscreenIdx >= postsList.length - 1;
        if (prevBtn) prevBtn.disabled = isAtStart;
        if (nextBtn) nextBtn.disabled = Boolean(isAtEnd);
    }

    _updateFullscreenInfoDrawer(post) {
        updateFullscreenInfoDrawer(this.gallery, post);
    }

    _toggleFullscreenInfoDrawer() {
        toggleFullscreenInfoDrawer(this.gallery);
    }

    _openFullscreenInfoDrawer() {
        openFullscreenInfoDrawer(this.gallery);
    }

    _closeFullscreenInfoDrawer() {
        closeFullscreenInfoDrawer(this.gallery);
    }

    _stopPhotoTimer() {
        const g = this.gallery;
        if (g._photoViewer) g._photoViewer.stop();
        g._photoViewer = null;
    }

    _createDragPreviewSlide(post, position = 'next') {
        return createDragPreviewSlide(post, position);
    }

    _bindFullscreenHandlers() {
        bindFullscreenHandlers(this);
    }

    _exitFullscreen() {
        if (document.fullscreenElement) {
            document.exitFullscreen();
        }
        this._cleanupFullscreen();
    }

    _cleanupFullscreen() {
        const g = this.gallery;
        const nativeShell = window.R34AppShell;
        if (nativeShell && typeof nativeShell.exitFullscreen === 'function') {
            try {
                nativeShell.exitFullscreen();
                if (typeof nativeShell.keepAwake === 'function') nativeShell.keepAwake(false);
            } catch (e) {}
        }
        document.documentElement.classList.remove('r34-native-fullscreen');
        this._stopPhotoTimer();
        this._hideFullscreenLoadingSlide();
        this._hideFullscreenEndSlide();
        if (g.fullscreenContainer) {
            const videos = g.fullscreenContainer.querySelectorAll('video');
            videos.forEach(v => {
                try {
                    v.pause();
                    v.src = "";
                    v.load();
                } catch (e) {
                    console.log('Error cleaning up videos in fullscreen:', e);
                }
            });

            const videoElement = g.fullscreenContainer.querySelector('video');
            if (videoElement && typeof videoElement._videoPlayerInstance?._destroy === 'function') {
                videoElement._videoPlayerInstance._destroy();
            }

            const touchOpts = { passive: false };
            g.fullscreenContainer.removeEventListener('touchstart', g._fullscreenHandlers?.touchStart, touchOpts);
            g.fullscreenContainer.removeEventListener('touchmove', g._fullscreenHandlers?.touchMove, touchOpts);
            g.fullscreenContainer.removeEventListener('touchend', g._fullscreenHandlers?.touchEnd, touchOpts);
            g.fullscreenContainer.removeEventListener('touchcancel', g._fullscreenHandlers?.touchCancel, touchOpts);
            g.fullscreenContainer.removeEventListener('wheel', g._fullscreenHandlers?.wheel, { passive: false });
            g.fullscreenContainer.remove();
            g.fullscreenContainer = null;
            
            if (g.fullscreenIdx !== null) {
                const gridRoot = g.isFavoritesActive ? g.profileResultsDiv : g.resultsDiv;
                const el = gridRoot ? gridRoot.querySelector(`[data-idx="${g.fullscreenIdx}"]`) : null;
                if (el) {
                    el.scrollIntoView({ behavior: 'auto', block: 'center' });
                }
                const restoreTarget = (g._fullscreenReturnFocus && document.body.contains(g._fullscreenReturnFocus) && g._fullscreenReturnFocus !== document.body)
                    ? g._fullscreenReturnFocus
                    : el?.querySelector('.fullscreen-btn');
                if (restoreTarget && typeof restoreTarget.focus === 'function') {
                    requestAnimationFrame(() => {
                        try { restoreTarget.focus({ preventScroll: true }); } catch (err) {}
                    });
                }
            }
            g.fullscreenIdx = null;
            g._fullscreenReturnFocus = null;
        }
        if (g._fullscreenHandlers) {
            window.removeEventListener('keydown', g._fullscreenHandlers.keyHandler, true);
            document.removeEventListener('fullscreenchange', g._fullscreenHandlers.fsHandler);
        }
        g._photoViewer = null;
        g._fullscreenHandlers = null;
    }

    _showFullscreenLoadingSlide(direction = "down") {
        showFullscreenLoadingSlide(this.gallery, direction);
    }

    _hideFullscreenLoadingSlide() {
        hideFullscreenLoadingSlide(this.gallery);
    }

    _showFullscreenEndSlide(direction = "down") {
        showFullscreenEndSlide(this.gallery, direction);
    }

    _hideFullscreenEndSlide() {
        hideFullscreenEndSlide(this.gallery);
    }

    _showFullscreenLoader() {
        showFullscreenLoader(this.gallery);
    }

    _hideFullscreenLoader() {
        hideFullscreenLoader(this.gallery);
    }

    _fullscreenNext(direction = "down", force = false) {
        const g = this.gallery;
        if (force) {
            g._fullscreenTransitioning = false;
        }
        if (g._fullscreenTransitioning) return;
        const postsList = g._activeFullscreenPosts || (g.isFavoritesActive ? g.favoritesPosts : g.currentPosts);
        if (g.fullscreenIdx === null || !postsList) return;
        
        const isDurationEnabled = localStorage.getItem('r34_min_duration_enabled') === 'true';
        const minDuration = isDurationEnabled ? (parseInt(localStorage.getItem('r34_min_duration'), 10) || 30) : 0;
        let nextIdx = g.fullscreenIdx + 1;
        while (nextIdx < postsList.length) {
            const p = postsList[nextIdx];
            if (!g._isPostFiltered(p)) {
                if (minDuration > 0 && p.file_url) {
                    const isVideo = ['mp4', 'webm', 'mov'].includes((p.file_url.split('.').pop() || '').toLowerCase());
                    if (isVideo) {
                        const cachedD = parseFloat(localStorage.getItem(`r34_duration_${p.id}`));
                        if (!isNaN(cachedD) && cachedD > 0 && cachedD < minDuration) {
                            nextIdx++;
                            continue;
                        }
                    }
                }
                break;
            }
            nextIdx++;
        }

        // Избранное — конечный список: догружать там нечего, loadPosts всё
        // равно выходит сразу по isProfileMode(). Без этой проверки долистанное
        // до конца избранное показывало вечный слайд "Идёт загрузка постов...",
        // которая никогда не приходила, а page накручивался вхолостую.
        const isFiniteList = !!g.isFavoritesActive;
        const reachedEnd = !!(g.galleryController && g.galleryController.reachedEnd);

        if (g.onLoadMore && !isFiniteList && !reachedEnd && (postsList.length - nextIdx < 8)) {
            g.onLoadMore();
        }

        if (nextIdx >= postsList.length) {
            if (reachedEnd || isFiniteList) {
                this._showFullscreenEndSlide(direction);
            } else if (g.onLoadMore) {
                this._showFullscreenLoadingSlide(direction);
                g._pendingFullscreenNext = true;
                g.onLoadMore();
            } else {
                this._showFullscreenEndSlide(direction);
            }
            return;
        }
        
        const oldPost = postsList[g.fullscreenIdx];
        if (oldPost && ['mp4', 'webm', 'mov'].includes((oldPost.file_url?.split('.').pop() || '').toLowerCase())) {
            const video = g.fullscreenContainer.querySelector('video');
            if (video) {
                g._saveVideoPosition(oldPost.id, video.currentTime);
            }
            g._scheduleSavedVideoPositionExpiry(oldPost.id);
        }
        g._fullscreenTransitioning = true;
        if (g._photoViewer) {
            g._photoViewer.stop();
        }
        g.fullscreenIdx = nextIdx;
        this._renderFullscreenMedia(direction);
        this._showVideoControls();
    }

    _fullscreenPrev(direction = "up", force = false) {
        const g = this.gallery;
        if (force) {
            g._fullscreenTransitioning = false;
        }
        if (g._fullscreenTransitioning) return;
        if (g.fullscreenIdx === null) return;
        
        const postsList = g._activeFullscreenPosts || (g.isFavoritesActive ? g.favoritesPosts : g.currentPosts);
        
        const isDurationEnabled = localStorage.getItem('r34_min_duration_enabled') === 'true';
        const minDuration = isDurationEnabled ? (parseInt(localStorage.getItem('r34_min_duration'), 10) || 30) : 0;
        
        let prevIdx = g.fullscreenIdx;
        const isSpecialSlideActive = !!(g._fullscreenLoadingSlide || g._fullscreenEndSlide);
        if (isSpecialSlideActive) {
            g._pendingFullscreenNext = false;
        } else {
            prevIdx = g.fullscreenIdx - 1;
        }

        while (prevIdx >= 0) {
            const p = postsList[prevIdx];
            if (!g._isPostFiltered(p)) {
                if (minDuration > 0 && p.file_url) {
                    const isVideo = ['mp4', 'webm', 'mov'].includes((p.file_url.split('.').pop() || '').toLowerCase());
                    if (isVideo) {
                        const cachedD = parseFloat(localStorage.getItem(`r34_duration_${p.id}`));
                        if (!isNaN(cachedD) && cachedD > 0 && cachedD < minDuration) {
                            prevIdx--;
                            continue;
                        }
                    }
                }
                break;
            }
            prevIdx--;
        }
        if (prevIdx < 0) return;
        
        const oldPost = postsList[g.fullscreenIdx];
        if (oldPost && ['mp4', 'webm', 'mov'].includes((oldPost.file_url?.split('.').pop() || '').toLowerCase())) {
            const video = g.fullscreenContainer.querySelector('video');
            if (video) {
                g._saveVideoPosition(oldPost.id, video.currentTime);
            }
            g._scheduleSavedVideoPositionExpiry(oldPost.id);
        }
        g._fullscreenTransitioning = true;
        if (g._photoViewer) {
            g._photoViewer.stop();
        }
        g.fullscreenIdx = prevIdx;
        this._renderFullscreenMedia(direction);
        this._showVideoControls();
    }

    _getCurrentFullscreenSlide() {
        const g = this.gallery;
        if (!g.fullscreenContainer) return null;
        const mediaWrapper = g.fullscreenContainer.querySelector('.fullscreen-media-wrapper');
        if (!mediaWrapper) return null;
        const slides = mediaWrapper.querySelectorAll('.media-slide, .fullscreen-slide');
        return slides[slides.length - 1] || null;
    }

    _showVideoControls() {
        const currentSlide = this._getCurrentFullscreenSlide();
        const controlsWrapper = currentSlide?.querySelector('.gallery-video-controls-wrapper');
        if (controlsWrapper?.firstChild?._showControls) {
            controlsWrapper.firstChild._showControls();
        }
    }
}
