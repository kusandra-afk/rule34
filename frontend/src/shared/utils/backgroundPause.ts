/**
 * Пауза фоновой галереи, пока открыт полноэкранный оверлей.
 */

const LOCK_CLASS = 'modal-open';

const OVERLAY_SELECTOR = [
    '.pz-overlay',
    '.puzzle-overlay',
    '.puzzle-completed-modal',
    '.puzzle-stats-modal',
    '.puzzle-stats-modal-overlay.open',
    '.puzzle-lib-modal-overlay.open',
    '.puzzle-lightbox-overlay.open',
    '.game-choice-modal-overlay',
    '.instr-modal-overlay',
    '#settings-modal.open',
].join(', ');

interface GifImageElement extends HTMLImageElement {
    pauseGif?: () => void;
    playGif?: () => void;
    isGifPlaying?: () => boolean;
}

const pausedVideos = new Set<HTMLVideoElement>();
const pausedGifs = new Set<GifImageElement>();
let locked = false;
let initialized = false;
let resumeHandler: (() => void) | null = null;
let pageHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';

function hasOpenOverlay(): boolean {
    return Boolean(document.querySelector(OVERLAY_SELECTOR));
}

export function lockPageScroll(): void {
    document.body.classList.add(LOCK_CLASS);
    document.documentElement.classList.add(LOCK_CLASS);
}

export function releasePageScroll(): void {
    if (hasOpenOverlay()) return;
    document.body.classList.remove(LOCK_CLASS);
    document.documentElement.classList.remove(LOCK_CLASS);
}

function pauseBackgroundMedia(): void {
    const videoSelector = pageHidden ? 'video' : '.media-container video';
    document.querySelectorAll<HTMLVideoElement>(videoSelector).forEach((video) => {
        if (video.paused) return;
        try {
            pausedVideos.add(video);
            video.pause();
        } catch {
            // Video might already be detached
        }
    });

    const gifSelector = pageHidden
        ? 'img[data-is-gif="true"]'
        : '.media-container img[data-is-gif="true"]';
    document
        .querySelectorAll<GifImageElement>(gifSelector)
        .forEach((img) => {
            if (typeof img.pauseGif !== 'function') return;
            const isPlaying =
                typeof img.isGifPlaying === 'function'
                    ? img.isGifPlaying()
                    : img.dataset.gifPlaying === 'true' ||
                      (typeof img.src === 'string' && /\.gif$/i.test(img.src));
            if (!isPlaying) return;
            try {
                img.pauseGif();
                pausedGifs.add(img);
            } catch {
                // GIF already stopped
            }
        });
}

function resumeBackgroundMedia(): void {
    pausedVideos.forEach((video) => {
        if (!video.isConnected || !video.paused) return;
        const playing = video.play();
        if (playing && typeof playing.catch === 'function') playing.catch(() => {});
    });
    pausedVideos.clear();

    pausedGifs.forEach((img) => {
        if (!img.isConnected || typeof img.playGif !== 'function') return;
        try {
            img.playGif();
        } catch {
            // Card scrolled away
        }
    });
    pausedGifs.clear();
}

function applyState(): void {
    const next = document.body.classList.contains(LOCK_CLASS);
    if (next === locked) return;
    locked = next;

    if (locked) {
        pauseBackgroundMedia();
        return;
    }
    if (pageHidden) {
        return;
    }

    resumeBackgroundMedia();
    if (typeof resumeHandler === 'function') {
        resumeHandler();
    }
}

function handleVisibilityChange(): void {
    pageHidden = document.visibilityState === 'hidden';
    if (pageHidden) {
        pauseBackgroundMedia();
        return;
    }
    if (!locked) {
        resumeBackgroundMedia();
    }
}

export function setBackgroundResumeHandler(handler: (() => void) | null): void {
    resumeHandler = typeof handler === 'function' ? handler : null;
}

export function initBackgroundPause(): void {
    if (!document.body || initialized) return;
    initialized = true;
    new MutationObserver(applyState).observe(document.body, {
        attributes: true,
        attributeFilter: ['class'],
    });
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', () => {
        pageHidden = true;
        pauseBackgroundMedia();
    });
    applyState();
}

