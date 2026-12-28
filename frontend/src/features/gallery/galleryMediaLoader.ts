import { isGifFileUrl } from '../../shared/services/api';
import { throttle } from '../../shared/utils/utils';
import { showToast } from '../../shared/utils/toast';
import { t } from '../../shared/i18n/i18n';
import { VideoPlayer } from './videoPlayer';
import type { Post } from '../../shared/types/index';
import type {
    GalleryGifImageElement,
    GalleryHost,
    GalleryVideoElement,
    MediaCardElement,
} from './galleryTypes';

interface NavigatorWithConnection extends Navigator {
    connection?: {
        saveData?: boolean;
    };
}

export function loadMedia(
    gallery: GalleryHost,
    container: MediaCardElement,
    post: Post | null | undefined,
    index: number
): void {
    if (!post) return;
    const isVideo = /\.(mp4|webm|mov)(?:[?#]|$)/i.test(post.file_url || '');
    const isGif = isGifFileUrl(post.file_url);
    const isSaveData = localStorage.getItem('r34_save_data') === 'true';
    const lowPowerMode = gallery.isLowPowerMode();
    const originalQuality = localStorage.getItem('r34_hd_enabled') === 'true';

    // Original quality setting applies to all media types (photos, GIFs, videos)
    let sampleUrl: string | undefined;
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

    // Restore the card's normal blur/compositing now that it's getting real media again.
    container.classList.remove('media-unloaded');

    const existingMedia = container.querySelectorAll('.media-content, .center-play-btn, .gif-label, .in-card-controls, .gallery-video-controls-wrapper, .card-ambient-progress, .card-video-duration-pill, video');
    existingMedia.forEach(el => {
        if (el.tagName === 'VIDEO') {
            const vid = el as GalleryVideoElement;
            if (vid._videoPlayerInstance && typeof vid._videoPlayerInstance._destroy === 'function') {
                try {
                    vid._videoPlayerInstance._destroy();
                } catch (e) {
                    console.log('Error destroying VideoPlayer instance:', e);
                }
            }
        }
        el.remove();
    });

    if (isVideo) {
        const video = document.createElement('video') as GalleryVideoElement;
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
                        container._soundVolumeSlider.value = '0';
                    }
                } else {
                    container._soundToggleBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>`;
                    container._soundToggleBtn.title = 'Выключить звук';
                    if (container._soundVolumeSlider) {
                        container._soundVolumeSlider.value = String(video.volume);
                    }
                }
            }
        };
        video.addEventListener('volumechange', updateSoundBtnUI);
        updateSoundBtnUI();

        // Filter by minimum video duration & store cached duration.
        const alreadyCachedDuration = parseFloat(localStorage.getItem(`r34_duration_${post.id}`) || '');
        if (!isNaN(alreadyCachedDuration) && alreadyCachedDuration > 0) {
            const enabledNow = localStorage.getItem('r34_min_duration_enabled') === 'true';
            const minDurationNow = enabledNow ? (parseInt(localStorage.getItem('r34_min_duration') || '', 10) || 30) : 0;
            if (minDurationNow > 0 && alreadyCachedDuration < minDurationNow) {
                gallery._scheduleHideCard(container, container.extraInfo);
            }
        } else {
            const checkVideoDuration = () => {
                const duration = video.duration;
                if (!isNaN(duration) && duration > 0) {
                    video.removeEventListener('loadedmetadata', checkVideoDuration);
                    video.removeEventListener('durationchange', checkVideoDuration);
                    video.removeEventListener('loadeddata', checkVideoDuration);
                    video.removeEventListener('canplay', checkVideoDuration);
                    localStorage.setItem(`r34_duration_${post.id}`, duration.toString());
                    const enabled = localStorage.getItem('r34_min_duration_enabled') === 'true';
                    const minDuration = enabled ? (parseInt(localStorage.getItem('r34_min_duration') || '', 10) || 30) : 0;
                    if (minDuration > 0 && duration < minDuration) {
                        gallery._scheduleHideCard(container, container.extraInfo);
                    }
                }
            };
            video._checkVideoDurationFn = checkVideoDuration;
            video.addEventListener('loadedmetadata', checkVideoDuration);
            video.addEventListener('durationchange', checkVideoDuration);
            video.addEventListener('loadeddata', checkVideoDuration);
            video.addEventListener('canplay', checkVideoDuration);
        }

        const prefVideoQuality = localStorage.getItem('r34_video_quality') || 'hd';
        let initialVideoSrc = post.file_url || '';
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
                const idx = parseInt(container.dataset.idx || '', 10);
                if (!isNaN(idx)) {
                    gallery.toggleExtraInfo(idx, container);
                }
            },
            onPause: () => {
                const idx = parseInt(container.dataset.idx || '', 10);
                if (!isNaN(idx) && gallery.openedInfoIndex === idx) {
                    gallery.toggleExtraInfo(idx, container);
                }
            },
        });

        container._videoEl = video;
    } else if (isGif) {
        const existingMediaEls = container.querySelectorAll('.media-content');
        existingMediaEls.forEach(el => el.remove());
        const gifPlaceholder = container.querySelector('.media-placeholder');
        if (gifPlaceholder) gifPlaceholder.remove();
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

        const img = document.createElement('img') as GalleryGifImageElement;
        img.className = 'media-content';
        img.decoding = 'async';
        img.dataset.isGif = 'true';

        const staticFallback = post.preview_url || sampleUrl || '';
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
        const staticSrc = staticFallback;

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
            if (post.file_url && img.src !== post.file_url) {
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

        const togglePlayGif = (e: MouseEvent) => {
            const rect = img.getBoundingClientRect();
            const clickX = e.clientX - rect.left;
            const clickY = e.clientY - rect.top;
            const centerX = rect.width / 2;
            const centerY = rect.height / 2;
            const isCenterClick = Math.abs(clickX - centerX) < 36 && Math.abs(clickY - centerY) < 36;
            const targetEl = e.target as HTMLElement | null;
            const isPlayClick = Boolean(targetEl?.closest('.center-play-btn') || targetEl?.closest('.gif-play-btn') || isCenterClick);

            if (isPlayClick) {
                if (document.body.classList.contains('watch-viewer-active') && img.dataset.watchHostPlaying !== 'true') {
                    showToast(t('Запуском гиф и видео управляет организатор'), 'info');
                    return;
                }
                if (isPlaying) {
                    showPreview();
                    img.dataset.userPaused = 'true';
                } else {
                    showGif();
                    img.dataset.userPaused = 'false';
                }
            } else {
                const idx = parseInt(container.dataset.idx || '', 10);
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

        const revealPlayBtnOnHover = () => {
            if (!document.body.classList.contains('can-hover')) return;
            playBtn.style.opacity = '1';
            playBtn.style.visibility = 'visible';
            if (img._hideTimeout) clearTimeout(img._hideTimeout);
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
        img.loading = 'eager';
        img.fetchPriority = lowPowerMode ? 'low' : 'auto';

        const spinner = document.createElement('div');
        spinner.className = 'video-loading-spinner visible';
        container.appendChild(spinner);

        const fallbackSrc =
            "data:image/svg+xml;utf8," +
            encodeURIComponent(
                '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">' +
                '<rect width="600" height="600" fill="#151821"/>' +
                '<rect x="1" y="1" width="598" height="598" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="2"/>' +
                '<g fill="none" stroke="rgba(244,246,251,0.38)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" transform="translate(260,238)">' +
                '<rect x="0" y="0" width="80" height="64" rx="10"/>' +
                '<circle cx="24" cy="22" r="7"/>' +
                '<path d="M8 54l20-20 14 14 12-12 18 18"/>' +
                '<line x1="-6" y1="-6" x2="86" y2="70"/>' +
                '</g>' +
                '<text x="300" y="346" fill="rgba(244,246,251,0.62)" font-family="system-ui,-apple-system,sans-serif" font-size="22" font-weight="600" text-anchor="middle">Image not found</text>' +
                '</svg>'
            );

        img.onload = () => spinner.remove();
        img.onerror = () => {
            spinner.remove();
            if (img.src !== fallbackSrc) {
                img.src = fallbackSrc;
                container.classList.add('is-media-error');
            }
        };
        img.src = sampleUrl || fallbackSrc;
        container.insertBefore(img, container.firstChild);
    }

    if (gallery._playbackObserver) {
        gallery._playbackObserver.observe(container);
    }
}

// === FULLSCREEN API ===

export function isPostFiltered(_gallery: GalleryHost, post: Post | null | undefined): boolean {
    if (!post) return true;
    const isDurationEnabled = localStorage.getItem('r34_min_duration_enabled') === 'true';
    const minDuration = isDurationEnabled ? (parseInt(localStorage.getItem('r34_min_duration') || '', 10) || 30) : 0;
    if (minDuration <= 0) return false;

    const isVideo = /\.(mp4|webm|mov)(?:[?#]|$)/i.test(post.file_url || '');
    if (!isVideo) return false;

    const cachedDuration = parseFloat(localStorage.getItem(`r34_duration_${post.id}`) || '');
    if (!isNaN(cachedDuration) && cachedDuration > 0) {
        return cachedDuration < minDuration;
    }
    return false;
}

export function rememberPreload(
    gallery: GalleryHost,
    bucketName: '_preloadedImages' | '_preloadedVideos',
    key: string,
    element: HTMLImageElement | HTMLVideoElement,
    limit: number
): void {
    if (!gallery[bucketName]) {
        gallery[bucketName] = {};
    }
    const bucket = gallery[bucketName] as Record<string, HTMLImageElement | HTMLVideoElement>;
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

export function releasePreload(
    _gallery: GalleryHost,
    element: HTMLImageElement | HTMLVideoElement | null | undefined
): void {
    if (!element) return;
    try {
        if (element.tagName === 'VIDEO') {
            const vid = element as HTMLVideoElement;
            vid.pause();
            vid.removeAttribute('src');
            vid.load();
        } else {
            element.removeAttribute('src');
        }
    } catch {
        // Element already released by browser.
    }
}

export function dropPreloadCaches(gallery: GalleryHost): void {
    (['_preloadedImages', '_preloadedVideos'] as const).forEach(name => {
        const bucket = gallery[name];
        if (!bucket) return;
        Object.keys(bucket).forEach(key => gallery._releasePreload(bucket[key]));
        gallery[name] = {};
    });
}

export function preloadAdjacent(gallery: GalleryHost, index: number): void {
    const postsList = gallery._activeFullscreenPosts || (gallery.isFavoritesActive ? gallery.favoritesPosts : gallery.currentPosts);
    if (!postsList) return;

    const nav = navigator as NavigatorWithConnection;
    const isSaveData = localStorage.getItem('r34_save_data') === 'true' || Boolean(nav.connection?.saveData);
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

    const indicesToPreload: number[] = [];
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
        const isVideo = /\.(mp4|webm|mov)(?:[?#]|$)/i.test(p.file_url || '');
        if (isVideo) {
            if (videoBucketLimit <= 0 || !p.file_url) return;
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
            const isGif = isGifFileUrl(p.file_url);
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
