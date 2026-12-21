// Рендер ленты галереи, IntersectionObserver-ы и виртуализация карточек.
// Все функции принимают экземпляр Gallery первым аргументом.

import type { Post } from '../../shared/types/index';
import type {
    GalleryGifImageElement,
    GalleryHost,
    GalleryVideoElement,
    MediaCardElement,
    MediaPlaceholderElement,
} from './galleryTypes';

export function destroyVideoPlayersIn(_gallery: GalleryHost, root: HTMLElement | null): void {
    if (!root) return;
    const videos = root.querySelectorAll<GalleryVideoElement>('video');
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
        } catch {
            // Ignore cleanup issues while swapping gallery content.
        }
    });
}

export function displayResults(gallery: GalleryHost, posts: Post[], realCount?: number): void {
    if (typeof gallery._closeGridInspector === 'function') gallery._closeGridInspector(true);
    destroyVideoPlayersIn(gallery, gallery.resultsDiv);
    gallery.currentPosts = Array.isArray(posts) ? posts : [];
    gallery.realCount = realCount || gallery.currentPosts.length;
    gallery.updateCountDisplay();
    if (gallery.resultsDiv) {
        gallery.resultsDiv.innerHTML = '';
    }
    gallery.openedInfoIndex = null;
    renderGallery(gallery, false, 0);
    gallery.updateDeveloperPanel();
}

export function appendResults(gallery: GalleryHost, posts: Post[], realCount?: number): void {
    if (!Array.isArray(posts) || posts.length === 0) {
        if (gallery._pendingFullscreenNext) {
            gallery._pendingFullscreenNext = false;
            gallery._fullscreenLoadingSlide = null;
            if (typeof gallery._showFullscreenEndSlide === 'function') gallery._showFullscreenEndSlide('down');
        }
        return;
    }
    const oldCurrentPosts = gallery.currentPosts;
    const oldLength = gallery.currentPosts.length;
    const existingIds = new Set(gallery.currentPosts.map(e => String(e.id)));
    const uniqueNewPosts = posts.filter(p => {
        if (!p) return false;
        const pid = String(p.id);
        if (existingIds.has(pid)) return false;
        existingIds.add(pid);
        return true;
    });
    gallery.currentPosts = gallery.currentPosts.concat(uniqueNewPosts);
    if (gallery._activeFullscreenPosts === oldCurrentPosts) {
        gallery._activeFullscreenPosts = gallery.currentPosts;
    }
    gallery.realCount = realCount || gallery.currentPosts.length;
    gallery.updateCountDisplay();
    renderGallery(gallery, true, oldLength);

    if (gallery._pendingFullscreenNext) {
        gallery._pendingFullscreenNext = false;
        gallery._fullscreenLoadingSlide = null;
        if (typeof gallery._fullscreenNext === 'function') gallery._fullscreenNext();
    }
}

export function renderGallery(gallery: GalleryHost, append = false, offset = 0): void {
    if (!gallery.resultsDiv) return;
    if (!append) {
        if (typeof gallery._closeGridInspector === 'function') gallery._closeGridInspector(true);
        gallery._renderGeneration = (gallery._renderGeneration || 0) + 1;
        if (gallery._chunkRenderRaf) {
            cancelAnimationFrame(gallery._chunkRenderRaf);
            gallery._chunkRenderRaf = null;
        }
        destroyVideoPlayersIn(gallery, gallery.resultsDiv);
        gallery.resultsDiv.innerHTML = '';
        if (typeof gallery._dropPreloadCaches === 'function') gallery._dropPreloadCaches();
        if (gallery.observer) gallery.observer.disconnect();
        gallery.observer = null;
        if (gallery._playbackObserver) gallery._playbackObserver.disconnect();
        gallery._playbackObserver = null;
        if (gallery._virtualObserver) gallery._virtualObserver.disconnect();
        gallery._virtualObserver = null;
        if (gallery._revealObserver) gallery._revealObserver.disconnect();
        gallery._revealObserver = null;
        if (typeof gallery.applyColumnsStyle === 'function') gallery.applyColumnsStyle();
    }
    const renderGen = gallery._renderGeneration || 1;
    if (!gallery.observer) {
        gallery._revealObserver = new window.IntersectionObserver((entries) => handleReveal(gallery, entries), {
            root: null,
            rootMargin: '0px 0px -30px 0px',
            threshold: 0.12,
        });

        gallery.observer = new window.IntersectionObserver((entries) => handleIntersection(gallery, entries), {
            root: null,
            rootMargin: gallery.getObserverRootMargin(),
            threshold: 0.01,
        });

        gallery._playbackObserver = new window.IntersectionObserver((entries) => handlePlaybackIntersection(gallery, entries), {
            root: null,
            threshold: 0.7,
        });

        gallery._virtualObserver = new window.IntersectionObserver((entries) => handleVirtualIntersection(gallery, entries), {
            root: null,
            rootMargin: gallery.isLowPowerMode() ? '1200px 0px 1200px 0px' : '2000px 0px 2000px 0px',
            threshold: 0,
        });
    }

    const posts = gallery.currentPosts.slice(offset);
    const lowPowerMode = gallery.isLowPowerMode();
    const postsToRender = lowPowerMode && !append ? posts.slice(0, 24) : posts;

    const mountChunk = (chunk: Post[], startIdxOffset: number) => {
        if (!gallery.resultsDiv || renderGen !== (gallery._renderGeneration || 1)) return;
        const fragment = document.createDocumentFragment();
        const observeTargets: MediaCardElement[] = [];
        chunk.forEach((post, localIdx) => {
            const idx = startIdxOffset + localIdx;
            const index = offset + idx;
            const container = gallery.createCard(post, index);
            fragment.appendChild(container);
            const isAboveFoldInitial = !append && index < 4;
            if (gallery._revealObserver && !lowPowerMode && !isAboveFoldInitial) {
                container.classList.add('card-reveal');
            }
            observeTargets.push(container);
        });
        gallery.resultsDiv.appendChild(fragment);
        observeTargets.forEach(container => {
            if (gallery.observer) gallery.observer.observe(container);
            if (gallery._playbackObserver) gallery._playbackObserver.observe(container);
            if (gallery._virtualObserver) gallery._virtualObserver.observe(container);
            if (gallery._revealObserver) gallery._revealObserver.observe(container);
        });
    };

    const FIRST_BATCH = 12;
    const CHUNK_SIZE = 16;

    if (postsToRender.length <= 16) {
        mountChunk(postsToRender, 0);
        gallery.updateDeveloperPanel();
        return;
    }

    mountChunk(postsToRender.slice(0, FIRST_BATCH), 0);
    gallery.updateDeveloperPanel();

    let cursor = FIRST_BATCH;
    const pump = () => {
        gallery._chunkRenderRaf = null;
        if (renderGen !== (gallery._renderGeneration || 1)) return;
        const nextChunk = postsToRender.slice(cursor, cursor + CHUNK_SIZE);
        if (nextChunk.length > 0) {
            mountChunk(nextChunk, cursor);
            cursor += nextChunk.length;
        }
        if (cursor < postsToRender.length) {
            gallery._chunkRenderRaf = requestAnimationFrame(pump);
        } else {
            gallery.updateDeveloperPanel();
        }
    };
    gallery._chunkRenderRaf = requestAnimationFrame(pump);
}

export function handleReveal(gallery: GalleryHost, entries: IntersectionObserverEntry[]): void {
    if (!gallery._revealObserver) return;
    let i = 0;
    for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target as HTMLElement;
        el.style.setProperty('--reveal-delay', (Math.min(i, 4) * 28) + 'ms');
        el.classList.add('card-revealed');
        scheduleRevealFinish(gallery, el);
        gallery._revealObserver.unobserve(el);
        i++;
    }
}

export function scheduleRevealFinish(_gallery: GalleryHost, el: HTMLElement): void {
    let done = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const finish = () => {
        if (done) return;
        done = true;
        if (timer) clearTimeout(timer);
        el.removeEventListener('animationend', onEnd);
        el.classList.remove('card-revealed', 'card-reveal');
    };
    const onEnd = (e: AnimationEvent) => {
        if (e.target === el && e.animationName === 'cardReveal') finish();
    };
    el.addEventListener('animationend', onEnd);
    const delay = parseInt(el.style.getPropertyValue('--reveal-delay'), 10) || 0;
    timer = setTimeout(finish, delay + 380);
}

export function handleIntersection(gallery: GalleryHost, entries: IntersectionObserverEntry[]): void {
    for (const entry of entries) {
        const container = entry.target as MediaCardElement;
        const idx = parseInt(container.dataset.idx || '', 10);
        const post = container._post || (gallery.isFavoritesActive ? (gallery.favoritesPosts && gallery.favoritesPosts[idx]) : gallery.currentPosts[idx]);
        if (!post) continue;
        if (entry.isIntersecting) {
            if (container.dataset.loaded !== '1') {
                gallery.loadMedia(container, post, idx);
                container.dataset.loaded = '1';
            }
        } else {
            if (container.dataset.loaded === '1') {
                gallery.unloadMedia(container);
                container.dataset.loaded = '0';
            }
        }
    }
}

export function handlePlaybackIntersection(_gallery: GalleryHost, entries: IntersectionObserverEntry[]): void {
    for (const entry of entries) {
        const container = entry.target as MediaCardElement;
        const isVisible = entry.intersectionRatio >= 0.7;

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

        const gifImg = container.querySelector<GalleryGifImageElement>('img[data-is-gif="true"]');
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

export function handleVirtualIntersection(gallery: GalleryHost, entries: IntersectionObserverEntry[]): void {
    const toVirtualize: MediaCardElement[] = [];
    const toHydrate: MediaPlaceholderElement[] = [];
    for (const entry of entries) {
        const el = entry.target as HTMLElement;
        if (entry.isIntersecting) {
            if (el.classList.contains('media-placeholder-slot')) {
                toHydrate.push(el as MediaPlaceholderElement);
            }
        } else if (el.classList.contains('media-container')) {
            toVirtualize.push(el as MediaCardElement);
        }
    }

    const measured = toVirtualize
        .filter(container => parseInt(container.dataset.idx || '', 10) !== gallery.openedInfoIndex)
        .map(container => ({ container, height: container.getBoundingClientRect().height }));

    measured.forEach(({ container, height }) => gallery._virtualizeCard(container, height));
    toHydrate.forEach(placeholder => gallery._hydrateCard(placeholder));
}
