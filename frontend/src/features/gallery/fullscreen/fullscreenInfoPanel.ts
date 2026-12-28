import type { FullscreenGalleryHost } from './fullscreenTypes';

function updateMobileSceneAvailability(body: HTMLElement): void {
    body.removeAttribute('data-festive-scene');
    if (window.innerWidth > 768) return;
    requestAnimationFrame(() => {
        if (!body.isConnected || window.innerWidth > 768) return;
        const content = body.querySelectorAll<HTMLElement>(
            '.fullscreen-meta-card, .media-source-block, .r34-source-block, .media-meta, .media-authors-group, .media-characters-group, .media-copyrights-group, .media-tags-group',
        );
        const contentBottom = Array.from(content).reduce((bottom, element) => {
            const rect = element.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0 ? Math.max(bottom, rect.bottom) : bottom;
        }, 0);
        const bodyRect = body.getBoundingClientRect();
        const paddingBottom = Number.parseFloat(getComputedStyle(body).paddingBottom) || 0;
        if (contentBottom > 0 && bodyRect.bottom - paddingBottom - contentBottom >= 64) {
            body.dataset.festiveScene = 'available';
        }
    });
}

export function updateFullscreenInfoDrawer(gallery: FullscreenGalleryHost, post: Parameters<FullscreenGalleryHost['createExtraInfo']>[0]): void {
    const g = gallery;
    if (!g.fullscreenContainer || !post) return;
    const drawerBody = g.fullscreenContainer.querySelector<HTMLElement>('.fullscreen-info-body');
    if (!drawerBody) return;

    drawerBody.innerHTML = '';

    const idx = g.fullscreenIdx ?? 0;
    const extraInfo = g.createExtraInfo(post, idx);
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

    if (extraInfo.dataset.categorized !== '1') {
        g.categorizeTagsForCard(extraInfo, idx).catch(() => {});
    }
    updateMobileSceneAvailability(drawerBody);
}

export function toggleFullscreenInfoDrawer(gallery: FullscreenGalleryHost): void {
    const g = gallery;
    if (!g.fullscreenContainer) return;
    const drawer = g.fullscreenContainer.querySelector('.fullscreen-info-drawer');
    if (!drawer) return;
    const isOpen = drawer.classList.contains('open');
    if (isOpen) {
        closeFullscreenInfoDrawer(g);
    } else {
        openFullscreenInfoDrawer(g);
    }
}

export function openFullscreenInfoDrawer(gallery: FullscreenGalleryHost): void {
    const g = gallery;
    if (!g.fullscreenContainer) return;
    const drawer = g.fullscreenContainer.querySelector<HTMLElement>('.fullscreen-info-drawer');
    const backdrop = g.fullscreenContainer.querySelector<HTMLElement>('.fullscreen-info-backdrop');
    const infoBtn = g.fullscreenContainer.querySelector<HTMLElement>('.fullscreen-info-toggle-btn');
    if (!drawer) return;

    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    drawer.style.transition = 'transform 0.32s cubic-bezier(0.16, 1, 0.3, 1)';
    drawer.style.transform = 'translate3d(0, 0, 0)';
    const drawerBody = drawer.querySelector<HTMLElement>('.fullscreen-info-body');
    if (drawerBody) updateMobileSceneAvailability(drawerBody);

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
    const drawerCloseBtn = drawer.querySelector<HTMLElement>('.fullscreen-info-close');
    if (drawerCloseBtn && typeof drawerCloseBtn.focus === 'function') {
        requestAnimationFrame(() => {
            try {
                drawerCloseBtn.focus({ preventScroll: true });
            } catch {
                // ignore
            }
        });
    }
}

export function closeFullscreenInfoDrawer(gallery: FullscreenGalleryHost): void {
    const g = gallery;
    if (!g.fullscreenContainer) return;
    const drawer = g.fullscreenContainer.querySelector<HTMLElement>('.fullscreen-info-drawer');
    const backdrop = g.fullscreenContainer.querySelector<HTMLElement>('.fullscreen-info-backdrop');
    const infoBtn = g.fullscreenContainer.querySelector<HTMLElement>('.fullscreen-info-toggle-btn');
    if (!drawer) return;
    const wasOpen = drawer.classList.contains('open');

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
        if (wasOpen && typeof infoBtn.focus === 'function') {
            const activeEl = document.activeElement;
            const chatFocused = activeEl instanceof HTMLElement && Boolean(activeEl.closest('.watch-hud'));
            if (!chatFocused) {
                requestAnimationFrame(() => {
                    const current = document.activeElement;
                    if (current instanceof HTMLElement && current.closest('.watch-hud')) return;
                    try {
                        infoBtn.focus({ preventScroll: true });
                    } catch {
                        // ignore
                    }
                });
            }
        }
    }
}
