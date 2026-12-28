import type { Post } from '../../../shared/types/index';
import type { FullscreenViewerLike } from './fullscreenTypes';

export function createDragPreviewSlide(post: Post | null | undefined, position = 'next'): HTMLDivElement | null {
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

    const isVideo = ['mp4', 'webm', 'mov'].includes((post.file_url?.split('.').pop() || '').toLowerCase());
    const previewUrl = post.preview_url || post.sample_url || post.file_url || '';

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

type GestureState = 'idle' | 'pending' | 'drawer' | 'exit' | 'slide' | 'scroll';

interface GestureSession {
    state: GestureState;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    dragX: number;
    dragY: number;
    vx: number;
    vy: number;
    startedInsideDrawer: boolean;
    drawerOpenAtStart: boolean;
    drawerWidth: number;
    drawerEl: HTMLElement | null;
    backdropEl: HTMLElement | null;
    activeSlideEl: HTMLElement | null;
    previewNextSlide: HTMLDivElement | null;
    previewPrevSlide: HTMLDivElement | null;
    settleTimer: ReturnType<typeof setTimeout> | null;
}

export function bindFullscreenHandlers(viewer: FullscreenViewerLike): void {
    const g = viewer.gallery;
    if (!g.fullscreenContainer) return;

    const gesture: GestureSession = {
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
        settleTimer: null,
    };

    const getActiveSlide = (): HTMLElement | null => {
        if (!g.fullscreenContainer) return null;
        const mediaWrapper = g.fullscreenContainer.querySelector('.fullscreen-media-wrapper');
        if (!mediaWrapper) return null;
        return mediaWrapper.querySelector<HTMLElement>('.media-slide:not(.drag-preview-slide), .fullscreen-slide:not(.drag-preview-slide)');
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

    const snapBackActiveSlide = (slide: HTMLElement | null) => {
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
                viewer._openFullscreenInfoDrawer();
            } else {
                viewer._closeFullscreenInfoDrawer();
            }
        } else if (gesture.state === 'exit' || gesture.state === 'slide') {
            snapBackActiveSlide(gesture.activeSlideEl || getActiveSlide());
        } else {
            cleanupDragPreviews();
        }
        clearGestureSession();
    };

    const isInteractiveTouchTarget = (target: EventTarget | null): boolean => {
        if (!(target instanceof Element)) return false;
        return Boolean(
            target.closest(
                'input[type="range"], button, a[href], .fullscreen-close-btn, .fullscreen-info-toggle-btn, ' +
                '.fullscreen-info-close, .fullscreen-download-btn, .fullscreen-nav-btn, ' +
                '.video-bottom-volume, .photo-controls-bar, .gallery-video-controls-wrapper, ' +
                '.media-tag, .media-tags-toggle-btn, .r34-source-btn, .like-btn'
            )
        );
    };

    const touchStart = (e: TouchEvent) => {
        if (g._fullscreenTransitioning) return;
        if (!e.touches || e.touches.length !== 1) {
            if (gesture.state !== 'idle') abortActiveDrag();
            return;
        }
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
        gesture.startedInsideDrawer = Boolean(e.target instanceof Element && e.target.closest('.fullscreen-info-drawer'));
        gesture.activeSlideEl = getActiveSlide();
        cleanupDragPreviews();

        gesture.drawerEl = g.fullscreenContainer ? g.fullscreenContainer.querySelector<HTMLElement>('.fullscreen-info-drawer') : null;
        gesture.backdropEl = g.fullscreenContainer ? g.fullscreenContainer.querySelector<HTMLElement>('.fullscreen-info-backdrop') : null;
        gesture.drawerOpenAtStart = gesture.drawerEl ? gesture.drawerEl.classList.contains('open') : false;
        gesture.drawerWidth = gesture.drawerEl ? (gesture.drawerEl.offsetWidth || 380) : 380;
    };

    const touchMove = (e: TouchEvent) => {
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
            const currentIdx = g.fullscreenIdx ?? 0;

            if (!lowPower && mediaWrapper && postsList && !gesture.previewNextSlide && !gesture.previewPrevSlide) {
                let nextIdx = currentIdx + 1;
                while (nextIdx < postsList.length && g._isPostFiltered(postsList[nextIdx])) {
                    nextIdx++;
                }
                if (nextIdx < postsList.length) {
                    gesture.previewNextSlide = createDragPreviewSlide(postsList[nextIdx], 'next');
                    if (gesture.previewNextSlide) {
                        gesture.previewNextSlide.style.transform = `translate3d(0, ${screenHeight}px, 0)`;
                        mediaWrapper.appendChild(gesture.previewNextSlide);
                    }
                }

                let prevIdx = currentIdx - 1;
                while (prevIdx >= 0 && g._isPostFiltered(postsList[prevIdx])) {
                    prevIdx--;
                }
                if (prevIdx >= 0) {
                    gesture.previewPrevSlide = createDragPreviewSlide(postsList[prevIdx], 'prev');
                    if (gesture.previewPrevSlide) {
                        gesture.previewPrevSlide.style.transform = `translate3d(0, ${-screenHeight}px, 0)`;
                        mediaWrapper.appendChild(gesture.previewPrevSlide);
                    }
                }
            }

            if (gesture.activeSlideEl) {
                gesture.activeSlideEl.style.transition = 'none';
                let translateY = diffY;
                const isAtTop = currentIdx <= 0;
                const isAtBottom = Boolean(
                    postsList && currentIdx >= postsList.length - 1
                    && g.galleryController && g.galleryController.reachedEnd
                );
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
                viewer._exitFullscreen();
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
                    viewer._openFullscreenInfoDrawer();
                } else {
                    viewer._closeFullscreenInfoDrawer();
                }
            } else {
                if (diffX >= threshold || (gesture.vx >= 0.4 && diffX >= 24)) {
                    viewer._closeFullscreenInfoDrawer();
                } else {
                    viewer._openFullscreenInfoDrawer();
                }
            }
            clearGestureSession();
            return;
        }

        if (currentState === 'slide') {
            if (document.body.classList.contains('watch-viewer-active')) {
                snapBackActiveSlide(gesture.activeSlideEl || getActiveSlide());
                clearGestureSession();
                return;
            }
            const diffY = gesture.dragY;
            const screenHeight = window.innerHeight || 800;
            const threshold = Math.min(70, screenHeight * 0.10);
            const slide = gesture.activeSlideEl || getActiveSlide();
            const shouldSwitch = (Math.abs(diffY) >= threshold || (Math.abs(gesture.vy) >= 0.45 && Math.abs(diffY) >= 24)) && !g._fullscreenTransitioning;

            if (shouldSwitch) {
                g._autoSlidePausedByUser = false;
                cleanupDragPreviews();
                if (diffY < 0) {
                    viewer._fullscreenNext('down');
                } else {
                    viewer._fullscreenPrev('up');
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

    const keyHandler = (e: KeyboardEvent) => {
        if (g.safeScreen && g.safeScreen.isActive) return;
        if (!g.fullscreenContainer) return;
        const targetEl = e.target instanceof HTMLElement ? e.target : null;
        if (targetEl && (targetEl instanceof HTMLInputElement || targetEl instanceof HTMLTextAreaElement || targetEl.isContentEditable)) {
            if (e.key === 'Escape') {
                targetEl.blur();
            }
            return;
        }
        if (
            document.body.classList.contains('watch-viewer-active')
            && ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'd', 'D', 'a', 'A', 's', 'S', 'w', 'W', ' '].includes(e.key)
        ) {
            e.preventDefault();
            e.stopPropagation();
            return;
        }
        const isShiftEsc = e.shiftKey && e.key === 'Escape';
        const isCtrlShiftS = e.ctrlKey && e.shiftKey && (e.key === 's' || e.key === 'S' || e.key === 'ы' || e.key === 'Ы');
        const isAltS = e.altKey && (e.key === 's' || e.key === 'S' || e.key === 'ы' || e.key === 'Ы');
        if (isShiftEsc || isCtrlShiftS || isAltS) {
            return;
        }

        if (e.key === 'Tab') {
            const drawer = g.fullscreenContainer.querySelector<HTMLElement>('.fullscreen-info-drawer');
            const focusScope: HTMLElement = (drawer && drawer.classList.contains('open')) ? drawer : g.fullscreenContainer;
            const focusables = Array.from(
                focusScope.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])')
            ).filter(el => {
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

        if (e.key === 'Escape' && !e.shiftKey && g.fullscreenContainer.querySelector('.watch-hud.is-chat-open')) {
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
                viewer._closeFullscreenInfoDrawer();
            } else {
                viewer._exitFullscreen();
            }
        } else if (e.key.toLowerCase() === 'i' || e.key.toLowerCase() === 'ш') {
            viewer._toggleFullscreenInfoDrawer();
        } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') {
            g._autoSlidePausedByUser = false;
            viewer._fullscreenNext();
        } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') {
            g._autoSlidePausedByUser = false;
            viewer._fullscreenPrev();
        } else if (e.key === 'ArrowDown' || e.key.toLowerCase() === 's') {
            g._autoSlidePausedByUser = false;
            viewer._fullscreenNext('down');
        } else if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') {
            g._autoSlidePausedByUser = false;
            viewer._fullscreenPrev('up');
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
                const currentSlide = viewer._getCurrentFullscreenSlide();
                const video = currentSlide?.querySelector('video');
                if (video) {
                    if (video.paused) {
                        video.dataset.manuallyPaused = 'false';
                        video.play().catch(() => {});
                    } else {
                        video.dataset.manuallyPaused = 'true';
                        video.pause();
                    }
                }
            }
        }
    };

    const fsHandler = () => {
        if (!document.fullscreenElement) {
            viewer._cleanupFullscreen();
        }
    };

    let lastWheelTime = 0;
    const wheelHandler = (e: WheelEvent) => {
        if (!g.fullscreenContainer) return;
        const target = e.target as HTMLElement | null;
        if (target?.closest('.fullscreen-info-drawer')) {
            return;
        }
        e.preventDefault();
        e.stopPropagation();
        if (document.body.classList.contains('watch-viewer-active')) return;

        const now = Date.now();
        if (now - lastWheelTime < 800) return;

        const threshold = 35;
        if (Math.abs(e.deltaY) < threshold) return;

        if (e.deltaY > 0) {
            lastWheelTime = now;
            g._autoSlidePausedByUser = false;
            viewer._fullscreenNext('down');
        } else {
            lastWheelTime = now;
            g._autoSlidePausedByUser = false;
            viewer._fullscreenPrev('up');
        }
    };

    const touchOpts: AddEventListenerOptions = { passive: false };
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
        wheel: wheelHandler,
    };
}
