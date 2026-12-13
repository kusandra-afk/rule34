import { formatCount, throttle } from '../utils.js';
import { localeTag } from '../i18n/i18n.js';
import { VideoPlayer } from './videoPlayer.js?v=2.6.38';
import { icon } from '../icons.js';
import { StorageManager } from '../storage.js';
import { CardComponent } from './cardComponent.js?v=2.6.36';
import { FullscreenViewer } from './fullscreenViewer.js?v=2.6.42';
import { FavoritesManager } from './favoritesManager.js';

export class Gallery {
    constructor({ resultsDiv, loader, r34ResultsCount }) {
        this.resultsDiv = resultsDiv;
        this.loader = loader;
        this.r34ResultsCount = r34ResultsCount;
        this.currentPosts = [];
        this.onMediaClick = null;
        this.onTagClick = null;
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
        this._savedVideoPositions = {};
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
        if (!post || !post.id) return 0;
        const postId = post.id;
        const storedTs = parseInt(localStorage.getItem(`r34_video_position_ts_${postId}`), 10);
        const now = Date.now();
        if (isNaN(storedTs) || now - storedTs > 10000) {
            localStorage.removeItem(`r34_video_position_${postId}`);
            localStorage.removeItem(`r34_video_position_ts_${postId}`);
            delete this._savedVideoPositions[postId];
            if (this._savedVideoPositionTimestamps) delete this._savedVideoPositionTimestamps[postId];
            return 0;
        }
        this._savedVideoPositionTimestamps = this._savedVideoPositionTimestamps || {};
        this._savedVideoPositionTimestamps[postId] = storedTs;
        if (typeof this._savedVideoPositions[postId] === 'number') {
            return this._savedVideoPositions[postId];
        }
        const stored = parseFloat(localStorage.getItem(`r34_video_position_${postId}`));
        if (!isNaN(stored) && stored > 0) {
            this._savedVideoPositions[postId] = stored;
            return stored;
        }
        return 0;
    }

    _saveVideoPosition(postId, currentTime) {
        if (!postId || isNaN(currentTime) || currentTime < 0) return;
        const timestamp = Date.now();
        this._savedVideoPositions[postId] = currentTime;
        this._savedVideoPositionTimestamps = this._savedVideoPositionTimestamps || {};
        this._savedVideoPositionTimestamps[postId] = timestamp;
        StorageManager.setItem(`r34_video_position_${postId}`, currentTime.toString());
        StorageManager.setItem(`r34_video_position_ts_${postId}`, timestamp.toString());
        if (!this._videoPositionCleanupTimer) {
            this._videoPositionCleanupTimer = setTimeout(() => this._cleanupExpiredVideoPositions(), 10000);
        }
    }

    _cleanupExpiredVideoPositions() {
        this._videoPositionCleanupTimer = null;
        const now = Date.now();
        this._savedVideoPositionTimestamps = this._savedVideoPositionTimestamps || {};
        Object.keys(this._savedVideoPositionTimestamps).forEach(postId => {
            const ts = this._savedVideoPositionTimestamps[postId];
            if (isNaN(ts) || now - ts > 10000) {
                delete this._savedVideoPositionTimestamps[postId];
                delete this._savedVideoPositions[postId];
                localStorage.removeItem(`r34_video_position_${postId}`);
                localStorage.removeItem(`r34_video_position_ts_${postId}`);
            }
        });

        const keysToDelete = [];
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (!key || !key.startsWith('r34_video_position_ts_')) continue;
            const postId = key.replace('r34_video_position_ts_', '');
            const ts = parseInt(localStorage.getItem(key), 10);
            if (isNaN(ts) || now - ts > 10000) {
                keysToDelete.push({ key, postId });
            }
        }
        keysToDelete.forEach(({ key, postId }) => {
            localStorage.removeItem(key);
            localStorage.removeItem(`r34_video_position_${postId}`);
            delete this._savedVideoPositions[postId];
            delete this._savedVideoPositionTimestamps[postId];
        });
    }

    _scheduleSavedVideoPositionExpiry(postId) {
        if (!postId) return;
        this._videoPositionExpiryTimers = this._videoPositionExpiryTimers || {};
        if (this._videoPositionExpiryTimers[postId]) {
            clearTimeout(this._videoPositionExpiryTimers[postId]);
        }
        this._videoPositionExpiryTimers[postId] = setTimeout(() => {
            delete this._videoPositionExpiryTimers[postId];
            localStorage.removeItem(`r34_video_position_${postId}`);
            localStorage.removeItem(`r34_video_position_ts_${postId}`);
            delete this._savedVideoPositions[postId];
            if (this._savedVideoPositionTimestamps) delete this._savedVideoPositionTimestamps[postId];
        }, 10000);
    }

    _pauseAllGridVideos() {
        if (!this.resultsDiv) return;
        const cardVideos = this.resultsDiv.querySelectorAll('video.media-content');
        cardVideos.forEach(video => {
            try {
                video.pause();
            } catch (e) {
                console.log('Error pausing grid video before fullscreen:', e);
            }
        });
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
        const value = window.isCountExpanded
            ? countToDisplay.toLocaleString(localeTag())
            : formatCount(countToDisplay);
        this.r34ResultsCount.innerHTML = `<span class="r34-count-value">${value}</span> <span class="r34-count-suffix">${suffix}</span>`;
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
        if (window.devPanel && typeof window.devPanel.refresh === 'function') {
            window.devPanel.refresh();
        }
    }

    async syncFavorites() {
        return FavoritesManager.syncFavorites(this);
    }

    getDisplayedColumns() {
        const width = window.innerWidth;
        // On mobile/tablets (< 600px), limit to 2 columns to prevent extreme lag and visual bugs
        if (width < 600) {
            return Math.min(this.currentColumns, 2);
        }
        // On medium screens (< 900px), limit to 3 columns to prevent lag
        if (width < 900) {
            return Math.min(this.currentColumns, 3);
        }
        return this.currentColumns;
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
        if (this.resultsDiv) {
            const cols = this.getDisplayedColumns();
            const currentCols = this.resultsDiv.style.getPropertyValue('--gallery-cols');
            if (currentCols !== `${cols}`) {
                this.resultsDiv.style.gridTemplateColumns = cols === 1 ? '1fr' : `repeat(${cols}, minmax(0, 1fr))`;
                this.resultsDiv.style.setProperty('--gallery-cols', `${cols}`);
                // Set attribute on body for CSS targeting
                document.body.setAttribute('data-gallery-cols', cols);
            }
            this.resultsDiv.classList.toggle('multi-cols-mode', cols >= 2);
            if (cols < 2 && !this.isFavoritesActive) {
                this._closeGridInspector(true);
            }
        }
    }

    setColumns(cols, isCustom = false) {
        this._closeGridInspector(true);
        this.currentColumns = cols;
        this.isCustomColumns = isCustom;
        StorageManager.setItem('r34_gallery_cols', cols);
        StorageManager.setItem('r34_gallery_is_custom', isCustom ? 'true' : 'false');

        // Заглушки посчитаны под старое число колонок — высота карточки при
        // смене раскладки может измениться, поэтому сначала разворачиваем
        // все заглушки обратно в настоящие карточки.
        this.hydrateAllPlaceholders();

        this.applyColumnsStyle();

        const cards = this.resultsDiv.querySelectorAll('.media-container');
        cards.forEach(card => {
            const idx = parseInt(card.dataset.idx, 10);
            const post = this.currentPosts[idx];
            if (!post) return;

            let aspectRatio = (post.width && post.height) ? (post.width / post.height) : (4 / 3);
            if (aspectRatio < 0.5) aspectRatio = 0.5;
            if (aspectRatio > 2.2) aspectRatio = 2.2;
            card.style.setProperty('--card-aspect', aspectRatio);
            if (isCustom || cols >= 2) {
                card.classList.add('custom-cols');
            } else {
                card.classList.remove('custom-cols');
            }
        });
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
        if (!root) return;
        const videos = root.querySelectorAll('video');
        videos.forEach(v => {
            if (v._videoPlayerInstance && typeof v._videoPlayerInstance._destroy === 'function') {
                try {
                    v._videoPlayerInstance._destroy();
                } catch (e) {
                    console.log('Error destroying VideoPlayer instance:', e);
                }
            }
            try {
                v.pause();
                v.removeAttribute('src');
                v.load();
            } catch (e) {
                // Ignore cleanup issues while swapping gallery content.
            }
        });
    }

    displayResults(posts, realCount) {
        this._closeGridInspector(true);
        this._destroyVideoPlayersIn(this.resultsDiv);
        this.currentPosts = Array.isArray(posts) ? posts : [];
        this.realCount = realCount || this.currentPosts.length;
        this.updateCountDisplay();
        this.resultsDiv.innerHTML = '';
        this.openedInfoIndex = null;
        this.renderGallery();
        this.updateDeveloperPanel();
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
        if (!Array.isArray(posts) || posts.length === 0) {
            if (this._pendingFullscreenNext) {
                this._pendingFullscreenNext = false;
                this._fullscreenLoadingSlide = null;
                this._showFullscreenEndSlide('down');
            }
            return;
        }
        const oldCurrentPosts = this.currentPosts;
        const oldLength = this.currentPosts.length;
        const uniqueNewPosts = posts.filter(p => p && !this.currentPosts.some(e => e.id === p.id));
        this.currentPosts = this.currentPosts.concat(uniqueNewPosts);
        if (this._activeFullscreenPosts === oldCurrentPosts) {
            this._activeFullscreenPosts = this.currentPosts;
        }
        this.realCount = realCount || this.currentPosts.length;
        this.updateCountDisplay();
        this.renderGallery(true, oldLength);

        if (this._pendingFullscreenNext) {
            this._pendingFullscreenNext = false;
            this._fullscreenLoadingSlide = null;
            this._fullscreenNext();
        }
    }

    renderGallery(append = false, offset = 0) {
        if (!append) {
            this._closeGridInspector(true);
            this._renderGeneration = (this._renderGeneration || 0) + 1;
            if (this._chunkRenderRaf) {
                cancelAnimationFrame(this._chunkRenderRaf);
                this._chunkRenderRaf = null;
            }
            this._destroyVideoPlayersIn(this.resultsDiv);
            this.resultsDiv.innerHTML = '';
            this._dropPreloadCaches();
            if (this.observer) this.observer.disconnect();
            this.observer = null;
            if (this._playbackObserver) this._playbackObserver.disconnect();
            this._playbackObserver = null;
            if (this._virtualObserver) this._virtualObserver.disconnect();
            this._virtualObserver = null;
            if (this._revealObserver) this._revealObserver.disconnect();
            this._revealObserver = null;
            this.applyColumnsStyle();
        }
        const renderGen = this._renderGeneration || 1;
        if (!this.observer) {
            this._revealObserver = new window.IntersectionObserver(this._handleReveal.bind(this), {
                root: null,
                rootMargin: '0px 0px -30px 0px',
                threshold: 0.12
            });

            this.observer = new window.IntersectionObserver(this.handleIntersection.bind(this), {
                root: null,
                rootMargin: this.getObserverRootMargin(),
                threshold: 0.01
            });

            this._playbackObserver = new window.IntersectionObserver(this.handlePlaybackIntersection.bind(this), {
                root: null,
                threshold: 0.7
            });

            this._virtualObserver = new window.IntersectionObserver(this.handleVirtualIntersection.bind(this), {
                root: null,
                rootMargin: this.isLowPowerMode() ? '1200px 0px 1200px 0px' : '2000px 0px 2000px 0px',
                threshold: 0
            });
        }

        const posts = this.currentPosts.slice(offset);
        const lowPowerMode = this.isLowPowerMode();
        const postsToRender = lowPowerMode && !append ? posts.slice(0, 24) : posts;

        const mountChunk = (chunk, startIdxOffset) => {
            if (!this.resultsDiv || renderGen !== (this._renderGeneration || 1)) return;
            const fragment = document.createDocumentFragment();
            const observeTargets = [];
            chunk.forEach((post, localIdx) => {
                const idx = startIdxOffset + localIdx;
                const index = offset + idx;
                const container = this.createCard(post, index);
                fragment.appendChild(container);
                const isAboveFoldInitial = !append && index < 4;
                if (this._revealObserver && !lowPowerMode && !isAboveFoldInitial) {
                    container.classList.add('card-reveal');
                }
                observeTargets.push(container);
            });
            this.resultsDiv.appendChild(fragment);
            observeTargets.forEach(container => {
                if (this.observer) this.observer.observe(container);
                if (this._playbackObserver) this._playbackObserver.observe(container);
                if (this._virtualObserver) this._virtualObserver.observe(container);
                if (this._revealObserver) this._revealObserver.observe(container);
            });
        };

        const FIRST_BATCH = 12;
        const CHUNK_SIZE = 16;

        if (postsToRender.length <= 16) {
            mountChunk(postsToRender, 0);
            this.updateDeveloperPanel();
            return;
        }

        mountChunk(postsToRender.slice(0, FIRST_BATCH), 0);
        this.updateDeveloperPanel();

        let cursor = FIRST_BATCH;
        const pump = () => {
            this._chunkRenderRaf = null;
            if (renderGen !== (this._renderGeneration || 1)) return;
            const nextChunk = postsToRender.slice(cursor, cursor + CHUNK_SIZE);
            if (nextChunk.length > 0) {
                mountChunk(nextChunk, cursor);
                cursor += nextChunk.length;
            }
            if (cursor < postsToRender.length) {
                this._chunkRenderRaf = requestAnimationFrame(pump);
            } else {
                this.updateDeveloperPanel();
            }
        };
        this._chunkRenderRaf = requestAnimationFrame(pump);
    }

    // Scroll-reveal: карточки, вошедшие во вьюпорт одним кадром, выезжают
    // каскадом (стаггер до 8 штук по 55мс). Одиночная карточка при долистывании
    // выезжает сразу (без задержки). Вызывается только при наличии наблюдателя.
    _handleReveal(entries) {
        if (!this._revealObserver) return;
        let i = 0;
        for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const el = entry.target;
            el.style.setProperty('--reveal-delay', (Math.min(i, 4) * 28) + 'ms');
            el.classList.add('card-revealed');
            this._scheduleRevealFinish(el);
            this._revealObserver.unobserve(el);
            i++;
        }
    }

    /* Снимает reveal-классы после того, как анимация появления отыграла. */
    _scheduleRevealFinish(el) {
        let done = false;
        let timer = null;
        const finish = () => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            el.removeEventListener('animationend', onEnd);
            el.classList.remove('card-revealed', 'card-reveal');
        };
        const onEnd = (e) => {
            if (e.target === el && e.animationName === 'cardReveal') finish();
        };
        el.addEventListener('animationend', onEnd);
        const delay = parseInt(el.style.getPropertyValue('--reveal-delay'), 10) || 0;
        timer = setTimeout(finish, delay + 380);
    }

    handleIntersection(entries) {
        for (const entry of entries) {
            const container = entry.target;
            const idx = parseInt(container.dataset.idx, 10);
            const post = container._post || (this.isFavoritesActive ? (this.favoritesPosts && this.favoritesPosts[idx]) : this.currentPosts[idx]);
            if (!post) continue;
            if (entry.isIntersecting) {
                if (container.dataset.loaded !== "1") {
                    this.loadMedia(container, post, idx);
                    container.dataset.loaded = "1";
                }
            } else {
                if (container.dataset.loaded === "1") {
                    this.unloadMedia(container);
                    container.dataset.loaded = "0";
                }
            }
        }
    }

    handlePlaybackIntersection(entries) {
        for (const entry of entries) {
            const container = entry.target;
            const isVisible = entry.intersectionRatio >= 0.7;
            
            // Handle video - only pause when not visible, don't auto-play
            if (container._videoEl) {
                const video = container._videoEl;
                if (!isVisible && !video.paused) {
                    try {
                        video.dataset.autoPaused = 'true';
                        video.pause();
                    } catch (e) {
                        console.log('Error pausing video:', e);
                    }
                }
            }
            
            // Handle GIF - only pause when not visible, don't auto-play
            const gifImg = container.querySelector('img[data-is-gif="true"]');
            if (gifImg && gifImg.playGif && gifImg.pauseGif) {
                if (!isVisible) {
                    try {
                        gifImg.pauseGif();
                    } catch (e) {
                        console.log('Error pausing GIF:', e);
                    }
                }
            }
        }
    }

    // ============================================================
    // ВИРТУАЛИЗАЦИЯ КАРТОЧЕК (только основная галерея, бесконечная прокрутка)
    // ------------------------------------------------------------
    // this.observer уже выгружает МЕДИА внутри карточки, когда она уходит
    // за экран (см. unloadMedia) — сама карточка (пустая рамка) остаётся
    // в DOM навсегда. За долгую сессию бесконечной прокрутки таких пустых
    // рамок накапливаются тысячи, и они всё равно стоят браузеру пересчёта
    // раскладки при каждом действии.
    //
    // Здесь тот же приём доводится до конца: когда карточка уезжает ЕЩЁ
    // дальше (this._virtualObserver, отступ куда больше, чем у this.observer),
    // она целиком заменяется на лёгкую заглушку — пустой div БЕЗ рамки, тени,
    // блюра и т.д., но с точно такой же высотой, какая была у карточки перед
    // подменой. Высота страницы не меняется ни на пиксель, поэтому скролл
    // не прыгает. Когда пользователь долистывает обратно, заглушка на лету
    // превращается обратно в настоящую карточку через тот же createCard,
    // которым карточки создаются при обычной загрузке.
    // ============================================================
    handleVirtualIntersection(entries) {
        // При быстрой прокрутке браузер может отдать сразу пачку карточек за
        // один вызов. Если для каждой чередовать "прочитать высоту" и "поменять
        // DOM" по очереди, браузер будет между ними заново пересчитывать всю
        // раскладку страницы (layout thrashing) — на пачке из десятка карточек
        // это уже заметная просадка. Поэтому сначала читаем ВСЕ высоты (пока
        // DOM ещё не тронут), и только потом одним проходом вносим изменения.
        const toVirtualize = [];
        const toHydrate = [];
        for (const entry of entries) {
            const el = entry.target;
            if (entry.isIntersecting) {
                if (el.classList.contains('media-placeholder-slot')) {
                    toHydrate.push(el);
                }
            } else if (el.classList.contains('media-container')) {
                toVirtualize.push(el);
            }
        }

        const measured = toVirtualize
            .filter(container => parseInt(container.dataset.idx, 10) !== this.openedInfoIndex)
            .map(container => ({ container, height: container.getBoundingClientRect().height }));

        measured.forEach(({ container, height }) => this._virtualizeCard(container, height));
        toHydrate.forEach(placeholder => this._hydrateCard(placeholder));
    }

    _virtualizeCard(container, precomputedHeight) {
        const idx = parseInt(container.dataset.idx, 10);
        // Не трогаем карточку, у которой сейчас открыта панель тегов/источника —
        // это единственная карточка, чьи соседние блоки реально на виду.
        if (idx === this.openedInfoIndex) return;

        const isFav = Boolean(container._isFavoriteCard || container.dataset.fav === '1');
        const transitionKey = `${isFav ? 'fav' : 'gal'}:${idx}`;

        // Гистерезис против дребезга: подмена карточка<->заглушка чуть меняет
        // итоговую высоту — не даём одной карточке переключаться чаще раза в 400мс.
        const nowTs = performance.now();
        const lastTs = this._virtualTransitionAt.get(transitionKey) || 0;
        if (nowTs - lastTs < 400) return;
        this._virtualTransitionAt.set(transitionKey, nowTs);

        const height = precomputedHeight != null ? precomputedHeight : container.getBoundingClientRect().height;

        if (container.dataset.loaded === '1') {
            this.unloadMedia(container);
        }
        if (this.observer) this.observer.unobserve(container);
        if (this._playbackObserver) this._playbackObserver.unobserve(container);
        if (this._virtualObserver) this._virtualObserver.unobserve(container);

        // Скрытые source/info-блоки карточки не занимают места в раскладке
        // (media-source-block и media-extra-info по умолчанию hidden) — их
        // можно просто выбросить, toggleExtraInfo пересоздаст их по клику.
        if (container._detailsDrawer) container._detailsDrawer.remove();
        if (container._sourceBlock) container._sourceBlock.remove();
        if (container.extraInfo) container.extraInfo.remove();

        const placeholder = document.createElement('div');
        placeholder.className = 'media-placeholder-slot';
        placeholder.dataset.idx = String(idx);
        if (isFav) placeholder.dataset.fav = '1';
        if (container.classList.contains('custom-cols')) placeholder.classList.add('custom-cols');
        placeholder.style.height = height + 'px';

        container.replaceWith(placeholder);
        if (this._virtualObserver) this._virtualObserver.observe(placeholder);
    }

    _hydrateCard(placeholder) {
        if (!placeholder.isConnected) return;
        if (placeholder._hydrateTimer) {
            clearTimeout(placeholder._hydrateTimer);
            placeholder._hydrateTimer = null;
        }
        const idx = parseInt(placeholder.dataset.idx, 10);
        const isFav = placeholder.dataset.fav === '1';
        const transitionKey = `${isFav ? 'fav' : 'gal'}:${idx}`;

        // Тот же гистерезис, что и в _virtualizeCard.
        const nowTs = performance.now();
        const lastTs = this._virtualTransitionAt.get(transitionKey) || 0;
        const elapsed = nowTs - lastTs;
        if (elapsed < 400) {
            const rect = placeholder.getBoundingClientRect();
            const onScreen = rect.bottom > 0 && rect.top < window.innerHeight;
            if (!onScreen) {
                placeholder._hydrateTimer = setTimeout(
                    () => this._hydrateCard(placeholder),
                    420 - elapsed
                );
                return;
            }
        }
        this._virtualTransitionAt.set(transitionKey, nowTs);

        const post = isFav ? this.favoritesPosts?.[idx] : this.currentPosts[idx];
        if (!post) return;

        const container = this.createCard(post, idx);
        if (isFav) {
            container._post = post;
            container._isFavoriteCard = true;
            container.dataset.fav = '1';
            const favCols = FavoritesManager.getDisplayedFavoritesColumns(this);
            if (favCols >= 2) container.classList.add('custom-cols');
            else container.classList.remove('custom-cols');
        }
        const lowPowerMode = this.isLowPowerMode();
        if (this._revealObserver && !lowPowerMode) container.classList.add('card-reveal');
        placeholder.replaceWith(container);

        if (this._virtualObserver) {
            this._virtualObserver.unobserve(placeholder);
            this._virtualObserver.observe(container);
        }
        if (this.observer) this.observer.observe(container);
        if (this._playbackObserver) this._playbackObserver.observe(container);
        if (this._revealObserver) this._revealObserver.observe(container);
    }

    // Высота заглушек считалась при текущей раскладке (ширине окна,
    // количестве колонок). При ресайзе возвращаем заглушки в карточки.
    hydrateAllPlaceholders() {
        [this.resultsDiv, this.profileResultsDiv].forEach(root => {
            if (!root) return;
            const placeholders = root.querySelectorAll('.media-placeholder-slot');
            placeholders.forEach(el => this._hydrateCard(el));
        });
    }

    unloadMedia(container) {
        // Unobserve from playback observer
        if (this._playbackObserver) {
            this._playbackObserver.unobserve(container);
        }
        
        if (container._videoEl) {
            const video = container._videoEl;
            const post = container._post;
            if (post && post.id) {
                this._saveVideoPosition(post.id, video.currentTime);
            }
            // Удаляем слушатели проверки длительности видео
            if (video._checkVideoDurationFn) {
                video.removeEventListener('loadedmetadata', video._checkVideoDurationFn);
                video.removeEventListener('durationchange', video._checkVideoDurationFn);
                video.removeEventListener('loadeddata', video._checkVideoDurationFn);
                video.removeEventListener('canplay', video._checkVideoDurationFn);
                video._checkVideoDurationFn = null;
            }
            // Удаляем слушатели сохранения позиции
            if (video._throttledSavePositionFn) {
                video.removeEventListener('timeupdate', video._throttledSavePositionFn);
                video._throttledSavePositionFn = null;
            }
            // Удаляем слушатели паузы/воспроизведения
            if (video._handlePauseFn) {
                video.removeEventListener('pause', video._handlePauseFn);
                video._handlePauseFn = null;
            }
            if (video._handlePlayFn) {
                video.removeEventListener('play', video._handlePlayFn);
                video._handlePlayFn = null;
            }
            // Explicitly tear down the VideoPlayer instance (timers, listeners,
            // its entry in window.activeVideoPlayers) instead of leaving it to be
            // cleaned up "by accident" on some later scroll event. Without this,
            // every video card that has ever scrolled off-screen leaves its
            // VideoPlayer instance (and everything it closed over) alive in
            // window.activeVideoPlayers for the rest of the session.
            if (video._videoPlayerInstance && typeof video._videoPlayerInstance._destroy === 'function') {
                try {
                    video._videoPlayerInstance._destroy();
                } catch (e) {
                    console.log('Error destroying VideoPlayer instance:', e);
                }
            }
            try {
                video.pause();
                video.src = '';
                video.load();
            } catch (e) {
                console.log('Error unloading video:', e);
            }
            video.remove();
            container._videoEl = null;
        }

        const mediaContent = container.querySelectorAll('.media-content');
        mediaContent.forEach(el => {
            el.src = '';
            el.remove();
        });

        const controls = container.querySelectorAll('.custom-video-controls');
        controls.forEach(el => el.remove());

        const centerBtn = container.querySelectorAll('.center-play-btn');
        centerBtn.forEach(el => el.remove());

        const gifLabel = container.querySelectorAll('.gif-label');
        gifLabel.forEach(el => el.remove());

        const ambientEls = container.querySelectorAll('.card-ambient-progress, .card-video-duration-pill');
        ambientEls.forEach(el => el.remove());

        if (!container.querySelector('.media-placeholder')) {
            const idx = parseInt(container.dataset.idx, 10);
            const isFav = Boolean(container._isFavoriteCard || container.dataset.fav === '1' || this.isFavoritesActive);
            const post = container._post || (isFav ? this.favoritesPosts?.[idx] : this.currentPosts[idx]);
            const isVideo = post ? ['mp4', 'webm', 'mov'].includes((post.file_url?.split('.').pop() || '').toLowerCase()) : false;
            const placeholder = document.createElement('div');
            placeholder.className = 'media-placeholder';
            placeholder.innerHTML = isVideo ? '<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>' : '';
            container.insertBefore(placeholder, container.firstChild);
        }

        // Drop this card's backdrop-filter (blur) compositing layers while its
        // media is unloaded — see .media-unloaded in gallery.css. With the media
        // gone there's nothing left to blur, so keeping full-strength GPU blur
        // layers alive for every card that's ever scrolled past adds up to a
        // real, permanent memory/GPU cost over a long infinite-scroll session.
        container.classList.add('media-unloaded');
    }

    renderFavoritesPagination(totalCount, limit) {
        return FavoritesManager.renderFavoritesPagination(this, totalCount, limit);
    }

    createCard(post, index) {
        return CardComponent.createCard(post, index, this);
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
        
        if (window.puzzleGameActive) {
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
        if (!gridElement) return 1;
        const computed = window.getComputedStyle(gridElement);
        const templateCols = computed.getPropertyValue('grid-template-columns');
        if (templateCols && templateCols !== 'none') {
            const cols = templateCols.trim().split(/\s+/).length;
            if (cols > 0) return cols;
        }
        return 1;
    }

    _ensureDetailsDrawer(container, targetSourceBlock, targetInfo, index) {
        let drawer = container?._detailsDrawer || null;
        if (!drawer) {
            drawer = document.createElement('div');
            drawer.className = 'media-details-drawer';
            drawer.hidden = true;
            const inner = document.createElement('div');
            inner.className = 'media-details-drawer-inner';
            const card = document.createElement('div');
            card.className = 'media-details-drawer-card';
            inner.appendChild(card);
            drawer.appendChild(inner);
            drawer._inner = inner;
            drawer._card = card;
            drawer._openToken = 0;
            if (container) container._detailsDrawer = drawer;
        }
        drawer.dataset.idx = String(index);
        const card = drawer._card || drawer.querySelector('.media-details-drawer-card') || drawer._inner || drawer.querySelector('.media-details-drawer-inner');
        if (targetSourceBlock) {
            targetSourceBlock.hidden = false;
            if (targetSourceBlock.parentElement !== card) card.appendChild(targetSourceBlock);
        }
        if (targetInfo) {
            targetInfo.hidden = false;
            targetInfo.style.display = '';
            if (targetInfo.parentElement !== card) card.appendChild(targetInfo);
        }
        return drawer;
    }

    _closeDetailsDrawer(drawer) {
        if (!drawer || drawer.hidden) return;
        drawer._openToken = (Number(drawer._openToken) || 0) + 1;
        if (drawer._openRaf) {
            cancelAnimationFrame(drawer._openRaf);
            drawer._openRaf = null;
        }
        if (drawer._closeTimer) {
            clearTimeout(drawer._closeTimer);
            drawer._closeTimer = null;
        }
        if (drawer._onCloseEnd) {
            drawer.removeEventListener('transitionend', drawer._onCloseEnd);
            drawer._onCloseEnd = null;
        }

        const instant = document.body.classList.contains('r34-low-power-mode')
            || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

        if (instant || !drawer.classList.contains('is-open')) {
            drawer.classList.remove('is-open', 'is-closing');
            drawer.hidden = true;
            return;
        }

        drawer.classList.add('is-closing');
        drawer.classList.remove('is-open');

        const finish = () => {
            if (drawer._closeTimer) {
                clearTimeout(drawer._closeTimer);
                drawer._closeTimer = null;
            }
            if (drawer._onCloseEnd) {
                drawer.removeEventListener('transitionend', drawer._onCloseEnd);
                drawer._onCloseEnd = null;
            }
            drawer.classList.remove('is-closing');
            drawer.hidden = true;
        };

        drawer._onCloseEnd = (e) => {
            if (e.target === drawer && e.propertyName === 'grid-template-rows') {
                finish();
            }
        };
        drawer.addEventListener('transitionend', drawer._onCloseEnd);
        drawer._closeTimer = setTimeout(finish, 420);
    }

    _openDetailsDrawer(drawer) {
        if (!drawer) return;
        if (drawer._closeTimer) {
            clearTimeout(drawer._closeTimer);
            drawer._closeTimer = null;
        }
        if (drawer._onCloseEnd) {
            drawer.removeEventListener('transitionend', drawer._onCloseEnd);
            drawer._onCloseEnd = null;
        }
        if (drawer._openRaf) {
            cancelAnimationFrame(drawer._openRaf);
            drawer._openRaf = null;
        }

        drawer.classList.remove('is-closing');

        const instant = document.body.classList.contains('r34-low-power-mode')
            || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

        if (instant) {
            drawer.hidden = false;
            drawer.classList.add('is-open');
            return;
        }

        const token = (drawer._openToken = (Number(drawer._openToken) || 0) + 1);
        if (drawer.hidden) {
            drawer.classList.remove('is-open');
            drawer.hidden = false;
        }

        drawer._openRaf = requestAnimationFrame(() => {
            if (drawer._openToken !== token || drawer.hidden) return;
            drawer._openRaf = requestAnimationFrame(() => {
                drawer._openRaf = null;
                if (drawer._openToken !== token || drawer.hidden) return;
                drawer.classList.add('is-open');
            });
        });
    }

    _isMultiColumnGrid(parentGrid) {
        if (!parentGrid) return false;
        if (parentGrid.classList.contains('multi-cols-mode')) return true;
        return this.getGridColumnCount(parentGrid) >= 2;
    }

    _ensureGridInspector() {
        if (this._gridInspector && this._gridInspector.isConnected) {
            return this._gridInspector;
        }

        const backdrop = document.createElement('div');
        backdrop.className = 'r34-grid-inspector-backdrop';
        backdrop.hidden = true;
        backdrop.addEventListener('click', (e) => {
            e.stopPropagation();
            this._closeGridInspector();
        });

        const panel = document.createElement('aside');
        panel.className = 'r34-grid-inspector';
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-label', 'Информация о посте');
        panel.setAttribute('aria-hidden', 'true');
        panel.hidden = true;

        const handle = document.createElement('div');
        handle.className = 'r34-grid-inspector-handle';

        const header = document.createElement('div');
        header.className = 'r34-grid-inspector-header';

        const preview = document.createElement('div');
        preview.className = 'r34-inspector-preview';

        const thumbBtn = document.createElement('button');
        thumbBtn.type = 'button';
        thumbBtn.className = 'r34-inspector-thumb-btn';
        thumbBtn.title = 'Открыть на весь экран';
        thumbBtn.setAttribute('aria-label', 'Открыть на весь экран');

        const thumbImg = document.createElement('img');
        thumbImg.className = 'r34-inspector-thumb-img';
        thumbImg.alt = '';
        thumbImg.decoding = 'async';
        thumbBtn.appendChild(thumbImg);

        const thumbBadge = document.createElement('span');
        thumbBadge.className = 'r34-inspector-thumb-badge';
        thumbBadge.hidden = true;
        thumbBtn.appendChild(thumbBadge);

        const titleWrap = document.createElement('div');
        titleWrap.className = 'r34-inspector-title-wrap';
        const kicker = document.createElement('div');
        kicker.className = 'r34-inspector-kicker';
        const submeta = document.createElement('div');
        submeta.className = 'r34-inspector-submeta';
        titleWrap.appendChild(kicker);
        titleWrap.appendChild(submeta);

        preview.appendChild(thumbBtn);
        preview.appendChild(titleWrap);

        const actions = document.createElement('div');
        actions.className = 'r34-inspector-actions';

        const fsBtn = document.createElement('button');
        fsBtn.type = 'button';
        fsBtn.className = 'r34-inspector-icon-btn r34-inspector-fs-btn';
        fsBtn.title = 'Открыть на весь экран';
        fsBtn.setAttribute('aria-label', 'Открыть на весь экран');
        fsBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>';

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'r34-inspector-icon-btn r34-inspector-close';
        closeBtn.title = 'Закрыть';
        closeBtn.setAttribute('aria-label', 'Закрыть панель');
        closeBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
        closeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this._closeGridInspector();
        });

        actions.appendChild(fsBtn);
        actions.appendChild(closeBtn);
        header.appendChild(preview);
        header.appendChild(actions);

        const body = document.createElement('div');
        body.className = 'r34-grid-inspector-body';

        panel.appendChild(handle);
        panel.appendChild(header);
        panel.appendChild(body);

        const launchFullscreen = (e) => {
            e.stopPropagation();
            const activeIdx = this._inspectorActiveIndex;
            const activePosts = this._inspectorActivePosts;
            this._closeGridInspector(true);
            if (activeIdx !== null && activeIdx !== undefined) {
                this.openFullscreen(activeIdx, activePosts);
            }
        };
        thumbBtn.addEventListener('click', launchFullscreen);
        fsBtn.addEventListener('click', launchFullscreen);

        // Жест смахивания вниз на мобильном bottom-sheet
        let dragStartY = 0;
        let dragCurrentY = 0;
        let isDraggingSheet = false;
        let dragStartTime = 0;

        const isBottomSheetMode = () => window.innerWidth <= 768;

        const resetSheetDrag = () => {
            if (!isDraggingSheet) return;
            isDraggingSheet = false;
            panel.style.transition = '';
            panel.style.transform = '';
            backdrop.style.transition = '';
            backdrop.style.opacity = '';
        };

        const onTouchStart = (e) => {
            if (!isBottomSheetMode() || !panel.classList.contains('is-open') || e.touches.length !== 1) return;
            const fromHeader = e.target.closest('.r34-grid-inspector-handle, .r34-grid-inspector-header');
            const atBodyTop = body.scrollTop <= 1;
            if (!fromHeader && !atBodyTop) return;
            dragStartY = e.touches[0].clientY;
            dragCurrentY = dragStartY;
            dragStartTime = performance.now();
            isDraggingSheet = false;
        };

        const onTouchMove = (e) => {
            if (!dragStartY || !isBottomSheetMode() || e.touches.length !== 1) return;
            const dy = e.touches[0].clientY - dragStartY;
            if (!isDraggingSheet) {
                if (dy > 10 && (e.target.closest('.r34-grid-inspector-handle, .r34-grid-inspector-header') || body.scrollTop <= 1)) {
                    isDraggingSheet = true;
                    panel.style.transition = 'none';
                    backdrop.style.transition = 'none';
                } else if (dy < -8) {
                    dragStartY = 0;
                    return;
                }
            }
            if (isDraggingSheet) {
                dragCurrentY = Math.max(0, dy);
                if (e.cancelable) e.preventDefault();
                panel.style.transform = `translate3d(0, ${dragCurrentY}px, 0)`;
                const ratio = Math.max(0, 1 - dragCurrentY / 280);
                backdrop.style.opacity = String(ratio);
            }
        };

        const onTouchEnd = () => {
            if (!dragStartY) return;
            const dy = dragCurrentY;
            const dt = Math.max(1, performance.now() - dragStartTime);
            const velocity = dy / dt;
            dragStartY = 0;
            dragCurrentY = 0;
            if (!isDraggingSheet) return;
            isDraggingSheet = false;
            panel.style.transition = '';
            backdrop.style.transition = '';
            backdrop.style.opacity = '';
            if (dy > 90 || (dy > 40 && velocity > 0.45)) {
                panel.style.transform = '';
                this._closeGridInspector();
            } else {
                panel.style.transform = '';
            }
        };

        panel.addEventListener('touchstart', onTouchStart, { passive: true });
        panel.addEventListener('touchmove', onTouchMove, { passive: false });
        panel.addEventListener('touchend', onTouchEnd, { passive: true });
        panel.addEventListener('touchcancel', resetSheetDrag, { passive: true });

        document.body.appendChild(backdrop);
        document.body.appendChild(panel);

        panel._refs = { backdrop, thumbImg, thumbBadge, kicker, submeta, body };
        this._gridInspector = panel;
        this._gridInspectorBackdrop = backdrop;
        this._inspectorToken = 0;
        return panel;
    }

    _restoreInspectorBodyNodes() {
        const panel = this._gridInspector;
        if (!panel || !panel._refs) return;
        const { body } = panel._refs;
        const children = Array.from(body.children);
        children.forEach((el) => {
            el.hidden = true;
            el.remove();
        });
    }

    _openGridInspector({ index, post, targetContainer, targetSourceBlock, targetInfo, isFav }) {
        const panel = this._ensureGridInspector();
        const { backdrop, thumbImg, thumbBadge, kicker, submeta, body } = panel._refs;

        if (panel._closeTimer) {
            clearTimeout(panel._closeTimer);
            panel._closeTimer = null;
        }
        if (panel._openRaf) {
            cancelAnimationFrame(panel._openRaf);
            panel._openRaf = null;
        }

        if (this._inspectedCardEl && this._inspectedCardEl !== targetContainer) {
            this._inspectedCardEl.classList.remove('is-inspected');
        }
        this._inspectedCardEl = targetContainer || null;
        if (this._inspectedCardEl) {
            this._inspectedCardEl.classList.add('is-inspected');
        }

        this._restoreInspectorBodyNodes();

        this._inspectorActiveIndex = index;
        this._inspectorActivePosts = isFav ? this.favoritesPosts : this.currentPosts;

        const ext = (post?.file_url?.split('.').pop() || '').toLowerCase().split('?')[0];
        const isVideo = ['mp4', 'webm', 'mov'].includes(ext);
        const isGif = ext === 'gif';
        const thumbUrl = post?.preview_url || post?.sample_url || post?.file_url || '';

        if (thumbUrl) {
            thumbImg.src = thumbUrl;
            thumbImg.hidden = false;
        } else {
            thumbImg.removeAttribute('src');
            thumbImg.hidden = true;
        }
        if (isVideo) {
            thumbBadge.textContent = 'VIDEO';
            thumbBadge.hidden = false;
        } else if (isGif) {
            thumbBadge.textContent = 'GIF';
            thumbBadge.hidden = false;
        } else {
            thumbBadge.hidden = true;
        }

        kicker.textContent = post?.id ? `Пост #${post.id}` : 'Информация о посте';
        if (post?.width && post?.height) {
            const typeLabel = isVideo ? 'Видео' : isGif ? 'GIF' : 'Изображение';
            submeta.textContent = `${typeLabel} · ${post.width} × ${post.height}`;
        } else {
            submeta.textContent = isVideo ? 'Видео' : isGif ? 'GIF' : 'Изображение';
        }

        if (targetInfo) {
            targetInfo.hidden = false;
            targetInfo.style.display = '';
            body.appendChild(targetInfo);
        }
        if (targetSourceBlock) {
            targetSourceBlock.hidden = false;
            body.appendChild(targetSourceBlock);
        }
        body.scrollTop = 0;

        const instant = document.body.classList.contains('r34-low-power-mode')
            || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

        panel.style.transform = '';
        panel.setAttribute('aria-hidden', 'false');

        if (panel.hidden) {
            panel.hidden = false;
            backdrop.hidden = false;
            if (instant) {
                panel.classList.add('is-open');
                backdrop.classList.add('visible');
                return;
            }
            void panel.offsetWidth;
            const token = (panel._token = (panel._token || 0) + 1);
            panel._openRaf = requestAnimationFrame(() => {
                panel._openRaf = null;
                if (panel._token !== token) return;
                panel.classList.add('is-open');
                backdrop.classList.add('visible');
            });
        } else {
            panel.classList.add('is-open');
            backdrop.hidden = false;
            backdrop.classList.add('visible');
        }
    }

    _closeGridInspector(immediate = false) {
        if (this._inspectedCardEl) {
            this._inspectedCardEl.classList.remove('is-inspected');
            this._inspectedCardEl = null;
        }
        if (this._inspectorActiveIndex !== null && this._inspectorActiveIndex !== undefined) {
            if (this.openedInfoIndex === this._inspectorActiveIndex) {
                this.openedInfoIndex = null;
            }
            this._inspectorActiveIndex = null;
            this._inspectorActivePosts = null;
        }

        const panel = this._gridInspector;
        const backdrop = this._gridInspectorBackdrop;
        if (!panel) return;

        panel._token = (panel._token || 0) + 1;
        if (panel._openRaf) {
            cancelAnimationFrame(panel._openRaf);
            panel._openRaf = null;
        }
        if (panel._closeTimer) {
            clearTimeout(panel._closeTimer);
            panel._closeTimer = null;
        }

        const instant = immediate
            || document.body.classList.contains('r34-low-power-mode')
            || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

        panel.classList.remove('is-open');
        panel.setAttribute('aria-hidden', 'true');
        if (backdrop) backdrop.classList.remove('visible');

        if (instant || panel.hidden) {
            panel.hidden = true;
            panel.style.transform = '';
            if (backdrop) backdrop.hidden = true;
            this._restoreInspectorBodyNodes();
            return;
        }

        panel._closeTimer = setTimeout(() => {
            panel._closeTimer = null;
            if (!panel.classList.contains('is-open')) {
                panel.hidden = true;
                panel.style.transform = '';
                if (backdrop) backdrop.hidden = true;
                this._restoreInspectorBodyNodes();
            }
        }, 320);
    }

    async toggleExtraInfo(index, targetContainer) {
        const parentGrid = targetContainer ? targetContainer.parentElement : (this.isFavoritesActive ? this.profileResultsDiv : this.resultsDiv);
        const isFav = Boolean(targetContainer?._isFavoriteCard || targetContainer?.dataset?.fav === '1' || this.isFavoritesActive);
        const postsList = isFav ? this.favoritesPosts : this.currentPosts;
        const post = targetContainer?._post || postsList?.[index] || null;
        let targetInfo = targetContainer ? targetContainer.extraInfo : (parentGrid ? parentGrid.querySelector(`.media-extra-info[data-idx="${index}"]`) : null);
        let targetSourceBlock = targetContainer ? targetContainer._sourceBlock : null;

        if (!targetInfo && post && targetContainer) {
            targetInfo = this.createExtraInfo(post, index);
            targetInfo._post = post;
            targetContainer.extraInfo = targetInfo;
        }
        if (!targetSourceBlock && post && targetContainer) {
            targetSourceBlock = this.createSourceBlock(post);
            targetContainer._sourceBlock = targetSourceBlock;
        }

        const isMultiCol = this._isMultiColumnGrid(parentGrid);

        if (parentGrid) {
            parentGrid.querySelectorAll('.media-details-drawer').forEach(el => {
                if (isMultiCol || el !== targetContainer?._detailsDrawer) {
                    this._closeDetailsDrawer(el);
                }
            });
        }

        if (isMultiCol) {
            const sameOpen = this.openedInfoIndex === index
                && this._gridInspector
                && !this._gridInspector.hidden
                && this._gridInspector.classList.contains('is-open');
            if (sameOpen) {
                this._closeGridInspector();
                this.openedInfoIndex = null;
                return;
            }

            this.openedInfoIndex = index;
            if (targetInfo && targetInfo.dataset.categorized !== "1") {
                await this.categorizeTagsForCard(targetInfo, index);
            }
            if (this.openedInfoIndex === index && post) {
                this._openGridInspector({
                    index,
                    post,
                    targetContainer,
                    targetSourceBlock,
                    targetInfo,
                    isFav
                });
            }
            return;
        }

        this._closeGridInspector(true);

        const drawer = (targetContainer || targetInfo || targetSourceBlock)
            ? this._ensureDetailsDrawer(targetContainer, targetSourceBlock, targetInfo, index)
            : null;

        if (this.openedInfoIndex === index) {
            if (drawer) this._closeDetailsDrawer(drawer);
            this.openedInfoIndex = null;
        } else {
            if (targetContainer && parentGrid && drawer) {
                const cards = Array.from(parentGrid.querySelectorAll('.media-container, .media-placeholder-slot'));
                const cardIndex = cards.indexOf(targetContainer);
                if (cardIndex !== -1) {
                    const numCols = this.getGridColumnCount(parentGrid);
                    const rowEndIndex = Math.min(cards.length - 1, Math.floor(cardIndex / numCols) * numCols + numCols - 1);
                    const lastCardInRow = cards[rowEndIndex];
                    if (lastCardInRow) {
                        lastCardInRow.after(drawer);
                    }
                }
            }

            this.openedInfoIndex = index;

            if (targetInfo && targetInfo.dataset.categorized !== "1") {
                await this.categorizeTagsForCard(targetInfo, index);
            }

            if (this.openedInfoIndex === index && drawer) {
                this._openDetailsDrawer(drawer);
            }
        }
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
        if (!post) return;
        const isVideo = ['mp4', 'webm', 'mov'].includes((post.file_url?.split('.').pop() || '').toLowerCase());
        const isGif = (post.file_url?.split('.').pop() || '').toLowerCase() === 'gif';
        const isSaveData = localStorage.getItem('r34_save_data') === 'true';
        const lowPowerMode = this.isLowPowerMode();
        const originalQuality = localStorage.getItem('r34_hd_enabled') === 'true';
        
        // Original quality setting applies to all media types (photos, GIFs, videos)
        let sampleUrl;
        if (originalQuality) {
            // Original quality: always use file_url
            sampleUrl = post.file_url || post.sample_url || post.preview_url;
        } else if (isSaveData) {
            // Save data mode: use preview_url for all media
            sampleUrl = post.preview_url || post.sample_url || post.file_url;
        } else {
            // Default: use sample_url for photos, file_url for videos/GIFs
            sampleUrl = isVideo || isGif ? post.file_url : (post.sample_url || post.file_url || post.preview_url);
        }
        const placeholder = container.querySelector('.media-placeholder');
        if (placeholder) placeholder.remove();

        // Restore the card's normal blur/compositing now that it's getting real
        // media again (see .media-unloaded in gallery.css / unloadMedia above).
        container.classList.remove('media-unloaded');

        const existingMedia = container.querySelectorAll('.media-content, .center-play-btn, .gif-label, .in-card-controls, .gallery-video-controls-wrapper, .card-ambient-progress, .card-video-duration-pill, video');
        existingMedia.forEach(el => {
            // Defensively destroy any VideoPlayer instance still attached to a
            // leftover <video> here too, in case this container is reloaded
            // without having gone through unloadMedia first.
            if (el.tagName === 'VIDEO' && el._videoPlayerInstance && typeof el._videoPlayerInstance._destroy === 'function') {
                try {
                    el._videoPlayerInstance._destroy();
                } catch (e) {
                    console.log('Error destroying VideoPlayer instance:', e);
                }
            }
            el.remove();
        });

        if (isVideo) {
            const video = document.createElement('video');
            video.className = 'media-content';
            // Use lighter preview_url for poster image in grid cards to dramatically reduce memory/CPU load on mobile devices
            video.poster = post.preview_url || post.sample_url || '';
            video.controls = false;
            video.playsInline = true;
            
            // Apply customized loop and default volume settings for grid view
            const loopEnabled = localStorage.getItem('r34_video_loop') !== 'false';
            video.loop = loopEnabled;
            
            const defaultVolume = localStorage.getItem('r34_default_volume');
            const volumeVal = defaultVolume !== null ? parseFloat(defaultVolume) / 100 : 0.50;
            video.volume = volumeVal;
            
            video.muted = false;
            video.preload = 'metadata';

            const updateSoundBtnUI = () => {
                if (container._soundToggleBtn) {
                    if (video.muted || video.volume === 0) {
                        container._soundToggleBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>`;
                        container._soundToggleBtn.title = 'Включить звук';
                        if (container._soundVolumeSlider) {
                            container._soundVolumeSlider.value = 0;
                        }
                    } else {
                        container._soundToggleBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>`;
                        container._soundToggleBtn.title = 'Выключить звук';
                        if (container._soundVolumeSlider) {
                            container._soundVolumeSlider.value = video.volume;
                        }
                    }
                }
            };
            video.addEventListener('volumechange', updateSoundBtnUI);
            updateSoundBtnUI();

            // Filter by minimum video duration & store cached duration.
            // Карточки виртуализируются на скролле — каждый повторный вход в
            // вьюпорт заново создаёт <video> и заново вешает все эти
            // слушатели, даже если длительность уже давно измерена и лежит в
            // кэше. При быстром скролле по галерее с видео это означает
            // лишние localStorage.setItem на каждый повторный показ каждой
            // карточки — заметный вклад в подтормаживание. Если длительность
            // уже в кэше, замер вообще не нужен: сразу решаем, прятать
            // карточку или нет, и слушатели не вешаем.
            const alreadyCachedDuration = parseFloat(localStorage.getItem(`r34_duration_${post.id}`));
            if (!isNaN(alreadyCachedDuration) && alreadyCachedDuration > 0) {
                const enabledNow = localStorage.getItem('r34_min_duration_enabled') === 'true';
                const minDurationNow = enabledNow ? (parseInt(localStorage.getItem('r34_min_duration'), 10) || 30) : 0;
                if (minDurationNow > 0 && alreadyCachedDuration < minDurationNow) {
                    this._scheduleHideCard(container, container.extraInfo);
                }
            } else {
                // Слушатели снимаются после первого успешного замера — дальше
                // событие может сработать ещё несколько раз за то же самое
                // видео, но повторно писать в localStorage и пересчитывать
                // уже незачем.
                const checkVideoDuration = () => {
                    const duration = video.duration;
                    if (!isNaN(duration) && duration > 0) {
                        video.removeEventListener('loadedmetadata', checkVideoDuration);
                        video.removeEventListener('durationchange', checkVideoDuration);
                        video.removeEventListener('loadeddata', checkVideoDuration);
                        video.removeEventListener('canplay', checkVideoDuration);
                        localStorage.setItem(`r34_duration_${post.id}`, duration.toString());
                        const enabled = localStorage.getItem('r34_min_duration_enabled') === 'true';
                        const minDuration = enabled ? (parseInt(localStorage.getItem('r34_min_duration'), 10) || 30) : 0;
                        if (minDuration > 0 && duration < minDuration) {
                            this._scheduleHideCard(container, container.extraInfo);
                        }
                    }
                };
                // Сохраняем ссылку на функцию для последующего удаления
                video._checkVideoDurationFn = checkVideoDuration;
                video.addEventListener('loadedmetadata', checkVideoDuration);
                video.addEventListener('durationchange', checkVideoDuration);
                video.addEventListener('loadeddata', checkVideoDuration);
                video.addEventListener('canplay', checkVideoDuration);
            }
            
            const prefVideoQuality = localStorage.getItem('r34_video_quality') || 'hd';
            let initialVideoSrc = post.file_url;
            if (prefVideoQuality === 'sd' && post.sample_url && (post.sample_url.endsWith('.mp4') || post.sample_url.endsWith('.webm') || post.sample_url.includes('.mp4?') || post.sample_url.includes('.webm?'))) {
                initialVideoSrc = post.sample_url;
            }
            video.preload = 'metadata';
            video.src = initialVideoSrc;

            const savedPosition = this._getSavedVideoPosition(post);
            if (savedPosition > 0) {
                video.addEventListener('loadedmetadata', () => {
                    if (!isNaN(video.duration) && video.duration > 0 && savedPosition < video.duration - 0.25) {
                        video.currentTime = Math.min(savedPosition, video.duration - 0.1);
                    }
                }, { once: true });
            }

            // Сохраняем ссылку на функцию для последующего удаления
            const throttledSavePosition = throttle(() => {
                if (post && post.id) {
                    this._saveVideoPosition(post.id, video.currentTime);
                }
            }, 1000);
            video._throttledSavePositionFn = throttledSavePosition;
            video.addEventListener('timeupdate', throttledSavePosition);

            // Track user-initiated pauses
            const handlePause = () => {
                if (video.dataset.autoPaused !== 'true') {
                    video.dataset.userPaused = 'true';
                }
                video.dataset.autoPaused = 'false';
            };
            const handlePlay = () => {
                video.dataset.userPaused = 'false';
            };
            video._handlePauseFn = handlePause;
            video._handlePlayFn = handlePlay;
            video.addEventListener('pause', handlePause);
            video.addEventListener('play', handlePlay);

            const controlsWrapper = document.createElement('div');
            controlsWrapper.className = 'gallery-video-controls-wrapper';

            container.insertBefore(video, container.firstChild);
            container.appendChild(controlsWrapper);
            new VideoPlayer(video, container, { 
                showFullscreenBtn: false, 
                fullscreenMode: false, 
                post: post,
                onToggleInfo: () => {
                    const idx = parseInt(container.dataset.idx, 10);
                    if (!isNaN(idx)) {
                        this.toggleExtraInfo(idx, container);
                    }
                },
                onPause: () => {
                    const idx = parseInt(container.dataset.idx, 10);
                    if (!isNaN(idx) && this.openedInfoIndex === idx) {
                        this.toggleExtraInfo(idx, container);
                    }
                }
            });

            container._videoEl = video;

        } else if (isGif) {
            const existingMedia = container.querySelectorAll('.media-content');
            existingMedia.forEach(el => el.remove());
            const placeholder = container.querySelector('.media-placeholder');
            if (placeholder) placeholder.remove();
            const existingPlayBtn = container.querySelectorAll('.center-play-btn');
            existingPlayBtn.forEach(el => el.remove());
            const existingGifLabel = container.querySelectorAll('.gif-label');
            existingGifLabel.forEach(el => el.remove());

            if (!container.querySelector('.fullscreen-btn')) {
                const fullscreenBtn = document.createElement('button');
                fullscreenBtn.className = 'fullscreen-btn';
                fullscreenBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>';
                fullscreenBtn.title = 'Открыть на весь экран';
                fullscreenBtn.onclick = (e) => {
                    e.stopPropagation();
                    const postsList = container._isFavoriteCard || this.isFavoritesActive ? this.favoritesPosts : this.currentPosts;
                    this.openFullscreen(index, postsList);
                };
                container.appendChild(fullscreenBtn);
            }

            const img = document.createElement('img');
            img.className = 'media-content';
            img.decoding = 'async';
            img.dataset.isGif = 'true';
            
            const staticFallback = post.preview_url || sampleUrl;
            img.src = staticFallback;
            img.alt = post.tags || '';
            img.style.cursor = 'pointer';
            img.style.position = 'relative';
            container.insertBefore(img, container.firstChild);

            const playBtn = document.createElement('button');
            playBtn.className = 'center-play-btn';
            playBtn.innerHTML = `<svg viewBox="0 0 24 24" style="margin-left: 3px;"><path d="M8 5v14l11-7z" fill="#fff"/></svg>`;
            playBtn.style.position = 'absolute';
            playBtn.style.left = '50%';
            playBtn.style.top = '50%';
            playBtn.style.transform = 'translate(-50%, -50%)';
            playBtn.style.zIndex = '10';
            playBtn.style.cursor = 'pointer';
            container.appendChild(playBtn);

            const gifLabel = document.createElement('div');
            gifLabel.className = 'gif-label';
            gifLabel.textContent = 'GIF';
            container.appendChild(gifLabel);

            let isPlaying = false;
            let staticSrc = staticFallback;

            const showPreview = () => {
                if (img.src !== staticSrc) {
                    img.src = staticSrc;
                }
                playBtn.innerHTML = `<svg viewBox="0 0 24 24" style="margin-left: 3px;"><path d="M8 5v14l11-7z" fill="#fff"/></svg>`;
                gifLabel.style.display = '';
                isPlaying = false;
                img.dataset.gifPlaying = 'false';

                playBtn.style.opacity = '1';
                playBtn.style.visibility = 'visible';
                if (img._hideTimeout) {
                    clearTimeout(img._hideTimeout);
                    img._hideTimeout = null;
                }
            };

            const showGif = () => {
                if (img.src !== post.file_url) {
                    const spinner = document.createElement('div');
                    spinner.className = 'video-loading-spinner visible';
                    container.appendChild(spinner);
                    
                    const hideSpin = () => {
                        spinner.remove();
                        img.removeEventListener('load', hideSpin);
                        img.removeEventListener('error', hideSpin);
                    };
                    img.addEventListener('load', hideSpin);
                    img.addEventListener('error', hideSpin);
                    img.src = post.file_url;
                }
                playBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" fill="#fff"/></svg>`;
                gifLabel.style.display = 'none';
                isPlaying = true;
                img.dataset.gifPlaying = 'true';

                playBtn.style.opacity = '1';
                playBtn.style.visibility = 'visible';
                if (img._hideTimeout) clearTimeout(img._hideTimeout);
                img._hideTimeout = setTimeout(() => {
                    if (isPlaying) {
                        playBtn.style.opacity = '0';
                        playBtn.style.visibility = 'hidden';
                    }
                }, 1000);
            };

            img.playGif = showGif;
            img.pauseGif = showPreview;
            img.isGifPlaying = () => isPlaying;
            img.dataset.gifPlaying = 'false';

            const togglePlayGif = (e) => {
                const rect = img.getBoundingClientRect();
                const clickX = e.clientX - rect.left;
                const clickY = e.clientY - rect.top;
                const centerX = rect.width / 2;
                const centerY = rect.height / 2;
                const isCenterClick = Math.abs(clickX - centerX) < 36 && Math.abs(clickY - centerY) < 36;

                const isPlayClick = e.target.closest('.center-play-btn') || e.target.closest('.gif-play-btn') || isCenterClick;

                if (isPlayClick) {
                    if (isPlaying) {
                        showPreview();
                        img.dataset.userPaused = 'true';
                    } else {
                        showGif();
                        img.dataset.userPaused = 'false';
                    }
                } else {
                    const idx = parseInt(container.dataset.idx, 10);
                    if (!isNaN(idx)) {
                        this.toggleExtraInfo(idx, container);
                    }
                }
            };

            playBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                togglePlayGif(e);
            });

            img.addEventListener('click', (e) => {
                e.stopPropagation();
                togglePlayGif(e);
            });

            // На ПК (реальный hover) кнопка play/pause должна появляться при
            // наведении на карточку, а не только на секунду после клика —
            // клик/тап остаётся единственным способом на телефоне, где
            // курсора нет. container переиспользуется между разными постами,
            // поэтому используем onmouseenter/onmousemove/onmouseleave
            // (перезапись), а не addEventListener (накопление обработчиков).
            const revealPlayBtnOnHover = () => {
                if (!document.body.classList.contains('can-hover')) return;
                playBtn.style.opacity = '1';
                playBtn.style.visibility = 'visible';
                if (img._hideTimeout) clearTimeout(img._hideTimeout);
                // Если мышь замерла над карточкой и не уходит с неё, кнопка
                // всё равно прячется сама через секунду — как и при обычном
                // проигрывании, а не висит вечно, пока курсор не покинет карточку.
                if (isPlaying) {
                    img._hideTimeout = setTimeout(() => {
                        if (isPlaying) {
                            playBtn.style.opacity = '0';
                            playBtn.style.visibility = 'hidden';
                        }
                    }, 1000);
                }
            };
            container.onmouseenter = revealPlayBtnOnHover;
            container.onmousemove = revealPlayBtnOnHover;
            container.onmouseleave = () => {
                if (!document.body.classList.contains('can-hover')) return;
                if (img._hideTimeout) {
                    clearTimeout(img._hideTimeout);
                    img._hideTimeout = null;
                }
                if (isPlaying) {
                    playBtn.style.opacity = '0';
                    playBtn.style.visibility = 'hidden';
                }
            };

            showPreview();
        } else {
            const img = document.createElement('img');
            img.className = 'media-content';
            img.decoding = 'async';
            img.alt = post.tags || '';
            // The gallery IntersectionObserver already gates creation and
            // loading to nearby cards. A second native lazy-loading gate can
            // delay the request until after unloadMedia clears its source.
            img.loading = 'eager';
            img.fetchPriority = lowPowerMode ? 'low' : 'auto';
            
            const spinner = document.createElement('div');
            spinner.className = 'video-loading-spinner visible';
            container.appendChild(spinner);
            
            img.onload = () => spinner.remove();
            img.onerror = () => {
                spinner.remove();
                if (img.src !== 'https://via.placeholder.com/600x600?text=Image+not+found') {
                    img.src = 'https://via.placeholder.com/600x600?text=Image+not+found';
                }
            };
            img.src = sampleUrl || 'https://via.placeholder.com/600x600?text=Image+not+found';
            container.insertBefore(img, container.firstChild);
        }

        if (this._playbackObserver) {
            this._playbackObserver.observe(container);
        }
    }

    // === FULLSCREEN API ===

    _isPostFiltered(post) {
        if (!post) return true;
        const isDurationEnabled = localStorage.getItem('r34_min_duration_enabled') === 'true';
        const minDuration = isDurationEnabled ? (parseInt(localStorage.getItem('r34_min_duration'), 10) || 30) : 0;
        if (minDuration <= 0) return false;

        const isVideo = ['mp4', 'webm', 'mov'].includes((post.file_url?.split('.').pop() || '').toLowerCase());
        if (!isVideo) return false;

        const cachedDuration = parseFloat(localStorage.getItem(`r34_duration_${post.id}`));
        if (!isNaN(cachedDuration) && cachedDuration > 0) {
            return cachedDuration < minDuration;
        }
        return false; // Keep if duration is not yet known
    }

    // Предзагрузка соседних слайдов держала элементы Image/video в двух
    // словарях, из которых записи никогда не удалялись. Загруженный Image —
    // это декодированный битмап в несколько мегабайт, поэтому за долгую
    // прокрутку в памяти оседали сотни картинок и вкладка росла до гигабайтов.
    // Держим только последние N элементов, а при смене содержимого ленты
    // сбрасываем кэш целиком.
    _rememberPreload(bucketName, key, element, limit) {
        if (!this[bucketName]) this[bucketName] = {};
        const bucket = this[bucketName];
        const previous = bucket[key];
        if (previous && previous !== element) {
            this._releasePreload(previous);
        }
        bucket[key] = element;
        const keys = Object.keys(bucket);
        while (keys.length > limit) {
            const staleKey = keys.shift();
            if (staleKey === undefined) break;
            const stale = bucket[staleKey];
            delete bucket[staleKey];
            this._releasePreload(stale);
        }
    }

    _releasePreload(element) {
        if (!element) return;
        try {
            if (element.tagName === 'VIDEO') {
                element.pause();
                element.removeAttribute('src');
                element.load();
            } else {
                element.src = '';
            }
        } catch (e) {
            // Элемент уже выгружен браузером — освобождать нечего.
        }
    }

    _dropPreloadCaches() {
        ['_preloadedImages', '_preloadedVideos'].forEach(name => {
            const bucket = this[name];
            if (!bucket) return;
            Object.keys(bucket).forEach(key => this._releasePreload(bucket[key]));
            this[name] = {};
        });
    }

    _preloadAdjacent(index) {
        const postsList = this._activeFullscreenPosts || (this.isFavoritesActive ? this.favoritesPosts : this.currentPosts);
        if (!postsList) return;

        const isSaveData = localStorage.getItem('r34_save_data') === 'true' || Boolean(navigator.connection?.saveData);
        const isLowPower = this.isLowPowerMode();
        const isMobile = window.innerWidth < 768 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
        const imgHdEnabled = localStorage.getItem('r34_image_hd_enabled') === 'true' || localStorage.getItem('r34_hd_enabled') === 'true';

        let nextBudget = 8;
        let prevBudget = 2;
        let imgBucketLimit = 18;
        let videoBucketLimit = 4;

        if (isSaveData) {
            nextBudget = 1;
            prevBudget = 1;
            imgBucketLimit = 6;
            videoBucketLimit = 0;
        } else if (isLowPower || isMobile) {
            nextBudget = 3;
            prevBudget = 1;
            imgBucketLimit = 10;
            videoBucketLimit = 2;
        }

        const indicesToPreload = [];
        let nextCount = 0;
        let idx = index + 1;
        while (idx < postsList.length && nextCount < nextBudget) {
            if (!this._isPostFiltered(postsList[idx])) {
                indicesToPreload.push(idx);
                nextCount++;
            }
            idx++;
        }

        let prevCount = 0;
        idx = index - 1;
        while (idx >= 0 && prevCount < prevBudget) {
            if (!this._isPostFiltered(postsList[idx])) {
                indicesToPreload.push(idx);
                prevCount++;
            }
            idx--;
        }

        indicesToPreload.forEach(i => {
            const p = postsList[i];
            if (!p) return;
            const isVideo = ['mp4', 'webm', 'mov'].includes((p.file_url?.split('.').pop() || '').toLowerCase());
            if (isVideo) {
                if (videoBucketLimit <= 0) return;
                if (!this._preloadedVideos) this._preloadedVideos = {};
                if (!this._preloadedVideos[p.file_url]) {
                    const vid = document.createElement('video');
                    vid.preload = 'metadata';
                    vid.muted = true;
                    vid.playsInline = true;
                    vid.src = p.file_url;
                    vid.addEventListener('loadedmetadata', () => {
                        const d = vid.duration;
                        if (!isNaN(d) && d > 0) {
                            localStorage.setItem(`r34_duration_${p.id}`, d.toString());
                        }
                    });
                    this._rememberPreload('_preloadedVideos', p.file_url, vid, videoBucketLimit);
                }
            } else {
                const isGif = /\.gif(\?|#|$)/i.test(p.file_url || '');
                const url = isGif
                    ? (p.file_url || p.sample_url || p.preview_url)
                    : isSaveData
                        ? (p.preview_url || p.sample_url || p.file_url)
                        : imgHdEnabled
                            ? (p.file_url || p.sample_url || p.preview_url)
                            : (p.sample_url || p.file_url || p.preview_url);
                if (url) {
                    if (!this._preloadedImages) this._preloadedImages = {};
                    if (!this._preloadedImages[url]) {
                        const img = new Image();
                        img.decoding = 'async';
                        img.src = url;
                        this._rememberPreload('_preloadedImages', url, img, imgBucketLimit);
                    }
                }
            }
        });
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
