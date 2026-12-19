import { isPuzzleGameActive } from '../state/puzzleState.js';
import { formatCount } from '../utils.js';
import { localeTag } from '../i18n/i18n.js?v=1.0.10';
import { icon } from '../icons.js';
import { CardComponent } from './cardComponent.js?v=2.7.7';
import { FullscreenViewer } from './fullscreenViewer.js?v=2.10.1';
import { FavoritesManager } from './favoritesManager.js';
import { applyColumnsStyle, getDisplayedColumns, setColumns } from '../gallery/galleryLayout.js';
import { GalleryVideoState } from '../gallery/galleryVideoState.js';
import { hydrateAllPlaceholders, hydrateCard, unloadMedia, virtualizeCard } from '../gallery/galleryVirtualization.js';
import { dropPreloadCaches, isPostFiltered, loadMedia, preloadAdjacent, releasePreload, rememberPreload } from '../gallery/galleryMediaLoader.js';
import { closeDetailsDrawer, closeGridInspector, ensureDetailsDrawer, ensureGridInspector, getGridColumnCount, isMultiColumnGrid, openDetailsDrawer, openGridInspector, restoreInspectorBodyNodes, toggleExtraInfo } from '../gallery/galleryInspector.js';
import { destroyVideoPlayersIn, displayResults as renderDisplayResults, appendResults as renderAppendResults, renderGallery as renderGalleryImpl, handleReveal, scheduleRevealFinish, handleIntersection as renderHandleIntersection, handlePlaybackIntersection as renderHandlePlaybackIntersection, handleVirtualIntersection as renderHandleVirtualIntersection } from '../gallery/galleryRender.js';

export class Gallery {
    constructor({ resultsDiv, loader, r34ResultsCount, getCountExpanded, getDevPanel }) {
        this.resultsDiv = resultsDiv;
        this.getCountExpanded = typeof getCountExpanded === 'function' ? getCountExpanded : () => false;
        this.getDevPanel = typeof getDevPanel === 'function' ? getDevPanel : () => null;
        this.loader = loader;
        this.r34ResultsCount = r34ResultsCount;
        this.currentPosts = [];
        this.onMediaClick = null;
        this.onTagClick = null;
        this.tagSearch = null;
        this.addExcludedTag = null;
        this.galleryController = null;
        this.safeScreen = null;
        this.observer = null;
        this._virtualObserver = null;
        this.openedInfoIndex = null;

        this.fullscreenIdx = null;
        this.fullscreenContainer = null;
        this.fullscreenViewer = new FullscreenViewer(this);
        this._fullscreenHandlers = {};
        this._photoViewer = null;
        this._autoSlidePausedByUser = false;
        this.realCount = undefined;
        this._playingGridVideos = new Set();
        this._pendingDurationHides = [];
        this._durationHideFlushTimer = null;
        this._virtualTransitionAt = new Map();
        this._expandedLongPostIds = new Set();
        this._savedVideoPositions = {};
        this.videoState = new GalleryVideoState(this);
        this._playbackObserver = null;
        this.favoritesPosts = [];
        this.favoritesPage = 0;
        this.profileResultsDiv = document.getElementById('profile-results');
        this._lowPowerMode = this.isLowPowerMode();
        this.preloadMode = localStorage.getItem('r34_preload_mode') || 'near';

        // Columns state
        const savedCols = localStorage.getItem('r34_gallery_cols') || '1';
        const savedIsCustom = localStorage.getItem('r34_gallery_is_custom') === 'true';
        this.currentColumns = parseInt(savedCols, 10) || 1;
        this.isCustomColumns = savedIsCustom;

        // Resize listener: skip vertical-only mobile URL-bar resizes and debounce layout rehydration
        this._resizeTimer = null;
        this._lastResizeWidth = window.innerWidth;
        window.addEventListener('resize', () => {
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
        });

        if (this.resultsDiv) {
            this.resultsDiv.innerHTML = `
                <div class="gallery-welcome-message">
                    Нажмите на поиск ${icon('search', { size: 22, className: 'inline-icon' })} для загрузки медиа
                </div>
            `;
        }

        // Sync favorites from Rule34 on load
        this.syncFavorites();

        // Закрываем инспектор многоколончатого режима по Esc (если не открыто модальное окно или fullscreen)
        this._inspectorKeyHandler = (e) => {
            if (e.key !== 'Escape') return;
            if (!this._gridInspector || this._gridInspector.hidden || !this._gridInspector.classList.contains('is-open')) return;
            if (this.fullscreenContainer) return;
            if (document.querySelector('.settings-modal.active, .confirm-modal.active, .game-choice-modal.active, #tutorial-modal.active')) return;
            e.preventDefault();
            this._closeGridInspector();
        };
        document.addEventListener('keydown', this._inspectorKeyHandler);
    }

    isLowPowerMode() {
        // Источник истины — флаг в памяти: его ставит updateLowPowerMode()
        // ДО перерисовки. Раньше проверка шла только в localStorage, и если
        // переключатель менял флаг раньше записи в хранилище (или режим
        // включали из кода), свежий рендер строился по старому состоянию —
        // карточки оставались с маркером режима и без reveal-анимации.
        if (typeof this._lowPowerMode === 'boolean') return this._lowPowerMode;
        return localStorage.getItem('r34_low_power_mode') === 'true';
    }

    updateLowPowerMode(enabled) {
        this._lowPowerMode = enabled;
        // Класс ставим сразу — до перерисовки ленты: так тяжёлые эффекты
        // (blur, анимации) гаснут уже к первому кадру нового рендера,
        // а не после него.
        document.body.classList.toggle('r34-low-power-mode', !!enabled);
        // Заглушки старого режима не должны остаться с чужими зазорами.
        this._virtualTransitionAt.clear();
        this.refreshCurrentView();
    }

    _getSavedVideoPosition(post) {
        return this.videoState.getSavedPosition(post);
    }

    _saveVideoPosition(postId, currentTime) {
        this.videoState.savePosition(postId, currentTime);
    }

    _cleanupExpiredVideoPositions() {
        this.videoState.cleanupExpired();
    }

    _scheduleSavedVideoPositionExpiry(postId) {
        this.videoState.scheduleExpiry(postId);
    }

    _pauseAllGridVideos() {
        this.videoState.pauseAllGridVideos();
    }

    updateCountDisplay() {
        if (!this.r34ResultsCount) return;
        
        let countToDisplay;
        let suffix = '';
        if (this.isFavoritesActive) {
            countToDisplay = this.favoritesPosts ? this.favoritesPosts.length : 0;
            suffix = 'избранных';
        } else {
            countToDisplay = this.realCount || (this.currentPosts ? this.currentPosts.length : 0);
            suffix = 'результатов';
        }

        // Число и подпись — отдельные элементы: подпись переводится словарём
        // по тексту, а число форматируется под язык интерфейса.
        const value = this.getCountExpanded()
            ? countToDisplay.toLocaleString(localeTag())
            : formatCount(countToDisplay);
        // Фильтры GIF и длительности отсекают посты на клиенте, поэтому
        // общее число результатов Rule34 уже не совпадает с лентой.
        const approximate = !this.isFavoritesActive && this.hasClientSideFilter();
        const approxHtml = approximate
            ? ' <span class="r34-count-approx" title="Фильтр применяется на клиенте: часть постов скрыта, поэтому число может быть неточным.">неточно</span>'
            : '';
        this.r34ResultsCount.innerHTML = `<span class="r34-count-value">${value}</span> <span class="r34-count-suffix">${suffix}</span>${approxHtml}`;
    }

    hasClientSideFilter() {
        if (localStorage.getItem('r34_only_gifs') === 'true') return true;
        if (localStorage.getItem('r34_min_duration_enabled') !== 'true') return false;
        const minDuration = parseInt(localStorage.getItem('r34_min_duration'), 10) || 30;
        return minDuration > 0;
    }

    refreshCurrentView() {
        if (this.isFavoritesActive) {
            this.renderProfileFavorites();
        } else {
            this.renderGallery(false, 0);
        }
    }

    setPreloadMode(mode) {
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

    getObserverRootMargin() {
        const isMobile = window.innerWidth < 900 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
        // Режим слабых устройств: запас предзагрузки не масштабируется настройкой.
        // На «страницу» он тянет 1200px карточек вперёд — на слабом телефоне это
        // десятки декодированных картинок и видео в памяти одновременно. Тут
        // грузим только то, что вот-вот покажется.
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

    updateDeveloperPanel() {
        // Сама панель живёт в components/devPanel.js: у неё свой таймер, метрики
        // сети, журнал ошибок и самопроверка. Здесь только сигнал «лента
        // перерисовалась, обнови цифры» — метод оставлен, потому что его зовут
        // и рендер ленты, и настройки при переключении тумблера.
        const devPanel = this.getDevPanel();
        if (devPanel && typeof devPanel.refresh === 'function') {
            devPanel.refresh();
        }
    }

    async syncFavorites() {
        return FavoritesManager.syncFavorites(this);
    }

    getDisplayedColumns() {
        return getDisplayedColumns(this);
    }

    getDisplayedFavoritesColumns() {
        return FavoritesManager.getDisplayedFavoritesColumns(this);
    }

    updateAutoSlide() {
        const autoSlideEnabled = localStorage.getItem('r34_auto_slide') !== 'false';
        const autoSlideInterval = parseInt(localStorage.getItem('r34_auto_slide_interval'), 10) || 5;
        
        if (this._photoViewer) {
            if (autoSlideEnabled) {
                // If it was paused, and we just turned it on, we can resume.
                // Alternatively, just restart it with the new interval if interval changed.
                if (this._photoViewer.duration !== autoSlideInterval) {
                    this._photoViewer.start(autoSlideInterval, () => this._fullscreenNext("down"));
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
                const photoBar = this.fullscreenContainer.querySelector('.photo-controls-bar');
                if (photoBar) {
                    photoBar.style.display = '';
                    photoBar.classList.toggle('auto-slide-off', !autoSlideEnabled);
                }
                const photoPlayBtn = this.fullscreenContainer.querySelector('.photo-bottom-play-btn');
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

    applyColumnsStyle() {
        applyColumnsStyle(this);
    }

    setColumns(cols, isCustom = false) {
        setColumns(this, cols, isCustom);
    }

    applyDurationFilter() {
        const enabled = localStorage.getItem('r34_min_duration_enabled') === 'true';
        const minDuration = enabled ? (parseInt(localStorage.getItem('r34_min_duration'), 10) || 30) : 0;
        const containers = this.resultsDiv.querySelectorAll('.media-container');
        containers.forEach(container => {
            const idx = parseInt(container.dataset.idx, 10);
            const post = this.currentPosts[idx];
            if (!post) return;
            const isVideo = ['mp4', 'webm', 'mov'].includes((post.file_url?.split('.').pop() || '').toLowerCase());
            if (isVideo) {
                let duration = 0;
                const cachedDuration = parseFloat(localStorage.getItem(`r34_duration_${post.id}`));
                if (!isNaN(cachedDuration) && cachedDuration > 0) {
                    duration = cachedDuration;
                } else {
                    const video = container._videoEl;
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
                } else if (minDuration > 0) {
                    // Keep visible so it can load metadata and run standard loadedmetadata filtering
                    container.style.display = '';
                } else {
                    container.style.display = '';
                }
            }
        });
    }

    _destroyVideoPlayersIn(root) {
        destroyVideoPlayersIn(this, root);
    }

    displayResults(posts, realCount) {
        renderDisplayResults(this, posts, realCount);
    }

    showFavoritesView(resetPage = false) {
        return FavoritesManager.showFavoritesView(this, resetPage);
    }

    showGalleryView() {
        return FavoritesManager.showGalleryView(this);
    }

    async renderProfileFavorites(resetPage = false) {
        return FavoritesManager.renderProfileFavorites(this, resetPage);
    }

    appendResults(posts, realCount) {
        renderAppendResults(this, posts, realCount);
    }

    renderGallery(append = false, offset = 0) {
        renderGalleryImpl(this, append, offset);
    }

    _handleReveal(entries) {
        handleReveal(this, entries);
    }

    _scheduleRevealFinish(el) {
        scheduleRevealFinish(this, el);
    }

    handleIntersection(entries) {
        renderHandleIntersection(this, entries);
    }

    handlePlaybackIntersection(entries) {
        renderHandlePlaybackIntersection(this, entries);
    }

    handleVirtualIntersection(entries) {
        renderHandleVirtualIntersection(this, entries);
    }

    _virtualizeCard(container, precomputedHeight) {
        virtualizeCard(this, container, precomputedHeight);
    }

    _hydrateCard(placeholder) {
        hydrateCard(this, placeholder);
    }

    hydrateAllPlaceholders() {
        hydrateAllPlaceholders(this);
    }

    unloadMedia(container) {
        unloadMedia(this, container);
    }

    renderFavoritesPagination(totalCount, limit) {
        return FavoritesManager.renderFavoritesPagination(this, totalCount, limit);
    }

    createCard(post, index) {
        return CardComponent.createCard(post, index, this);
    }

    markLongPostExpanded(postId) {
        if (postId == null) return;
        this._expandedLongPostIds.add(String(postId));
    }

    isLongPostExpanded(postId) {
        if (postId == null) return false;
        return this._expandedLongPostIds.has(String(postId));
    }

    createSourceBlock(post) {
        return CardComponent.createSourceBlock(post);
    }

    parseRule34Date(raw) {
        return CardComponent.parseRule34Date(raw);
    }

    estimateDateFromId(id) {
        return CardComponent.estimateDateFromId(id);
    }

    createExtraInfo(post, index) {
        return CardComponent.createExtraInfo(post, index, this);
    }

    async categorizeTagsForCard(infoEl, index) {
        const postsList = this.isFavoritesActive ? this.favoritesPosts : this.currentPosts;
        const post = infoEl?._post || postsList?.[index] || this.currentPosts[index] || this.favoritesPosts?.[index];
        if (!post) return;
        
        infoEl.dataset.categorized = "1";
        
        const tagsListEl = infoEl.querySelector('.media-tags-list');
        if (!tagsListEl) return;
        
        const tagElements = Array.from(tagsListEl.querySelectorAll('.media-tag'));
        const tagNames = tagElements.map(el => el.dataset.tag).filter(Boolean);
        
        if (tagNames.length === 0) return;
        
        const typesMap = {};
        
        if (isPuzzleGameActive()) {
            this.recategorizeTags(infoEl, typesMap);
            return;
        }

        const tagEntries = Array.isArray(post.tagsWithTypes)
            ? post.tagsWithTypes
            : (Array.isArray(post.tags_with_types) ? post.tags_with_types : []);

        const tagInfoEntries = Array.isArray(post.tag_info) ? post.tag_info : [];
        const normalizedTagInfoEntries = tagInfoEntries.map((entry) => {
            if (typeof entry === 'string') {
                return { name: entry, type: '0' };
            }
            if (entry && typeof entry === 'object') {
                return {
                    name: entry.tag || entry.name || entry.value || '',
                    type: entry.type || entry.category || '0'
                };
            }
            return { name: '', type: '0' };
        }).filter(entry => entry.name);

        const allEntries = [...tagEntries, ...normalizedTagInfoEntries];
        if (allEntries.length > 0) {
            allEntries.forEach((entry) => {
                const name = typeof entry === 'string'
                    ? entry
                    : (entry?.name || entry?.value || '');
                const type = typeof entry === 'string'
                    ? '0'
                    : (entry?.type || entry?.category || '0');

                if (name) {
                    typesMap[name] = String(type);
                }
            });
        }
        
        this.recategorizeTags(infoEl, typesMap);
    }
    
    recategorizeTags(infoEl, typesMap) {
        CardComponent.recategorizeTags(infoEl, typesMap);
    }

    async toggleLike(postId, likeBtn) {
        const normalizedPostId = String(postId);
        const isLiked = localStorage.getItem(`liked_${normalizedPostId}`) === 'true';
        const newLikedState = !isLiked;

        try {
            localStorage.setItem(`liked_${normalizedPostId}`, newLikedState ? 'true' : 'false');
        } catch (e) {
            console.warn('Failed to update like state in localStorage:', e);
        }

        const post = (this.currentPosts && this.currentPosts.find(p => String(p.id) === normalizedPostId)) ||
                     (this.favoritesPosts && this.favoritesPosts.find(p => String(p.id) === normalizedPostId));

        document.querySelectorAll(`.like-btn[data-post-id="${normalizedPostId}"]`).forEach(btn => {
            const likeCountEl = btn.nextElementSibling;
            if (newLikedState) {
                btn.classList.add('liked');
                btn.title = 'Сохранено в избранное приложения (Кликните для отмены)';
                if (likeCountEl) {
                    const cur = parseInt(likeCountEl.textContent, 10) || 0;
                    likeCountEl.textContent = String(cur + 1);
                }
            } else {
                btn.classList.remove('liked');
                btn.title = 'Добавить в избранное приложения';
                if (likeCountEl) {
                    const cur = parseInt(likeCountEl.textContent, 10) || 0;
                    likeCountEl.textContent = String(Math.max(0, cur - 1));
                }
            }
        });

        try {
            await fetch('/api/my-favorites', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    postId: normalizedPostId,
                    action: newLikedState ? 'add' : 'delete',
                    postData: post || { id: normalizedPostId }
                })
            });
        } catch (e) {
            console.warn('Failed to sync local favorites to server:', e);
        }

        try {
            await fetch('/api/favorite', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ postId: normalizedPostId, action: newLikedState ? 'add' : 'delete' })
            });
        } catch (e) {
            console.warn('Failed to sync favorite state with Rule34:', e);
        }
    }

    getGridColumnCount(gridElement) {
        return getGridColumnCount(this, gridElement);
    }

    _ensureDetailsDrawer(container, targetSourceBlock, targetInfo, index) {
        return ensureDetailsDrawer(this, container, targetSourceBlock, targetInfo, index);
    }

    _closeDetailsDrawer(drawer) {
        closeDetailsDrawer(this, drawer);
    }

    _openDetailsDrawer(drawer) {
        openDetailsDrawer(this, drawer);
    }

    _isMultiColumnGrid(parentGrid) {
        return isMultiColumnGrid(this, parentGrid);
    }

    _ensureGridInspector() {
        return ensureGridInspector(this);
    }

    _restoreInspectorBodyNodes() {
        restoreInspectorBodyNodes(this);
    }

    _openGridInspector(options) {
        openGridInspector(this, options);
    }

    _closeGridInspector(immediate = false) {
        closeGridInspector(this, immediate);
    }

    async toggleExtraInfo(index, targetContainer) {
        return toggleExtraInfo(this, index, targetContainer);
    }

    _scheduleHideCard(container, extraInfo) {
        this._pendingDurationHides.push({ container, extraInfo });
        if (this._durationHideFlushTimer) return;
        this._durationHideFlushTimer = setTimeout(() => {
            const batch = this._pendingDurationHides;
            this._pendingDurationHides = [];
            this._durationHideFlushTimer = null;
            batch.forEach(({ container, extraInfo }) => {
                container.style.display = 'none';
                if (container._detailsDrawer) {
                    container._detailsDrawer.classList.remove('is-open', 'is-closing');
                    container._detailsDrawer.hidden = true;
                }
                if (extraInfo) {
                    extraInfo.style.display = 'none';
                    extraInfo.setAttribute('hidden', 'true');
                }
            });
        }, 250);
    }

    loadMedia(container, post, index) {
        loadMedia(this, container, post, index);
    }

    _isPostFiltered(post) {
        return isPostFiltered(this, post);
    }

    _rememberPreload(bucketName, key, element, limit) {
        rememberPreload(this, bucketName, key, element, limit);
    }

    _releasePreload(element) {
        releasePreload(this, element);
    }

    _dropPreloadCaches() {
        dropPreloadCaches(this);
    }

    _preloadAdjacent(index) {
        preloadAdjacent(this, index);
    }

    openFullscreen(index, customPostsList) {
        this._closeGridInspector(true);
        this.fullscreenViewer.openFullscreen(index, customPostsList);
    }

    _renderFullscreenMedia(direction = 'down') {
        this.fullscreenViewer._renderFullscreenMedia(direction);
    }

    _updateFullscreenInfoDrawer(post) {
        this.fullscreenViewer._updateFullscreenInfoDrawer(post);
    }

    _toggleFullscreenInfoDrawer() {
        this.fullscreenViewer._toggleFullscreenInfoDrawer();
    }

    _openFullscreenInfoDrawer() {
        this.fullscreenViewer._openFullscreenInfoDrawer();
    }

    _closeFullscreenInfoDrawer() {
        this.fullscreenViewer._closeFullscreenInfoDrawer();
    }

    _stopPhotoTimer() {
        this.fullscreenViewer._stopPhotoTimer();
    }

    _createDragPreviewSlide(post, position = 'next') {
        return this.fullscreenViewer._createDragPreviewSlide(post, position);
    }

    _bindFullscreenHandlers() {
        this.fullscreenViewer._bindFullscreenHandlers();
    }

    _exitFullscreen() {
        this.fullscreenViewer._exitFullscreen();
    }

    _cleanupFullscreen() {
        this.fullscreenViewer._cleanupFullscreen();
    }

    _showFullscreenLoadingSlide(direction = "down") {
        this.fullscreenViewer._showFullscreenLoadingSlide(direction);
    }

    _hideFullscreenLoadingSlide() {
        this.fullscreenViewer._hideFullscreenLoadingSlide();
    }

    _showFullscreenEndSlide(direction = "down") {
        this.fullscreenViewer._showFullscreenEndSlide(direction);
    }

    _hideFullscreenEndSlide() {
        this.fullscreenViewer._hideFullscreenEndSlide();
    }

    _showFullscreenLoader() {
        this.fullscreenViewer._showFullscreenLoader();
    }

    _hideFullscreenLoader() {
        this.fullscreenViewer._hideFullscreenLoader();
    }

    _fullscreenNext(direction = "down", force = false) {
        this.fullscreenViewer._fullscreenNext(direction, force);
    }

    _fullscreenPrev(direction = "up", force = false) {
        this.fullscreenViewer._fullscreenPrev(direction, force);
    }

    _showVideoControls() {
        this.fullscreenViewer._showVideoControls();
    }
}
