import { appRefs } from '../state/refs.js';
import { formatCount } from '../utils.js';
import { localeTag } from '../i18n/i18n.js?v=1.0.9';
import { icon } from '../icons.js';
import { CardComponent } from './cardComponent.js?v=2.7.5';
import { FullscreenViewer } from './fullscreenViewer.js?v=2.9.1';
import { FavoritesManager } from './favoritesManager.js';
import { applyColumnsStyle, getDisplayedColumns, setColumns } from '../gallery/galleryLayout.js';
import { GalleryVideoState } from '../gallery/galleryVideoState.js';
import { hydrateAllPlaceholders, hydrateCard, unloadMedia, virtualizeCard } from '../gallery/galleryVirtualization.js';
import { dropPreloadCaches, isPostFiltered, loadMedia, preloadAdjacent, releasePreload, rememberPreload } from '../gallery/galleryMediaLoader.js';
import { closeDetailsDrawer, closeGridInspector, ensureDetailsDrawer, ensureGridInspector, getGridColumnCount, isMultiColumnGrid, openDetailsDrawer, openGridInspector, restoreInspectorBodyNodes, toggleExtraInfo } from '../gallery/galleryInspector.js';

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
        const value = appRefs.isCountExpanded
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
        if (appRefs.devPanel && typeof appRefs.devPanel.refresh === 'function') {
            appRefs.devPanel.refresh();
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
        
        if (appRefs.puzzleGameActive) {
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
