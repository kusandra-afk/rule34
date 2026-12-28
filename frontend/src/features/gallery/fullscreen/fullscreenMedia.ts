import { buildFullscreenVideoSlide } from './fullscreenVideoSlide';
import { buildFullscreenImageSlide } from './fullscreenImageSlide';
import type { FullscreenViewerLike } from './fullscreenTypes';

export function stopFullscreenVideo(video: HTMLVideoElement): void {
    try {
        video.muted = true;
        video.defaultMuted = true;
        video.volume = 0;
        video.pause();
        video.srcObject = null;
        video.removeAttribute('src');
        video.querySelectorAll('source').forEach((source) => source.remove());
        video.load();
    } catch (e) {
        console.log('Error stopping fullscreen video:', e);
    }
}

export function renderFullscreenMedia(viewer: FullscreenViewerLike, direction = 'down'): void {
    const g = viewer.gallery;
    if (!g.fullscreenContainer) return;
    const mediaWrapper = g.fullscreenContainer.querySelector('.fullscreen-media-wrapper');
    if (!mediaWrapper) return;

    const oldSlide = mediaWrapper.querySelector<HTMLElement>('.fullscreen-slide, .media-slide');

    if (g._fullscreenLoadingSlide) {
        g._fullscreenLoadingSlide = null;
    }
    if (g._fullscreenEndSlide) {
        g._fullscreenEndSlide = null;
    }

    const idx = g.fullscreenIdx;
    if (idx === null) return;
    const postsList = g._activeFullscreenPosts || (g.isFavoritesActive ? g.favoritesPosts : g.currentPosts);
    const post = postsList ? postsList[idx] : null;
    if (!post) return;

    g._preloadAdjacent(idx);
    const isVideoPost = ['mp4', 'webm', 'mov'].includes((post.file_url?.split('.').pop() || '').toLowerCase());
    const newSlide = isVideoPost
        ? buildFullscreenVideoSlide(viewer, post, direction)
        : buildFullscreenImageSlide(viewer, post);

    if (oldSlide) {
        const oldVideos = oldSlide.querySelectorAll('video');
        oldVideos.forEach(stopFullscreenVideo);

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

        setTimeout(() => {
            g._fullscreenTransitioning = false;
        }, 500);
    }

    viewer._updateFullscreenInfoDrawer(post);
    viewer._syncFullscreenNavState();
}
