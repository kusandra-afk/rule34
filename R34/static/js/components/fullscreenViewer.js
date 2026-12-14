import { PhotoViewer } from './photoViewer.js';
import { VideoPlayer } from './videoPlayer.js?v=2.6.38';
import { downloadMedia } from '../mediaDownload.js';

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
        fsContainer.appendChild(downloadBtn);

        // Кнопка VR/панорамы появляется только если включена экспериментальная
        // настройка — иначе она бы мозолила глаза всем, кому панорамный
        // контент вообще не встречается.
        if (localStorage.getItem('r34_vr_mode_enabled') === 'true') {
            const vrBtn = document.createElement('button');
            vrBtn.type = 'button';
            vrBtn.className = 'fullscreen-vr-btn';
            vrBtn.title = 'Панорамный просмотр 360°/180° (эксперимент)';
            vrBtn.setAttribute('aria-label', 'Панорамный просмотр 360/180');
            vrBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 18 0"/><ellipse cx="12" cy="12" rx="9" ry="4"/><circle cx="12" cy="12" r="9"/></svg>`;
            vrBtn.onclick = (e) => {
                e.stopPropagation();
                this._openVrForCurrentPost();
            };
            fsContainer.appendChild(vrBtn);
        }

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
        toast.querySelector('.r34-toast-text').textContent =
            'Браузер не разрешил полноэкранный режим. Разрешите его для этого сайта и попробуйте снова.';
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

        downloadMedia(post);
    }

    _renderFullscreenMedia(direction = 'down') {
        const g = this.gallery;
        if (!g.fullscreenContainer) return;
        const mediaWrapper = g.fullscreenContainer.querySelector('.fullscreen-media-wrapper');
        if (!mediaWrapper) return;

        // Слайд, который сейчас показан (обычный пост либо экран загрузки/
        // конца ленты) — раньше он никогда не убирался при появлении нового,
        // из-за чего слайды копились друг на друге (визуально — "накладываются"),
        // а входная анимация не проигрывалась вовсе. Ловим ссылку сейчас,
        // до того как в DOM появится новый слайд.
        const oldSlide = mediaWrapper.querySelector('.fullscreen-slide, .media-slide');

        if (g._fullscreenLoadingSlide) {
            g._fullscreenLoadingSlide = null;
        }
        if (g._fullscreenEndSlide) {
            g._fullscreenEndSlide = null;
        }

        const idx = g.fullscreenIdx;
        const postsList = g._activeFullscreenPosts || (g.isFavoritesActive ? g.favoritesPosts : g.currentPosts);
        const post = postsList ? postsList[idx] : null;
        if (!post) return;

        g._preloadAdjacent(idx);

        const newSlide = document.createElement('div');
        newSlide.className = 'media-slide';
        newSlide.style.position = 'absolute';
        newSlide.style.left = '0';
        newSlide.style.top = '0';
        newSlide.style.width = '100%';
        newSlide.style.height = '100dvh';
        newSlide.style.display = 'flex';
        newSlide.style.alignItems = 'center';
        newSlide.style.justifyContent = 'center';
        newSlide.style.background = 'none';

        if (['mp4','webm','mov'].includes((post.file_url?.split('.').pop() || '').toLowerCase())) {
            this._stopPhotoTimer();
            
            const video = document.createElement('video');
            video.className = 'media-content';
            
            const fsVideoQuality = localStorage.getItem('r34_video_quality') || 'hd';
            let fsVideoSrc = post.file_url;
            if (fsVideoQuality === 'sd' && post.sample_url && (post.sample_url.endsWith('.mp4') || post.sample_url.endsWith('.webm') || post.sample_url.includes('.mp4?') || post.sample_url.includes('.webm?'))) {
                fsVideoSrc = post.sample_url;
            } else if (fsVideoQuality === 'sd') {
                video.preload = 'metadata';
            }
            video.src = fsVideoSrc;
            video.poster = post.preview_url || post.sample_url || '';
            video.controls = false;
            video.autoplay = true;
            
            const savedPosition = g._getSavedVideoPosition(post);
            if (savedPosition > 0) {
                video.addEventListener('loadedmetadata', () => {
                    if (!isNaN(video.duration) && video.duration > 0 && savedPosition < video.duration - 0.25) {
                        video.currentTime = Math.min(savedPosition, video.duration - 0.1);
                    }
                }, { once: true });
            }

            const defaultVolume = localStorage.getItem('r34_default_volume');
            const volumeVal = defaultVolume !== null ? parseFloat(defaultVolume) / 100 : 0.50;
            video.volume = volumeVal;
            
            video.muted = false;
            const autoVideoSlide = localStorage.getItem('r34_auto_video_slide') !== 'false';
            const loopEnabled = localStorage.getItem('r34_video_loop') !== 'false';
            video.loop = autoVideoSlide ? false : loopEnabled;
            video.playsInline = true;
            video.preload = 'metadata';
            video.style.width = '100%';
            video.style.height = '100dvh';
            video.style.objectFit = 'contain';

            newSlide.appendChild(video);

            const isDurationEnabled = localStorage.getItem('r34_min_duration_enabled') === 'true';
            const minDuration = isDurationEnabled ? (parseInt(localStorage.getItem('r34_min_duration'), 10) || 30) : 0;
            
            if (minDuration > 0) {
                this._showFullscreenLoader();
                video.style.opacity = '0';
                video.pause();
            }

            const isCustomControlsDisabled = localStorage.getItem('r34_custom_video_controls') === 'false';
            if (isCustomControlsDisabled) {
                video.controls = true;
            }

            video.onloadeddata = () => {
                if (minDuration > 0 && !isNaN(video.duration) && video.duration < minDuration) {
                    this._fullscreenNext(direction);
                    return;
                }
                this._hideFullscreenLoader();
                video.style.opacity = '1';
                if (!video.dataset.manuallyPaused) {
                    video.play().catch(() => {});
                }
            };

            video.onended = () => {
                if (autoVideoSlide && !g._autoSlidePausedByUser) {
                    this._fullscreenNext("down");
                }
            };

            // Раньше здесь вызывался window.initCustomVideoControls — такой
            // функции нигде в проекте не существует (нет ни одного места,
            // где она хоть раз присваивается), поэтому пульт управления для
            // видео в полноэкранном режиме не создавался вообще никогда.
            // Правильный способ — тот же класс VideoPlayer, что создаёт
            // пульт для видео в сетке галереи, просто с fullscreenMode: true.
            if (!isCustomControlsDisabled) {
                // Без onToggleInfo: в VideoPlayer любой клик мимо маленькой
                // центральной play/pause-зоны вызывает onToggleInfo (для
                // карточки в сетке это открывает теги под ней — уместно).
                // В полноэкранном режиме для тегов уже есть отдельная кнопка
                // и жест свайпа, так что тот же колбэк здесь просто открывал
                // панель тегов при обычном тапе/клике почти в любом месте
                // видео — баг, который поймал пользователь.
                new VideoPlayer(video, newSlide, {
                    showFullscreenBtn: false,
                    fullscreenMode: true,
                    post: post
                });
            }
        } else {
            // --- IMAGE ---
            const img = document.createElement('img');
            img.className = 'media-content';
            const hasSample = post.sample_url && post.sample_url !== post.file_url;
            
            const isSaveData = localStorage.getItem('r34_save_data') === 'true';
            let imgHdEnabled = localStorage.getItem('r34_image_hd_enabled') === 'true' || localStorage.getItem('r34_hd_enabled') === 'true';

            // У гифки sample_url — это статичный кадр в .jpg, который rule34
            // генерирует рядом с анимацией. Поэтому для gif всегда берём
            // file_url, чтобы анимация жила и в полноэкранном режиме. Экономия
            // трафика на gif не действует: пользователь должен видеть анимацию,
            // а не статичный кадр-превью.
            const isGif = /\.gif(\?|#|$)/i.test(post.file_url || '');

            if (isGif) {
                img.src = post.file_url || post.sample_url || post.preview_url;
            } else if (isSaveData) {
                img.src = post.preview_url || post.sample_url || post.file_url;
            } else {
                img.src = (hasSample && !imgHdEnabled) ? post.sample_url : (post.file_url || post.sample_url || post.preview_url);
            }
            
            img.alt = post.tags || '';
            img.style.width = '100%';
            img.style.height = '100dvh';
            img.style.objectFit = 'contain';

            newSlide.appendChild(img);

            const spinner = document.createElement('div');
            spinner.className = 'video-loading-spinner visible';
            newSlide.appendChild(spinner);
            
            if (img.complete) {
                spinner.classList.remove('visible');
            } else {
                img.onload = () => spinner.classList.remove('visible');
                img.onerror = () => spinner.classList.remove('visible');
            }

            const autoSlideEnabled = localStorage.getItem('r34_auto_slide') !== 'false';
            const autoSlideInterval = parseInt(localStorage.getItem('r34_auto_slide_interval'), 10) || 5;

            const photoBar = document.createElement('div');
            photoBar.className = autoSlideEnabled
                ? 'photo-controls-bar fullscreen'
                : 'photo-controls-bar fullscreen auto-slide-off';

            // Кнопка Play/Pause для слайдшоу
            const photoPlayBtn = document.createElement('button');
            photoPlayBtn.className = 'photo-bottom-play-btn';
            photoPlayBtn.setAttribute('aria-label', 'Пауза слайдшоу');
            photoPlayBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" fill="currentColor"/></svg>`;
            // Раньше у кнопки не было обработчика клика вообще — пауза/плей
            // слайд-шоу работали только с клавиатуры (пробел, см. обработчик
            // ниже в keydown). Кнопка выглядела рабочей, но ничего не делала.
            photoPlayBtn.onclick = (e) => {
                e.stopPropagation();
                if (!g._photoViewer) return;
                if (g._photoViewer.paused) {
                    g._photoViewer.resume();
                    g._autoSlidePausedByUser = false;
                    photoPlayBtn.setAttribute('aria-label', 'Пауза слайдшоу');
                    photoPlayBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" fill="currentColor"/></svg>`;
                } else {
                    g._photoViewer.pause();
                    g._autoSlidePausedByUser = true;
                    photoPlayBtn.setAttribute('aria-label', 'Продолжить слайдшоу');
                    photoPlayBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>`;
                }
            };

            const progress = document.createElement('input');
            progress.type = 'range';
            progress.className = 'photo-progress';
            progress.min = 0;
            progress.max = 10;
            progress.step = 0.01;
            progress.value = 0;
            progress.disabled = false;
            progress.setAttribute('aria-label', 'Прогресс показа фото');

            const timerLabel = document.createElement('span');
            timerLabel.className = 'photo-timer';
            timerLabel.textContent = '0:00 / 0:10';

            photoBar.appendChild(photoPlayBtn);
            photoBar.appendChild(progress);
            photoBar.appendChild(timerLabel);

            // Если есть HD версия, то встраиваем кнопку прямо в панель управления
            if (hasSample) {
                const hdBtn = document.createElement('button');
                hdBtn.className = 'fullscreen-hd-btn';
                
                const updateButtonState = () => {
                    if (imgHdEnabled) {
                        hdBtn.textContent = 'HD';
                        hdBtn.title = 'Качество: Оригинал (HD). Нажмите для переключения на SD';
                        hdBtn.setAttribute('aria-label', 'Качество HD, переключить на SD');
                        hdBtn.classList.add('loaded');
                    } else {
                        hdBtn.textContent = 'SD';
                        hdBtn.title = 'Качество: Сжатое (SD). Нажмите для переключения на HD';
                        hdBtn.setAttribute('aria-label', 'Качество SD, переключить на HD');
                        hdBtn.classList.remove('loaded');
                    }
                };
                
                updateButtonState();
                
                hdBtn.onclick = (e) => {
                    e.stopPropagation();
                    imgHdEnabled = !imgHdEnabled;
                    localStorage.setItem('r34_image_hd_enabled', imgHdEnabled ? 'true' : 'false');
                    localStorage.setItem('r34_hd_enabled', imgHdEnabled ? 'true' : 'false');
                    
                    if (imgHdEnabled) {
                        hdBtn.textContent = 'Загрузка...';
                        hdBtn.classList.add('loading');
                        hdBtn.disabled = true;
                        
                        const tempImg = new Image();
                        tempImg.src = post.file_url;
                        tempImg.onload = () => {
                            img.src = post.file_url;
                            hdBtn.disabled = false;
                            hdBtn.classList.remove('loading');
                            updateButtonState();
                        };
                        tempImg.onerror = () => {
                            imgHdEnabled = false;
                            localStorage.setItem('r34_image_hd_enabled', 'false');
                            localStorage.setItem('r34_hd_enabled', 'false');
                            hdBtn.textContent = 'Ошибка';
                            hdBtn.classList.remove('loading');
                            hdBtn.disabled = false;
                            updateButtonState();
                        };
                    } else {
                        img.src = post.sample_url || post.file_url || post.preview_url;
                        updateButtonState();
                    }
                };
                photoBar.appendChild(hdBtn);
            } else {
                const hdBtn = document.createElement('button');
                hdBtn.className = 'fullscreen-hd-btn loaded';
                hdBtn.textContent = 'HD';
                hdBtn.title = 'Качество: Оригинальное (HD)';
                hdBtn.setAttribute('aria-label', 'Качество оригинальное HD');
                hdBtn.style.cursor = 'default';
                hdBtn.onclick = (e) => e.stopPropagation();
                photoBar.appendChild(hdBtn);
            }

            newSlide.appendChild(photoBar);

            // Скрытие и показ пульта управления для фото во весь экран
            let controlsVisible = true;
            let userExplicitlyHidden = false;
            let hidePhotoTimeout = null;

            const showPhotoControls = () => {
                photoBar.classList.remove('hide-controls');
                const closeBtn = g.fullscreenContainer ? g.fullscreenContainer.querySelector('.fullscreen-close-btn') : null;
                const drawerOpen = Boolean(g.fullscreenContainer && g.fullscreenContainer.querySelector('.fullscreen-info-drawer.open'));
                if (closeBtn && !drawerOpen) {
                    closeBtn.style.opacity = '';
                    closeBtn.style.visibility = '';
                }
                controlsVisible = true;
                if (hidePhotoTimeout) clearTimeout(hidePhotoTimeout);
                // Auto hide after 3.5 seconds
                hidePhotoTimeout = setTimeout(() => {
                    hidePhotoControls();
                }, 3500);
            };

            const hidePhotoControls = () => {
                photoBar.classList.add('hide-controls');
                controlsVisible = false;
            };

            newSlide.addEventListener('click', (e) => {
                if (e.target.closest('.photo-controls-bar') || e.target.closest('.fullscreen-close-btn')) {
                    return;
                }
                e.stopPropagation();
                if (controlsVisible) {
                    userExplicitlyHidden = true;
                    hidePhotoControls();
                } else {
                    userExplicitlyHidden = false;
                    showPhotoControls();
                }
            });

            newSlide.addEventListener('mousemove', () => {
                if (userExplicitlyHidden) return;
                showPhotoControls();
            });

            // Запускаем таймер автоскрытия
            showPhotoControls();

            if (g._photoViewer) g._photoViewer.stop();
            g._photoViewer = new PhotoViewer(progress, timerLabel);

            if (autoSlideEnabled) {
                g._photoViewer.start(autoSlideInterval, () => this._fullscreenNext("down"));
            }
        }

        // Направление входа — та же логика, что уже используется в
        // _showFullscreenLoadingSlide/_showFullscreenEndSlide: новый слайд
        // въезжает с той стороны, откуда пролистали, старый уезжает в
        // противоположную. Если старого слайда нет (первое открытие) —
        // мягкое масштабирование+фейд вместо "въезда".
        if (oldSlide) {
            // Останавливаем видео старого слайда СРАЗУ, а не только когда он
            // физически удалится через 500мс — иначе на быстром листании
            // звук старого видео продолжает идти поверх нового, пока картинка
            // ещё не догрузилась (та самая "звук играет, картинка стоит").
            const oldVideos = oldSlide.querySelectorAll('video');
            oldVideos.forEach(v => {
                try {
                    v.pause();
                    v.src = '';
                    v.load();
                } catch (e) {
                    console.log('Error stopping old fullscreen video before transition:', e);
                }
            });

            let startTransform = 'translateY(100%)';
            let endOldTransform = 'translateY(-100%)';
            if (direction === 'up' || direction === 'prev') {
                startTransform = 'translateY(-100%)';
                endOldTransform = 'translateY(100%)';
            }
            newSlide.style.opacity = '0';
            newSlide.style.transform = startTransform;

            mediaWrapper.appendChild(newSlide);

            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    newSlide.style.opacity = '1';
                    newSlide.style.transform = 'translateY(0)';
                    oldSlide.style.opacity = '0';
                    oldSlide.style.transform = endOldTransform;
                });
            });

            setTimeout(() => {
                if (oldSlide.parentNode) oldSlide.parentNode.removeChild(oldSlide);
                g._fullscreenTransitioning = false;
            }, 500);
        } else {
            newSlide.style.opacity = '0';
            newSlide.style.transform = 'scale(0.95)';

            mediaWrapper.appendChild(newSlide);

            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    newSlide.style.opacity = '1';
                    newSlide.style.transform = 'scale(1)';
                });
            });

            setTimeout(() => { g._fullscreenTransitioning = false; }, 500);
        }

        this._updateFullscreenInfoDrawer(post);
        this._syncFullscreenNavState();
    }

    _syncFullscreenNavState() {
        const g = this.gallery;
        if (!g.fullscreenContainer) return;
        const prevBtn = g.fullscreenContainer.querySelector('.fullscreen-nav-btn--prev');
        const nextBtn = g.fullscreenContainer.querySelector('.fullscreen-nav-btn--next');
        const postsList = g._activeFullscreenPosts || (g.isFavoritesActive ? g.favoritesPosts : g.currentPosts) || [];
        const isAtStart = g.fullscreenIdx == null || g.fullscreenIdx <= 0;
        const isFiniteList = !!g.isFavoritesActive;
        const isAtEnd = (window.reachedEnd || isFiniteList) && g.fullscreenIdx >= postsList.length - 1;
        if (prevBtn) prevBtn.disabled = isAtStart;
        if (nextBtn) nextBtn.disabled = Boolean(isAtEnd);
    }

    _updateFullscreenInfoDrawer(post) {
        const g = this.gallery;
        if (!g.fullscreenContainer || !post) return;
        const drawerBody = g.fullscreenContainer.querySelector('.fullscreen-info-body');
        if (!drawerBody) return;

        drawerBody.innerHTML = '';

        const extraInfo = g.createExtraInfo(post, g.fullscreenIdx);
        extraInfo.hidden = false;

        const mediaMeta = extraInfo.querySelector('.media-meta');
        if (mediaMeta) {
            const metaCard = document.createElement('div');
            metaCard.className = 'fullscreen-meta-card';
            metaCard.appendChild(mediaMeta);
            drawerBody.appendChild(metaCard);
        }

        const sourceBlock = g.createSourceBlock(post);
        sourceBlock.hidden = false;
        drawerBody.appendChild(sourceBlock);

        drawerBody.appendChild(extraInfo);

        if (extraInfo.dataset.categorized !== "1") {
            g.categorizeTagsForCard(extraInfo, g.fullscreenIdx).catch(() => {});
        }
    }

    _toggleFullscreenInfoDrawer() {
        const g = this.gallery;
        if (!g.fullscreenContainer) return;
        const drawer = g.fullscreenContainer.querySelector('.fullscreen-info-drawer');
        if (!drawer) return;
        const isOpen = drawer.classList.contains('open');
        if (isOpen) {
            this._closeFullscreenInfoDrawer();
        } else {
            this._openFullscreenInfoDrawer();
        }
    }

    _openFullscreenInfoDrawer() {
        const g = this.gallery;
        if (!g.fullscreenContainer) return;
        const drawer = g.fullscreenContainer.querySelector('.fullscreen-info-drawer');
        const backdrop = g.fullscreenContainer.querySelector('.fullscreen-info-backdrop');
        const infoBtn = g.fullscreenContainer.querySelector('.fullscreen-info-toggle-btn');
        if (!drawer) return;

        drawer.classList.add('open');
        drawer.setAttribute('aria-hidden', 'false');
        drawer.style.transition = 'transform 0.32s cubic-bezier(0.16, 1, 0.3, 1)';
        drawer.style.transform = 'translate3d(0, 0, 0)';

        if (backdrop) {
            backdrop.style.transition = '';
            backdrop.classList.add('visible');
            backdrop.style.opacity = '';
            backdrop.style.pointerEvents = '';
        }
        if (infoBtn) {
            infoBtn.classList.add('active');
            infoBtn.setAttribute('aria-expanded', 'true');
        }
        const drawerCloseBtn = drawer.querySelector('.fullscreen-info-close');
        if (drawerCloseBtn && typeof drawerCloseBtn.focus === 'function') {
            requestAnimationFrame(() => {
                try { drawerCloseBtn.focus({ preventScroll: true }); } catch (err) {}
            });
        }
    }

    _closeFullscreenInfoDrawer() {
        const g = this.gallery;
        if (!g.fullscreenContainer) return;
        const drawer = g.fullscreenContainer.querySelector('.fullscreen-info-drawer');
        const backdrop = g.fullscreenContainer.querySelector('.fullscreen-info-backdrop');
        const infoBtn = g.fullscreenContainer.querySelector('.fullscreen-info-toggle-btn');
        if (!drawer) return;

        drawer.classList.remove('open');
        drawer.setAttribute('aria-hidden', 'true');
        drawer.style.transition = 'transform 0.28s cubic-bezier(0.16, 1, 0.3, 1)';
        drawer.style.transform = 'translate3d(100%, 0, 0)';

        if (backdrop) {
            backdrop.style.transition = '';
            backdrop.classList.remove('visible');
            backdrop.style.opacity = '';
            backdrop.style.pointerEvents = '';
        }
        if (infoBtn) {
            infoBtn.classList.remove('active');
            infoBtn.setAttribute('aria-expanded', 'false');
            if (typeof infoBtn.focus === 'function') {
                requestAnimationFrame(() => {
                    try { infoBtn.focus({ preventScroll: true }); } catch (err) {}
                });
            }
        }
    }

    _stopPhotoTimer() {
        const g = this.gallery;
        if (g._photoViewer) g._photoViewer.stop();
        g._photoViewer = null;
    }

    _createDragPreviewSlide(post, position = 'next') {
        if (!post) return null;
        const slide = document.createElement('div');
        slide.className = `media-slide drag-preview-slide drag-preview-${position}`;
        slide.style.cssText = `
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            height: 100dvh;
            display: flex;
            align-items: center;
            justify-content: center;
            background: none;
            z-index: 1;
            pointer-events: none;
            will-change: transform, opacity;
        `;

        const isVideo = ['mp4','webm','mov'].includes((post.file_url?.split('.').pop() || '').toLowerCase());
        const previewUrl = post.preview_url || post.sample_url || post.file_url;

        const img = document.createElement('img');
        img.className = 'media-content';
        img.decoding = 'async';
        img.src = previewUrl;
        img.style.cssText = `
            width: 100%;
            height: 100dvh;
            max-width: 100%;
            max-height: 100dvh;
            object-fit: contain;
            display: block;
            margin: 0 auto;
        `;
        slide.appendChild(img);

        if (isVideo) {
            const playBadge = document.createElement('div');
            playBadge.style.cssText = `
                position: absolute;
                width: 48px;
                height: 48px;
                border-radius: 50%;
                background: rgba(0, 0, 0, 0.5);
                backdrop-filter: blur(8px);
                border: 1px solid rgba(255, 255, 255, 0.2);
                display: flex;
                align-items: center;
                justify-content: center;
                color: #fff;
            `;
            playBadge.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>`;
            slide.appendChild(playBadge);
        }

        return slide;
    }

    _bindFullscreenHandlers() {
        const g = this.gallery;
        // Единая конечная машина сенсорных жестов полноэкранного режима:
        // 'idle' | 'pending' | 'drawer' | 'exit' | 'slide' | 'scroll'
        const gesture = {
            state: 'idle',
            startX: 0,
            startY: 0,
            lastX: 0,
            lastY: 0,
            lastTime: 0,
            dragX: 0,
            dragY: 0,
            vx: 0,
            vy: 0,
            startedInsideDrawer: false,
            drawerOpenAtStart: false,
            drawerWidth: 400,
            drawerEl: null,
            backdropEl: null,
            activeSlideEl: null,
            previewNextSlide: null,
            previewPrevSlide: null,
            settleTimer: null
        };

        const getActiveSlide = () => {
            if (!g.fullscreenContainer) return null;
            const mediaWrapper = g.fullscreenContainer.querySelector('.fullscreen-media-wrapper');
            if (!mediaWrapper) return null;
            return mediaWrapper.querySelector('.media-slide:not(.drag-preview-slide), .fullscreen-slide:not(.drag-preview-slide)');
        };

        const cleanupDragPreviews = () => {
            if (gesture.previewNextSlide && gesture.previewNextSlide.parentNode) {
                gesture.previewNextSlide.parentNode.removeChild(gesture.previewNextSlide);
            }
            if (gesture.previewPrevSlide && gesture.previewPrevSlide.parentNode) {
                gesture.previewPrevSlide.parentNode.removeChild(gesture.previewPrevSlide);
            }
            gesture.previewNextSlide = null;
            gesture.previewPrevSlide = null;
        };

        const clearGestureSession = () => {
            gesture.state = 'idle';
            gesture.dragX = 0;
            gesture.dragY = 0;
            gesture.vx = 0;
            gesture.vy = 0;
            gesture.startedInsideDrawer = false;
            gesture.drawerEl = null;
            gesture.backdropEl = null;
            gesture.activeSlideEl = null;
        };

        const snapBackActiveSlide = (slide) => {
            const screenHeight = window.innerHeight || 800;
            if (slide) {
                slide.style.transition = 'transform 0.25s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.25s cubic-bezier(0.16, 1, 0.3, 1)';
                slide.style.transform = 'translate3d(0, 0, 0) scale(1)';
                slide.style.opacity = '1';
            }
            if (gesture.previewNextSlide) {
                gesture.previewNextSlide.style.transition = 'transform 0.25s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.25s cubic-bezier(0.16, 1, 0.3, 1)';
                gesture.previewNextSlide.style.transform = `translate3d(0, ${screenHeight}px, 0) scale(0.92)`;
                gesture.previewNextSlide.style.opacity = '0';
            }
            if (gesture.previewPrevSlide) {
                gesture.previewPrevSlide.style.transition = 'transform 0.25s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.25s cubic-bezier(0.16, 1, 0.3, 1)';
                gesture.previewPrevSlide.style.transform = `translate3d(0, ${-screenHeight}px, 0) scale(0.92)`;
                gesture.previewPrevSlide.style.opacity = '0';
            }
            if (gesture.settleTimer) clearTimeout(gesture.settleTimer);
            gesture.settleTimer = setTimeout(() => {
                gesture.settleTimer = null;
                cleanupDragPreviews();
                if (slide) slide.style.transition = '';
            }, 260);
        };

        const abortActiveDrag = () => {
            if (gesture.state === 'drawer' && gesture.drawerEl) {
                if (gesture.drawerOpenAtStart) {
                    this._openFullscreenInfoDrawer();
                } else {
                    this._closeFullscreenInfoDrawer();
                }
            } else if (gesture.state === 'exit' || gesture.state === 'slide') {
                snapBackActiveSlide(gesture.activeSlideEl || getActiveSlide());
            } else {
                cleanupDragPreviews();
            }
            clearGestureSession();
        };

        const isInteractiveTouchTarget = (target) => Boolean(
            target.closest(
                'input[type="range"], button, a[href], .fullscreen-close-btn, .fullscreen-info-toggle-btn, ' +
                '.fullscreen-info-close, .fullscreen-download-btn, .fullscreen-vr-btn, .fullscreen-nav-btn, ' +
                '.video-bottom-volume, .photo-controls-bar, .gallery-video-controls-wrapper, ' +
                '.media-tag, .media-tags-toggle-btn, .r34-source-btn, .like-btn'
            )
        );

        const touchStart = (e) => {
            if (g._fullscreenTransitioning) return;
            if (!e.touches || e.touches.length !== 1) {
                if (gesture.state !== 'idle') abortActiveDrag();
                return;
            }
            // Не перехватываем панорамирование при активном браузерном pinch-зуме
            if (window.visualViewport && window.visualViewport.scale > 1.05) {
                return;
            }
            if (isInteractiveTouchTarget(e.target)) {
                return;
            }

            if (gesture.settleTimer) {
                clearTimeout(gesture.settleTimer);
                gesture.settleTimer = null;
            }

            const t = e.touches[0];
            const now = performance.now();
            gesture.state = 'pending';
            gesture.startX = t.clientX;
            gesture.startY = t.clientY;
            gesture.lastX = t.clientX;
            gesture.lastY = t.clientY;
            gesture.lastTime = now;
            gesture.dragX = 0;
            gesture.dragY = 0;
            gesture.vx = 0;
            gesture.vy = 0;
            gesture.startedInsideDrawer = Boolean(e.target.closest('.fullscreen-info-drawer'));
            gesture.activeSlideEl = getActiveSlide();
            cleanupDragPreviews();

            gesture.drawerEl = g.fullscreenContainer ? g.fullscreenContainer.querySelector('.fullscreen-info-drawer') : null;
            gesture.backdropEl = g.fullscreenContainer ? g.fullscreenContainer.querySelector('.fullscreen-info-backdrop') : null;
            gesture.drawerOpenAtStart = gesture.drawerEl ? gesture.drawerEl.classList.contains('open') : false;
            gesture.drawerWidth = gesture.drawerEl ? (gesture.drawerEl.offsetWidth || 380) : 380;
        };

        const touchMove = (e) => {
            if (gesture.state === 'idle' || gesture.state === 'scroll' || g._fullscreenTransitioning) return;
            if (!e.touches || e.touches.length !== 1) {
                abortActiveDrag();
                return;
            }

            const t = e.touches[0];
            const now = performance.now();
            const dt = now - gesture.lastTime;
            if (dt > 0 && dt < 90) {
                const instVx = (t.clientX - gesture.lastX) / dt;
                const instVy = (t.clientY - gesture.lastY) / dt;
                gesture.vx = gesture.vx * 0.4 + instVx * 0.6;
                gesture.vy = gesture.vy * 0.4 + instVy * 0.6;
            } else if (dt >= 90) {
                gesture.vx = 0;
                gesture.vy = 0;
            }
            gesture.lastX = t.clientX;
            gesture.lastY = t.clientY;
            gesture.lastTime = now;

            const diffX = t.clientX - gesture.startX;
            const diffY = t.clientY - gesture.startY;
            const absX = Math.abs(diffX);
            const absY = Math.abs(diffY);

            // Единоразовая блокировка оси после мёртвой зоны 10px
            if (gesture.state === 'pending') {
                if (Math.hypot(diffX, diffY) < 10) return;

                if (gesture.drawerOpenAtStart && gesture.startedInsideDrawer) {
                    if (diffX > 0 && absX > absY * 1.25) {
                        gesture.state = 'drawer';
                    } else {
                        gesture.state = 'scroll';
                        return;
                    }
                } else if (absX > absY * 1.2) {
                    if ((!gesture.drawerOpenAtStart && diffX < 0) || (gesture.drawerOpenAtStart && diffX > 0)) {
                        gesture.state = 'drawer';
                    } else if (!gesture.drawerOpenAtStart && diffX > 0 && !gesture.startedInsideDrawer) {
                        gesture.state = 'exit';
                    } else {
                        gesture.state = 'scroll';
                        return;
                    }
                } else if (gesture.drawerOpenAtStart) {
                    gesture.state = 'scroll';
                    return;
                } else {
                    gesture.state = 'slide';
                }
            }

            if (gesture.state === 'exit' && gesture.activeSlideEl) {
                gesture.dragX = Math.max(0, diffX);
                if (e.cancelable) e.preventDefault();
                const progress = Math.min(gesture.dragX / 360, 1);
                gesture.activeSlideEl.style.transition = 'none';
                gesture.activeSlideEl.style.transform = `translate3d(${gesture.dragX * 0.72}px, 0, 0) scale(${1 - progress * 0.1})`;
                gesture.activeSlideEl.style.opacity = `${Math.max(0.4, 1 - progress * 0.55)}`;
                return;
            }

            if (gesture.state === 'drawer' && gesture.drawerEl) {
                gesture.dragX = diffX;
                if (e.cancelable) e.preventDefault();

                gesture.drawerEl.style.transition = 'none';
                if (gesture.backdropEl) gesture.backdropEl.style.transition = 'none';

                if (!gesture.drawerOpenAtStart) {
                    const clampedPull = Math.max(0, Math.min(gesture.drawerWidth, -diffX));
                    const translateX = gesture.drawerWidth - clampedPull;
                    const progress = clampedPull / gesture.drawerWidth;
                    gesture.drawerEl.style.transform = `translate3d(${translateX}px, 0, 0)`;
                    if (gesture.backdropEl) {
                        gesture.backdropEl.style.opacity = `${progress}`;
                        gesture.backdropEl.style.pointerEvents = progress > 0.1 ? 'auto' : 'none';
                    }
                } else {
                    const clampedPush = Math.min(gesture.drawerWidth, Math.max(0, diffX));
                    const progress = 1 - (clampedPush / gesture.drawerWidth);
                    gesture.drawerEl.style.transform = `translate3d(${clampedPush}px, 0, 0)`;
                    if (gesture.backdropEl) {
                        gesture.backdropEl.style.opacity = `${Math.max(0, progress)}`;
                    }
                }
                return;
            }

            if (gesture.state === 'slide') {
                gesture.dragY = diffY;
                if (e.cancelable) e.preventDefault();

                const screenHeight = window.innerHeight || 800;
                const mediaWrapper = g.fullscreenContainer ? g.fullscreenContainer.querySelector('.fullscreen-media-wrapper') : null;
                const postsList = g._activeFullscreenPosts || (g.isFavoritesActive ? g.favoritesPosts : g.currentPosts);
                const lowPower = document.body.classList.contains('r34-low-power-mode');

                if (!lowPower && mediaWrapper && postsList && !gesture.previewNextSlide && !gesture.previewPrevSlide) {
                    let nextIdx = g.fullscreenIdx + 1;
                    while (nextIdx < postsList.length && g._isPostFiltered(postsList[nextIdx])) {
                        nextIdx++;
                    }
                    if (nextIdx < postsList.length) {
                        gesture.previewNextSlide = this._createDragPreviewSlide(postsList[nextIdx], 'next');
                        if (gesture.previewNextSlide) {
                            gesture.previewNextSlide.style.transform = `translate3d(0, ${screenHeight}px, 0)`;
                            mediaWrapper.appendChild(gesture.previewNextSlide);
                        }
                    }

                    let prevIdx = g.fullscreenIdx - 1;
                    while (prevIdx >= 0 && g._isPostFiltered(postsList[prevIdx])) {
                        prevIdx--;
                    }
                    if (prevIdx >= 0) {
                        gesture.previewPrevSlide = this._createDragPreviewSlide(postsList[prevIdx], 'prev');
                        if (gesture.previewPrevSlide) {
                            gesture.previewPrevSlide.style.transform = `translate3d(0, ${-screenHeight}px, 0)`;
                            mediaWrapper.appendChild(gesture.previewPrevSlide);
                        }
                    }
                }

                if (gesture.activeSlideEl) {
                    gesture.activeSlideEl.style.transition = 'none';
                    let translateY = diffY;
                    const isAtTop = g.fullscreenIdx <= 0;
                    const isAtBottom = postsList && g.fullscreenIdx >= postsList.length - 1 && window.reachedEnd;
                    if ((isAtTop && diffY > 0) || (isAtBottom && diffY < 0)) {
                        translateY = diffY * 0.35;
                    }

                    const dragProgress = Math.min(Math.abs(translateY) / screenHeight, 0.6);
                    const scale = 1 - dragProgress * 0.08;
                    const opacity = 1 - dragProgress * 0.2;

                    gesture.activeSlideEl.style.transform = `translate3d(0, ${translateY}px, 0) scale(${scale})`;
                    gesture.activeSlideEl.style.opacity = `${opacity}`;

                    if (gesture.previewNextSlide) {
                        gesture.previewNextSlide.style.transition = 'none';
                        const nextY = screenHeight + translateY;
                        const nextProgress = Math.max(0, -translateY / screenHeight);
                        const nextScale = 0.92 + nextProgress * 0.08;
                        const nextOpacity = 0.4 + nextProgress * 0.6;
                        gesture.previewNextSlide.style.transform = `translate3d(0, ${nextY}px, 0) scale(${Math.min(1, nextScale)})`;
                        gesture.previewNextSlide.style.opacity = `${Math.min(1, nextOpacity)}`;
                    }

                    if (gesture.previewPrevSlide) {
                        gesture.previewPrevSlide.style.transition = 'none';
                        const prevY = -screenHeight + translateY;
                        const prevProgress = Math.max(0, translateY / screenHeight);
                        const prevScale = 0.92 + prevProgress * 0.08;
                        const prevOpacity = 0.4 + prevProgress * 0.6;
                        gesture.previewPrevSlide.style.transform = `translate3d(0, ${prevY}px, 0) scale(${Math.min(1, prevScale)})`;
                        gesture.previewPrevSlide.style.opacity = `${Math.min(1, prevOpacity)}`;
                    }
                }
            }
        };

        const touchEnd = () => {
            if (gesture.state === 'idle') return;
            const currentState = gesture.state;

            if (currentState === 'exit') {
                const slide = gesture.activeSlideEl || getActiveSlide();
                const exitThreshold = Math.min(110, (window.innerWidth || 375) * 0.26);
                const shouldExit = gesture.dragX >= exitThreshold || (gesture.vx >= 0.45 && gesture.dragX >= 36);
                if (shouldExit) {
                    this._exitFullscreen();
                } else {
                    snapBackActiveSlide(slide);
                }
                clearGestureSession();
                return;
            }

            if (currentState === 'drawer' && gesture.drawerEl) {
                const diffX = gesture.dragX;
                const threshold = Math.min(60, gesture.drawerWidth * 0.2);

                if (!gesture.drawerOpenAtStart) {
                    if (diffX <= -threshold || (gesture.vx <= -0.4 && diffX <= -24)) {
                        this._openFullscreenInfoDrawer();
                    } else {
                        this._closeFullscreenInfoDrawer();
                    }
                } else {
                    if (diffX >= threshold || (gesture.vx >= 0.4 && diffX >= 24)) {
                        this._closeFullscreenInfoDrawer();
                    } else {
                        this._openFullscreenInfoDrawer();
                    }
                }
                clearGestureSession();
                return;
            }

            if (currentState === 'slide') {
                const diffY = gesture.dragY;
                const screenHeight = window.innerHeight || 800;
                const threshold = Math.min(70, screenHeight * 0.10);
                const slide = gesture.activeSlideEl || getActiveSlide();
                const shouldSwitch = (Math.abs(diffY) >= threshold || (Math.abs(gesture.vy) >= 0.45 && Math.abs(diffY) >= 24)) && !g._fullscreenTransitioning;

                if (shouldSwitch) {
                    g._autoSlidePausedByUser = false;
                    cleanupDragPreviews();
                    if (diffY < 0) {
                        this._fullscreenNext("down");
                    } else {
                        this._fullscreenPrev("up");
                    }
                } else {
                    snapBackActiveSlide(slide);
                }
            } else {
                cleanupDragPreviews();
            }

            clearGestureSession();
        };

        const touchCancel = () => {
            if (gesture.state === 'idle') return;
            abortActiveDrag();
        };

        const keyHandler = (e) => {
            if (window.safeScreen && window.safeScreen.isActive) return;
            if (!g.fullscreenContainer) return;
            // Поверх полноэкранного просмотра может быть открыт VR-оверлей —
            // тогда клавиши принадлежат ему. Этот обработчик висит на window
            // в capture-фазе, то есть срабатывает раньше любого обработчика
            // на document, и без явной проверки Esc закрывал бы полноэкранный
            // просмотр из-под VR, оставляя сам VR висеть на экране.
            if (document.querySelector('.vr-overlay')) return;
            const isShiftEsc = e.shiftKey && e.key === 'Escape';
            const isCtrlShiftS = e.ctrlKey && e.shiftKey && (e.key === 's' || e.key === 'S' || e.key === 'ы' || e.key === 'Ы');
            const isAltS = e.altKey && (e.key === 's' || e.key === 'S' || e.key === 'ы' || e.key === 'Ы');
            if (isShiftEsc || isCtrlShiftS || isAltS) {
                return;
            }

            if (e.key === 'Tab') {
                const drawer = g.fullscreenContainer.querySelector('.fullscreen-info-drawer');
                const focusScope = (drawer && drawer.classList.contains('open')) ? drawer : g.fullscreenContainer;
                const focusables = Array.from(focusScope.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter(el => {
                    const st = window.getComputedStyle(el);
                    return st.display !== 'none' && st.visibility !== 'hidden' && el.getClientRects().length > 0;
                });
                if (focusables.length > 0) {
                    const first = focusables[0];
                    const last = focusables[focusables.length - 1];
                    if (!focusScope.contains(document.activeElement)) {
                        e.preventDefault();
                        (e.shiftKey ? last : first).focus({ preventScroll: true });
                    } else if (e.shiftKey && document.activeElement === first) {
                        e.preventDefault();
                        last.focus({ preventScroll: true });
                    } else if (!e.shiftKey && document.activeElement === last) {
                        e.preventDefault();
                        first.focus({ preventScroll: true });
                    }
                }
                return;
            }

            if (['Escape', 'ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 
                'd', 'D', 'a', 'A', 's', 'S', 'w', 'W', ' '].includes(e.key)) {
                e.preventDefault();
                e.stopPropagation();
            }
            if (e.key === 'Escape' && !e.shiftKey) {
                const drawer = g.fullscreenContainer ? g.fullscreenContainer.querySelector('.fullscreen-info-drawer') : null;
                if (drawer && drawer.classList.contains('open')) {
                    this._closeFullscreenInfoDrawer();
                } else {
                    this._exitFullscreen();
                }
            } else if (e.key.toLowerCase() === 'i' || e.key.toLowerCase() === 'ш') {
                this._toggleFullscreenInfoDrawer();
            } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') {
                g._autoSlidePausedByUser = false;
                this._fullscreenNext();
            } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') {
                g._autoSlidePausedByUser = false;
                this._fullscreenPrev();
            } else if (e.key === 'ArrowDown' || e.key.toLowerCase() === 's') {
                g._autoSlidePausedByUser = false;
                this._fullscreenNext('down');
            } else if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') {
                g._autoSlidePausedByUser = false;
                this._fullscreenPrev('up');
            } else if (e.key === ' ') {
                if (g._photoViewer && localStorage.getItem('r34_auto_slide') !== 'false') {
                    const photoPlayBtn = g.fullscreenContainer ? g.fullscreenContainer.querySelector('.photo-bottom-play-btn') : null;
                    if (g._photoViewer.paused) {
                        g._photoViewer.resume();
                        g._autoSlidePausedByUser = false;
                        if (photoPlayBtn) {
                            photoPlayBtn.setAttribute('aria-label', 'Пауза слайдшоу');
                            photoPlayBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" fill="currentColor"/></svg>`;
                        }
                    } else {
                        g._photoViewer.pause();
                        g._autoSlidePausedByUser = true;
                        if (photoPlayBtn) {
                            photoPlayBtn.setAttribute('aria-label', 'Продолжить слайдшоу');
                            photoPlayBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>`;
                        }
                    }
                } else if (g.fullscreenContainer) {
                    const currentSlide = this._getCurrentFullscreenSlide();
                    const video = currentSlide?.querySelector('video');
                    if (video) {
                        if (video.paused) {
                            video.dataset.manuallyPaused = "false";
                            video.play().catch(() => {});
                        } else {
                            video.dataset.manuallyPaused = "true";
                            video.pause();
                        }
                    }
                }
            }
        };

        const fsHandler = () => {
            if (!document.fullscreenElement) {
                this._cleanupFullscreen();
            }
        };

        let lastWheelTime = 0;
        const wheelHandler = (e) => {
            if (!g.fullscreenContainer) return;
            // Колесо мыши над открытой панелью информации должно прокручивать
            // её содержимое, а не переключать слайды
            if (e.target.closest('.fullscreen-info-drawer')) {
                return;
            }
            e.preventDefault();
            e.stopPropagation();

            const now = Date.now();
            if (now - lastWheelTime < 800) return;

            const threshold = 35;
            if (Math.abs(e.deltaY) < threshold) return;

            if (e.deltaY > 0) {
                lastWheelTime = now;
                g._autoSlidePausedByUser = false;
                this._fullscreenNext("down");
            } else {
                lastWheelTime = now;
                g._autoSlidePausedByUser = false;
                this._fullscreenPrev("up");
            }
        };

        const touchOpts = { passive: false };
        g.fullscreenContainer.addEventListener('touchstart', touchStart, touchOpts);
        g.fullscreenContainer.addEventListener('touchmove', touchMove, touchOpts);
        g.fullscreenContainer.addEventListener('touchend', touchEnd, touchOpts);
        g.fullscreenContainer.addEventListener('touchcancel', touchCancel, touchOpts);
        window.addEventListener('keydown', keyHandler, true);
        document.addEventListener('fullscreenchange', fsHandler);
        g.fullscreenContainer.addEventListener('wheel', wheelHandler, { passive: false });

        g._fullscreenHandlers = {
            touchStart,
            touchMove,
            touchEnd,
            touchCancel,
            keyHandler,
            fsHandler,
            wheel: wheelHandler
        };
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
        const g = this.gallery;
        if (!g.fullscreenContainer) return;
        const mediaWrapper = g.fullscreenContainer.querySelector('.fullscreen-media-wrapper');
        if (!mediaWrapper) return;

        if (g._fullscreenLoadingSlide) return;

        const oldSlide = mediaWrapper.querySelector('.fullscreen-slide, .media-slide');
        
        const loadingSlide = document.createElement('div');
        loadingSlide.className = 'fullscreen-slide fullscreen-loading-slide';
        
        loadingSlide.innerHTML = `
            <div class="fs-loading-content">
                <div class="fs-spinner"></div>
                <div class="fs-loading-title">Идёт загрузка постов...</div>
                <div class="fs-loading-subtitle">Пожалуйста, подождите</div>
            </div>
        `;

        mediaWrapper.appendChild(loadingSlide);
        g._fullscreenLoadingSlide = loadingSlide;

        let startTransform = 'translateY(100%)';
        let endOldTransform = 'translateY(-100%)';
        if (direction === 'up' || direction === 'prev') {
            startTransform = 'translateY(-100%)';
            endOldTransform = 'translateY(100%)';
        }

        if (!oldSlide) {
            loadingSlide.style.opacity = '0';
            loadingSlide.style.transform = 'scale(0.95)';
            requestAnimationFrame(() => requestAnimationFrame(() => {
                loadingSlide.style.opacity = '1';
                loadingSlide.style.transform = 'scale(1)';
            }));
        } else {
            loadingSlide.style.opacity = '0';
            loadingSlide.style.transform = startTransform;

            const oldVideos = oldSlide.querySelectorAll('video');
            oldVideos.forEach(v => {
                try {
                    v.pause();
                    v.src = "";
                    v.load();
                } catch (e) {
                    console.log('Error cleaning up video before slide load transition:', e);
                }
            });

            requestAnimationFrame(() => requestAnimationFrame(() => {
                loadingSlide.style.opacity = '1';
                loadingSlide.style.transform = 'translateY(0)';
                
                oldSlide.style.opacity = '0';
                oldSlide.style.transform = endOldTransform;
                
                setTimeout(() => {
                    if (oldSlide && oldSlide.parentNode) {
                        oldSlide.parentNode.removeChild(oldSlide);
                    }
                }, 600);
            }));
        }
    }

    _hideFullscreenLoadingSlide() {
        const g = this.gallery;
        if (g._fullscreenLoadingSlide && g._fullscreenLoadingSlide.parentNode) {
            const slide = g._fullscreenLoadingSlide;
            slide.parentNode.removeChild(slide);
        }
        g._fullscreenLoadingSlide = null;
    }

    _showFullscreenEndSlide(direction = "down") {
        const g = this.gallery;
        if (!g.fullscreenContainer) return;
        const mediaWrapper = g.fullscreenContainer.querySelector('.fullscreen-media-wrapper');
        if (!mediaWrapper) return;

        if (g._fullscreenEndSlide) return;

        const oldSlide = mediaWrapper.querySelector('.fullscreen-slide, .media-slide');
        
        const endSlide = document.createElement('div');
        endSlide.className = 'fullscreen-slide fullscreen-end-slide';
        
        endSlide.innerHTML = `
            <div class="fs-end-content">
                <div class="fs-end-icon-box">
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                </div>
                <div class="fs-end-title">Вы дошли до конца</div>
                <div class="fs-end-subtitle">Больше постов по данному запросу не найдено</div>
            </div>
        `;

        mediaWrapper.appendChild(endSlide);
        g._fullscreenEndSlide = endSlide;

        let startTransform = 'translateY(100%)';
        let endOldTransform = 'translateY(-100%)';
        if (direction === 'up' || direction === 'prev') {
            startTransform = 'translateY(-100%)';
            endOldTransform = 'translateY(100%)';
        }

        if (!oldSlide) {
            endSlide.style.opacity = '0';
            endSlide.style.transform = 'scale(0.95)';
            requestAnimationFrame(() => requestAnimationFrame(() => {
                endSlide.style.opacity = '1';
                endSlide.style.transform = 'scale(1)';
            }));
        } else {
            endSlide.style.opacity = '0';
            endSlide.style.transform = startTransform;

            requestAnimationFrame(() => requestAnimationFrame(() => {
                endSlide.style.opacity = '1';
                endSlide.style.transform = 'translateY(0)';
                
                oldSlide.style.opacity = '0';
                oldSlide.style.transform = endOldTransform;
                
                setTimeout(() => {
                    if (oldSlide && oldSlide.parentNode) {
                        oldSlide.parentNode.removeChild(oldSlide);
                    }
                }, 600);
            }));
        }
    }

    _hideFullscreenEndSlide() {
        const g = this.gallery;
        if (g._fullscreenEndSlide && g._fullscreenEndSlide.parentNode) {
            const slide = g._fullscreenEndSlide;
            slide.parentNode.removeChild(slide);
        }
        g._fullscreenEndSlide = null;
    }

    _showFullscreenLoader() {
        const g = this.gallery;
        if (!g.fullscreenContainer) return;
        let loader = g.fullscreenContainer.querySelector('.fullscreen-loader');
        if (!loader) {
            loader = document.createElement('div');
            loader.className = 'fullscreen-loader';
            loader.innerHTML = `
                <div class="fullscreen-loader-spinner"></div>
            `;
            if (g.fullscreenContainer) g.fullscreenContainer.appendChild(loader);
        }
        loader.style.display = 'flex';
    }

    _hideFullscreenLoader() {
        const g = this.gallery;
        if (!g.fullscreenContainer) return;
        const loader = g.fullscreenContainer.querySelector('.fullscreen-loader');
        if (loader) {
            loader.style.display = 'none';
        }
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

        if (g.onLoadMore && !isFiniteList && !window.reachedEnd && (postsList.length - nextIdx < 8)) {
            g.onLoadMore();
        }

        if (nextIdx >= postsList.length) {
            if (window.reachedEnd || isFiniteList) {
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

    // Во время перехода между слайдами старый ещё ~500мс остаётся в DOM
    // (уезжает с анимацией), поэтому обычный querySelector('video') / '.media-slide'
    // может попасть на старый, уже неактуальный слайд. Новый слайд всегда
    // добавляется последним — эта функция возвращает именно его.
    _getCurrentFullscreenSlide() {
        const g = this.gallery;
        if (!g.fullscreenContainer) return null;
        const mediaWrapper = g.fullscreenContainer.querySelector('.fullscreen-media-wrapper');
        if (!mediaWrapper) return null;
        const slides = mediaWrapper.querySelectorAll('.media-slide, .fullscreen-slide');
        return slides[slides.length - 1] || null;
    }

    // Открывает панорамный (VR) просмотр для поста, который сейчас на экране.
    // Модуль и three.js подгружаются только здесь — при выключенной настройке
    // за них вообще ничего не платится.
    async _openVrForCurrentPost() {
        const g = this.gallery;
        const postsList = g._activeFullscreenPosts || (g.isFavoritesActive ? g.favoritesPosts : g.currentPosts);
        const post = postsList && g.fullscreenIdx != null ? postsList[g.fullscreenIdx] : null;
        if (!post) return;

        // Под VR-оверлеем не должно продолжать играть исходное видео и
        // тикать слайд-шоу: иначе получаем двойной звук и перелистывание
        // «вслепую», пока пользователь смотрит панораму.
        const slide = this._getCurrentFullscreenSlide();
        const underlyingVideo = slide ? slide.querySelector('video') : null;
        const wasPlaying = underlyingVideo && !underlyingVideo.paused;
        if (underlyingVideo) underlyingVideo.pause();
        if (g._photoViewer && !g._photoViewer.paused) {
            g._photoViewer.pause();
            g._vrPausedPhotoViewer = true;
        }

        try {
            const { VRViewer } = await import('./vrViewer.js');
            await VRViewer.open(post, {
                projection: localStorage.getItem('r34_vr_projection') || '360',
                stereo: localStorage.getItem('r34_vr_stereo') || 'mono',
                onChangeSettings: ({ projection, stereo }) => {
                    localStorage.setItem('r34_vr_projection', projection);
                    localStorage.setItem('r34_vr_stereo', stereo);
                },
                onClose: () => {
                    if (wasPlaying && underlyingVideo && underlyingVideo.isConnected) {
                        underlyingVideo.play().catch(() => {});
                    }
                    if (g._vrPausedPhotoViewer && g._photoViewer) {
                        g._photoViewer.resume();
                    }
                    g._vrPausedPhotoViewer = false;
                }
            });
        } catch (err) {
            console.error('[VR] Не удалось загрузить модуль панорамного просмотра:', err);
        }
    }

    _showVideoControls() {
        const currentSlide = this._getCurrentFullscreenSlide();
        const controlsWrapper = currentSlide?.querySelector('.gallery-video-controls-wrapper');
        if (controlsWrapper?.firstChild?._showControls) {
            controlsWrapper.firstChild._showControls();
        }
    }
}
