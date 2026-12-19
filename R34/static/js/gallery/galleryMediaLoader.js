import { throttle } from '../utils.js';
import { icon } from '../icons.js';
import { VideoPlayer } from '../components/videoPlayer.js?v=2.6.42';

export function loadMedia(gallery, container, post, index) {
        if (!post) return;
        const isVideo = ['mp4', 'webm', 'mov'].includes((post.file_url?.split('.').pop() || '').toLowerCase());
        const isGif = (post.file_url?.split('.').pop() || '').toLowerCase() === 'gif';
        const isSaveData = localStorage.getItem('r34_save_data') === 'true';
        const lowPowerMode = gallery.isLowPowerMode();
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
                    gallery._scheduleHideCard(container, container.extraInfo);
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
                            gallery._scheduleHideCard(container, container.extraInfo);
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

            const savedPosition = gallery._getSavedVideoPosition(post);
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
                    gallery._saveVideoPosition(post.id, video.currentTime);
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
                        gallery.toggleExtraInfo(idx, container);
                    }
                },
                onPause: () => {
                    const idx = parseInt(container.dataset.idx, 10);
                    if (!isNaN(idx) && gallery.openedInfoIndex === idx) {
                        gallery.toggleExtraInfo(idx, container);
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
                    const postsList = container._isFavoriteCard || gallery.isFavoritesActive ? gallery.favoritesPosts : gallery.currentPosts;
                    gallery.openFullscreen(index, postsList);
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
            playBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="#fff"/></svg>`;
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
                playBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="#fff"/></svg>`;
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
                        gallery.toggleExtraInfo(idx, container);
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

        if (gallery._playbackObserver) {
            gallery._playbackObserver.observe(container);
        }
    }

    // === FULLSCREEN API ===

export function isPostFiltered(gallery, post) {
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
export function rememberPreload(gallery, bucketName, key, element, limit) {
        if (!gallery[bucketName]) gallery[bucketName] = {};
        const bucket = gallery[bucketName];
        const previous = bucket[key];
        if (previous && previous !== element) {
            gallery._releasePreload(previous);
        }
        bucket[key] = element;
        const keys = Object.keys(bucket);
        while (keys.length > limit) {
            const staleKey = keys.shift();
            if (staleKey === undefined) break;
            const stale = bucket[staleKey];
            delete bucket[staleKey];
            gallery._releasePreload(stale);
        }
    }

export function releasePreload(gallery, element) {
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

export function dropPreloadCaches(gallery) {
        ['_preloadedImages', '_preloadedVideos'].forEach(name => {
            const bucket = gallery[name];
            if (!bucket) return;
            Object.keys(bucket).forEach(key => gallery._releasePreload(bucket[key]));
            gallery[name] = {};
        });
    }

export function preloadAdjacent(gallery, index) {
        const postsList = gallery._activeFullscreenPosts || (gallery.isFavoritesActive ? gallery.favoritesPosts : gallery.currentPosts);
        if (!postsList) return;

        const isSaveData = localStorage.getItem('r34_save_data') === 'true' || Boolean(navigator.connection?.saveData);
        const isLowPower = gallery.isLowPowerMode();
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
            if (!gallery._isPostFiltered(postsList[idx])) {
                indicesToPreload.push(idx);
                nextCount++;
            }
            idx++;
        }

        let prevCount = 0;
        idx = index - 1;
        while (idx >= 0 && prevCount < prevBudget) {
            if (!gallery._isPostFiltered(postsList[idx])) {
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
                if (!gallery._preloadedVideos) gallery._preloadedVideos = {};
                if (!gallery._preloadedVideos[p.file_url]) {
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
                    gallery._rememberPreload('_preloadedVideos', p.file_url, vid, videoBucketLimit);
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
                    if (!gallery._preloadedImages) gallery._preloadedImages = {};
                    if (!gallery._preloadedImages[url]) {
                        const img = new Image();
                        img.decoding = 'async';
                        img.src = url;
                        gallery._rememberPreload('_preloadedImages', url, img, imgBucketLimit);
                    }
                }
            }
        });
    }
