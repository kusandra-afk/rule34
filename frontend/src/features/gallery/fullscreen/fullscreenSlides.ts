import type { FullscreenGalleryHost } from './fullscreenTypes';

export function showFullscreenLoadingSlide(gallery: FullscreenGalleryHost, direction = 'down'): void {
    const g = gallery;
    if (!g.fullscreenContainer) return;
    const mediaWrapper = g.fullscreenContainer.querySelector('.fullscreen-media-wrapper');
    if (!mediaWrapper) return;

    if (g._fullscreenLoadingSlide) return;

    const oldSlide = mediaWrapper.querySelector<HTMLElement>('.fullscreen-slide, .media-slide');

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
                v.src = '';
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

export function hideFullscreenLoadingSlide(gallery: FullscreenGalleryHost): void {
    const g = gallery;
    if (g._fullscreenLoadingSlide && g._fullscreenLoadingSlide.parentNode) {
        const slide = g._fullscreenLoadingSlide;
        slide.parentNode?.removeChild(slide);
    }
    g._fullscreenLoadingSlide = null;
}

export function showFullscreenEndSlide(gallery: FullscreenGalleryHost, direction = 'down'): void {
    const g = gallery;
    if (!g.fullscreenContainer) return;
    const mediaWrapper = g.fullscreenContainer.querySelector('.fullscreen-media-wrapper');
    if (!mediaWrapper) return;

    if (g._fullscreenEndSlide) return;

    const oldSlide = mediaWrapper.querySelector<HTMLElement>('.fullscreen-slide, .media-slide');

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

export function hideFullscreenEndSlide(gallery: FullscreenGalleryHost): void {
    const g = gallery;
    if (g._fullscreenEndSlide && g._fullscreenEndSlide.parentNode) {
        const slide = g._fullscreenEndSlide;
        slide.parentNode?.removeChild(slide);
    }
    g._fullscreenEndSlide = null;
}

export function showFullscreenLoader(gallery: FullscreenGalleryHost): void {
    const g = gallery;
    if (!g.fullscreenContainer) return;
    let loader = g.fullscreenContainer.querySelector<HTMLElement>('.fullscreen-loader');
    if (!loader) {
        loader = document.createElement('div');
        loader.className = 'fullscreen-loader';
        loader.innerHTML = `<div class="fullscreen-loader-spinner"></div>`;
        g.fullscreenContainer.appendChild(loader);
    }
    loader.style.display = 'flex';
}

export function hideFullscreenLoader(gallery: FullscreenGalleryHost): void {
    const g = gallery;
    if (!g.fullscreenContainer) return;
    const loader = g.fullscreenContainer.querySelector<HTMLElement>('.fullscreen-loader');
    if (loader) {
        loader.style.display = 'none';
    }
}
