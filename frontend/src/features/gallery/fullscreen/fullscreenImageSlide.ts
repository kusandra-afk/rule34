import { PhotoViewer } from '../photoViewer';
import type { Post } from '../../../shared/types/index';
import type { FullscreenViewerLike } from './fullscreenTypes';

export function buildFullscreenImageSlide(viewer: FullscreenViewerLike, post: Post): HTMLDivElement {
    const g = viewer.gallery;
    const newSlide = document.createElement('div');
    newSlide.className = 'media-slide';

    const img = document.createElement('img');
    img.className = 'media-content';
    const hasSample = Boolean(post.sample_url && post.sample_url !== post.file_url);

    const isSaveData = localStorage.getItem('r34_save_data') === 'true';
    let imgHdEnabled = localStorage.getItem('r34_image_hd_enabled') === 'true' || localStorage.getItem('r34_hd_enabled') === 'true';

    const isGif = /\.gif(\?|#|$)/i.test(post.file_url || '');

    if (isGif) {
        img.src = post.file_url || post.sample_url || post.preview_url || '';
    } else if (isSaveData) {
        img.src = post.preview_url || post.sample_url || post.file_url || '';
    } else {
        img.src = (hasSample && !imgHdEnabled)
            ? (post.sample_url || '')
            : (post.file_url || post.sample_url || post.preview_url || '');
    }

    img.alt = post.tags || '';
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

    const viewerLocked = document.body.classList.contains('watch-viewer-active');
    const autoSlideEnabled = !viewerLocked && localStorage.getItem('r34_auto_slide') !== 'false';
    const autoSlideInterval = parseInt(localStorage.getItem('r34_auto_slide_interval') || '', 10) || 5;

    const photoBar = document.createElement('div');
    photoBar.className = autoSlideEnabled
        ? 'photo-controls-bar fullscreen'
        : 'photo-controls-bar fullscreen auto-slide-off';

    const photoPlayBtn = document.createElement('button');
    photoPlayBtn.className = 'photo-bottom-play-btn';
    photoPlayBtn.hidden = viewerLocked;
    photoPlayBtn.setAttribute('aria-label', 'Пауза слайдшоу');
    photoPlayBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" fill="currentColor"/></svg>`;
    photoPlayBtn.onclick = (e) => {
        e.stopPropagation();
        if (viewerLocked) return;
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
    progress.min = '0';
    progress.max = '10';
    progress.step = '0.01';
    progress.value = '0';
    progress.disabled = viewerLocked;
    progress.hidden = viewerLocked;
    progress.setAttribute('aria-label', 'Прогресс показа фото');

    const timerLabel = document.createElement('span');
    timerLabel.className = 'photo-timer';
    timerLabel.hidden = viewerLocked;
    timerLabel.textContent = '0:00 / 0:10';

    photoBar.appendChild(photoPlayBtn);
    photoBar.appendChild(progress);
    photoBar.appendChild(timerLabel);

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

            if (imgHdEnabled && post.file_url) {
                hdBtn.textContent = 'Загрузка...';
                hdBtn.classList.add('loading');
                hdBtn.disabled = true;

                const tempImg = new Image();
                tempImg.src = post.file_url;
                tempImg.onload = () => {
                    img.src = post.file_url || '';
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
                img.src = post.sample_url || post.file_url || post.preview_url || '';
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
        hdBtn.onclick = (e) => e.stopPropagation();
        photoBar.appendChild(hdBtn);
    }

    newSlide.appendChild(photoBar);

    let controlsVisible = true;
    let userExplicitlyHidden = false;
    let hidePhotoTimeout: ReturnType<typeof setTimeout> | null = null;

    const showPhotoControls = () => {
        photoBar.classList.remove('hide-controls');
        const closeBtn = g.fullscreenContainer ? g.fullscreenContainer.querySelector<HTMLElement>('.fullscreen-close-btn') : null;
        const drawerOpen = Boolean(g.fullscreenContainer && g.fullscreenContainer.querySelector('.fullscreen-info-drawer.open'));
        if (closeBtn && !drawerOpen) {
            closeBtn.style.opacity = '';
            closeBtn.style.visibility = '';
        }
        controlsVisible = true;
        if (hidePhotoTimeout) clearTimeout(hidePhotoTimeout);
        hidePhotoTimeout = setTimeout(() => {
            hidePhotoControls();
        }, 3500);
    };

    const hidePhotoControls = () => {
        photoBar.classList.add('hide-controls');
        controlsVisible = false;
    };

    newSlide.addEventListener('click', (e) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest('.photo-controls-bar') || target?.closest('.fullscreen-close-btn')) {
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

    showPhotoControls();

    if (g._photoViewer) g._photoViewer.stop();
    g._photoViewer = new PhotoViewer(progress, timerLabel);

    if (autoSlideEnabled) {
        g._photoViewer.start(autoSlideInterval, () => viewer._fullscreenNext('down'));
    }

    return newSlide;
}
