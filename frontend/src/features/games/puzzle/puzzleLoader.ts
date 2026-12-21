import { proxyUrl } from '../../../shared/services/api';
import { copyText } from '../../../shared/utils/clipboard';
import { icon } from '../../../shared/utils/icons';
import { rememberScroll } from '../../../shared/utils/scrollState';
import { isFavoritesModeActive } from './puzzleGalleryPool';

export async function loadResource(game: any, url: string): Promise<void> {
    if (!url) return;
    const loadToken = ++game._resourceLoadToken;
    if (game._abortController) {
        game._abortController.abort();
    }
    game._abortController = new AbortController();
    const signal = game._abortController.signal;

    if (game.displayUrl && game.displayUrl.startsWith('blob:') && game.originalUrl === url) {
        game.tileDisplayUrl = game.displayUrl;
        game.updateAllImages();
        return;
    }

    game.originalUrl = url;
    if (!game.displayUrl || game.displayUrl.startsWith('blob:') || game.displayUrl !== url) {
        game.displayUrl = url;
        game.tileDisplayUrl = url;
        game.updateAllImages();
    }

    game.showLoader(true);
    game.updateLoaderProgress(0);
    game.updateLoaderText('Подключение...');

    try {
        const fetchUrl = /^https?:\/\//i.test(url) ? proxyUrl(url) : url;
        const response = await fetch(fetchUrl, { signal });
        if (loadToken !== game._resourceLoadToken) return;
        if (!response.ok) throw new Error('Proxy or network error');

        const contentLength = response.headers.get('content-length');
        const total = parseInt(contentLength || '0', 10);

        if (isNaN(total) || total <= 0 || !response.body) {
            game.updateLoaderText('Загрузка (размер неизвестен)...');
            let blob = await response.blob();
            if (game.isGif && !/gif/i.test(blob.type || '')) {
                blob = new Blob([blob], { type: 'image/gif' });
            }
            if (loadToken === game._resourceLoadToken) game.handleBlob(blob, loadToken);
        } else {
            const reader = response.body.getReader();
            let loaded = 0;
            const chunks: Uint8Array[] = [];
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                if (value) {
                    chunks.push(value);
                    loaded += value.length;
                }
                const pct = (loaded / total) * 100;
                game.updateLoaderProgress(pct);
                game.updateLoaderText(`Загрузка: ${Math.round(loaded / 1024)} KB / ${Math.round(total / 1024)} KB`);
            }
            const rawType = response.headers.get('content-type') || '';
            const contentType = (game.isGif && !/gif/i.test(rawType)) ? 'image/gif' : rawType;
            const blob = contentType ? new Blob(chunks as BlobPart[], { type: contentType }) : new Blob(chunks as BlobPart[]);
            if (loadToken === game._resourceLoadToken) game.handleBlob(blob, loadToken);
        }
    } catch (err: any) {
        if (loadToken !== game._resourceLoadToken) return;
        if (err?.name === 'AbortError') {
            console.log('Fetch aborted by new load request');
            return;
        }
        console.warn('Fetch with progress failed, using direct URL fallback:', err);
        game.showLoader(false);
        if (game.displayUrl !== url) {
            game.displayUrl = url;
            game.tileDisplayUrl = url;
            game.updateAllImages();
        }
    }
}

export function updateAllImages(game: any): void {
    if (!game.displayUrl) return;
    if (game.board && game.board.classList.contains('intro-mode')) {
        const bgUrl = `url("${game.displayUrl}")`;
        if (game.board.style.backgroundImage !== bgUrl) {
            game.board.style.backgroundImage = bgUrl;
            game.board.style.opacity = '0.4';
        }
    }
    const targetTileSrc = game.tileDisplayUrl || game.displayUrl;
    if (game.tileElements) {
        game.tileElements.forEach((el: HTMLElement) => {
            const img = el.querySelector('.puzzle-tile-img img') as HTMLImageElement | null;
            if (img && img.src !== targetTileSrc) {
                img.src = targetTileSrc;
            }
        });
    }
    if (game.hintOverlay) {
        const hintImg = game.hintOverlay.querySelector('img') as HTMLImageElement | null;
        if (hintImg && hintImg.src !== game.displayUrl) {
            hintImg.src = game.displayUrl;
        }
    }
}

export function showLoader(game: any, show: boolean): void {
    if (!game.loaderOverlay) return;
    if (show) {
        game.loaderOverlay.classList.add('active');
    } else {
        game.loaderOverlay.classList.remove('active');
    }
}

export function updateLoaderProgress(game: any, pct: number): void {
    if (!game.loaderProgressBar) return;
    game.loaderProgressBar.style.width = `${pct}%`;
}

export function updateLoaderText(game: any, text: string): void {
    if (!game.loaderText) return;
    game.loaderText.textContent = text;
}

export function setControlsEnabled(game: any, enabled: boolean): void {
    if (game.resetBtn) game.resetBtn.disabled = !enabled;
    if (game.hintBtn) game.hintBtn.disabled = !enabled;
    if (game.solveBtn) game.solveBtn.disabled = !enabled;
}

export async function handleBlob(game: any, blob: Blob, loadToken: number | null = null): Promise<void> {
    if (loadToken !== null && loadToken !== game._resourceLoadToken) return;

    if (game.displayUrl && game.displayUrl.startsWith('blob:')) {
        URL.revokeObjectURL(game.displayUrl);
    }

    game.displayUrl = URL.createObjectURL(blob);
    game.tileDisplayUrl = game.displayUrl;

    game.updateAllImages();
    game.updateLoaderProgress(100);
    setTimeout(() => {
        if (loadToken === null || loadToken === game._resourceLoadToken) {
            game.showLoader(false);
        }
    }, 400);
}

export async function loadPostAndStart(game: any, post: any, targetPieces: number | null, imageUrlOverride: string | null = null): Promise<void> {
    if (typeof targetPieces === 'number') {
        game.targetPieces = targetPieces;
    }
    if (post) {
        game.post = post;
        let ratio = 1.0;
        if (post.width && post.height && post.width > 0 && post.height > 0) {
            ratio = post.width / post.height;
        }
        game.aspectRatio = game._clampAspect(ratio);
        game.updateGridDimensions();
        if (game.boardContainer) {
            const boardRatio = (game.cols && game.rows) ? (game.cols / game.rows) : game.aspectRatio;
            game.boardContainer.style.aspectRatio = `${boardRatio}`;
        }
        game._boardHToW = 1 / (game.aspectRatio || 1);
    } else {
        game.updateGridDimensions();
    }
    if (game.trayIdBadge && game.trayIdContainer && game.post) {
        const currentPostId = game.post.id || '';
        game.trayIdBadge.innerHTML = `<span>${icon('tag', { size: 12 })}</span><span>ID: ${currentPostId || 'N/A'}</span>`;
        if (currentPostId) {
            game.trayIdContainer.onclick = () => {
                copyText(String(currentPostId)).then(() => {
                    game.trayIdBadge.style.background = 'rgba(16,185,129,0.2)';
                    game.trayIdBadge.style.borderColor = '#10b981';
                    game.trayIdBadge.style.color = '#10b981';
                    const oldHtml = game.trayIdBadge.innerHTML;
                    game.trayIdBadge.innerHTML = '<span>Скопировано!</span>';
                    setTimeout(() => {
                        game.trayIdBadge.style.background = 'rgba(56,189,248,0.1)';
                        game.trayIdBadge.style.borderColor = 'rgba(56,189,248,0.2)';
                        game.trayIdBadge.style.color = '#38bdf8';
                        game.trayIdBadge.innerHTML = oldHtml;
                    }, 1500);
                }).catch(err => {
                    console.error('Failed to copy ID:', err);
                });
            };
        }
    }
    game.updateDifficultyUI();
    game.isGif = game._isGifPost(game.post || post) || game._isGifUrl(imageUrlOverride);
    const resolvedUrl = game.post ? game._resolvePostImageUrl(game.post) : '';
    const effectiveOverride = (game.isGif && imageUrlOverride && !game._isGifUrl(imageUrlOverride) && game._isGifUrl(resolvedUrl))
        ? null
        : imageUrlOverride;
    const imageUrl = effectiveOverride || resolvedUrl || game.imgUrl || '';
    if (imageUrl) {
        game.imgUrl = imageUrl;
        game.displayUrl = imageUrl;
        game.tileDisplayUrl = imageUrl;
        if (game.board) {
            game.board.classList.remove('cutting');
            game.updateLibraryButtonState?.();
            game.board.style.backgroundImage = `url('${imageUrl}')`;
            game.board.style.backgroundSize = '100% 100%';
            game.board.style.backgroundPosition = 'center';
            game.board.style.backgroundRepeat = 'no-repeat';
            game.board.style.opacity = '1';
        }
        game.updateAllImages();
        await game.loadResource(imageUrl);
    }
    game.initPuzzle();
}

export function hideGalleryForPuzzle(gallery?: any): void {
    const inFavorites = isFavoritesModeActive(gallery);
    const resultsDiv = document.getElementById('results');
    const profileResultsDiv = document.getElementById('profile-results');
    const activeContainer = inFavorites ? profileResultsDiv : resultsDiv;

    if (activeContainer && getComputedStyle(activeContainer).display !== 'none') {
        rememberScroll('page');
    }

    if (resultsDiv) resultsDiv.style.display = 'none';
    if (profileResultsDiv) profileResultsDiv.style.display = 'none';
    document.body.style.overflow = 'hidden';

    if (gallery && gallery.observer) {
        gallery.observer.disconnect();
    }
}

export function restoreGalleryAfterPuzzle(gallery?: any): void {
    const inFavorites = isFavoritesModeActive(gallery);
    const resultsDiv = document.getElementById('results');
    const profileResultsDiv = document.getElementById('profile-results');

    if (inFavorites) {
        if (resultsDiv) resultsDiv.style.display = 'none';
        if (profileResultsDiv) profileResultsDiv.style.display = 'block';
    } else {
        if (profileResultsDiv) profileResultsDiv.style.display = 'none';
        if (resultsDiv) resultsDiv.style.display = 'grid';
    }

    document.body.style.overflow = '';

    if (gallery && gallery.observer) {
        const targetContainer = inFavorites ? profileResultsDiv : resultsDiv;
        const containers = targetContainer
            ? targetContainer.querySelectorAll('.media-container')
            : document.querySelectorAll('.media-container');
        containers.forEach((container) => {
            gallery.observer.observe(container);
        });
    }
}

export async function start(game: any): Promise<void> {
    hideGalleryForPuzzle(game.gallery);
    game.createUI();
    await game.loadPostAndStart(game.post, game.targetPieces, game.imgUrl);
}

export function closeLibraryModals(_game?: any): void {
    document.querySelectorAll('.puzzle-stats-modal, .puzzle-stats-modal-overlay, .puzzle-lib-modal-overlay, .puzzle-lightbox-overlay, .puzzle-lib-dropdown-panel').forEach((modal: any) => {
        modal._cleanupEsc?.();
        modal.remove();
    });
}
