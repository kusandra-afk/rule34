import { proxyUrl } from '../../../shared/services/api';
import { copyText } from '../../../shared/utils/clipboard';
import { icon } from '../../../shared/utils/icons';
import { rememberScroll } from '../../../shared/utils/scrollState';
import { isFavoritesModeActive } from './puzzleGalleryPool';

function formatTransferBytes(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${Math.round(bytes)} B`;
}

function localizeLoaderText(text: string): string {
    if (typeof document === 'undefined' || document.documentElement?.lang !== 'en') {
        return text;
    }
    if (text === 'Подключение...') return 'Connecting...';
    if (text === 'Загрузка (размер неизвестен)...') return 'Loading...';
    const match = text.match(/^Загрузка: (.+)$/);
    if (match) return `Loading: ${match[1]}`;
    return text;
}

export async function loadResource(game: any, url: string): Promise<void> {
    if (!url) return;

    if (game.displayUrl && game.displayUrl.startsWith('blob:') && game.originalUrl === url) {
        game.tileDisplayUrl = game.displayUrl;
        game.updateAllImages();
        return;
    }

    if (game._activeLoadUrl === url && game._activeLoadPromise) {
        game.showLoader(true);
        game.updateLoaderProgress(typeof game._loadProgress === 'number' ? game._loadProgress : 0);
        game.updateLoaderText(game._loadText || 'Подключение...');
        return game._activeLoadPromise;
    }

    const loadToken = ++game._resourceLoadToken;
    if (game._abortController) {
        game._abortController.abort();
    }
    game._abortController = new AbortController();
    const signal = game._abortController.signal;

    game.originalUrl = url;
    if (!/^https?:\/\//i.test(url)) {
        game.displayUrl = url;
        game.tileDisplayUrl = url;
        game.updateAllImages();
    } else if (game.displayUrl && game.displayUrl.startsWith('blob:')) {
        game.displayUrl = url;
        game.tileDisplayUrl = url;
    }

    game.showLoader(true);
    game.updateLoaderProgress(0);
    game.updateLoaderText('Подключение...');

    const task = (async () => {
        try {
            const fetchUrl = /^https?:\/\//i.test(url) ? proxyUrl(url) : url;
            const response = await fetch(fetchUrl, { signal });
            if (loadToken !== game._resourceLoadToken) return;
            if (!response.ok) throw new Error('Proxy or network error');

            const rawLengthHeader = response.headers.get('content-length') || response.headers.get('x-original-content-length');
            const parsedTotal = parseInt(rawLengthHeader || '0', 10);
            const total = Number.isFinite(parsedTotal) && parsedTotal > 0 ? parsedTotal : 0;

            if (!response.body) {
                game.updateLoaderText('Загрузка (размер неизвестен)...');
                let blob = await response.blob();
                if (game.isGif && !/gif/i.test(blob.type || '')) {
                    blob = new Blob([blob], { type: 'image/gif' });
                }
                if (loadToken === game._resourceLoadToken) game.handleBlob(blob, loadToken);
                return;
            }

            const reader = response.body.getReader();
            let loaded = 0;
            const chunks: Uint8Array[] = [];
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                if (loadToken !== game._resourceLoadToken) {
                    try { await reader.cancel(); } catch { /* ignore */ }
                    return;
                }
                if (value && value.length > 0) {
                    chunks.push(value);
                    loaded += value.length;
                    if (total > 0) {
                        const effectiveTotal = Math.max(total, loaded);
                        const pct = Math.min(100, (loaded / effectiveTotal) * 100);
                        game.updateLoaderProgress(pct);
                        game.updateLoaderText(`Загрузка: ${formatTransferBytes(loaded)} / ${formatTransferBytes(effectiveTotal)} (${Math.round(pct)}%)`);
                    } else {
                        const pct = Math.min(92, Math.max(8, (1 - Math.exp(-loaded / (512 * 1024))) * 92));
                        game.updateLoaderProgress(pct);
                        game.updateLoaderText(`Загрузка: ${formatTransferBytes(loaded)}`);
                    }
                }
            }
            if (loaded > 0) {
                const finalTotal = total > 0 ? Math.max(total, loaded) : loaded;
                game.updateLoaderProgress(100);
                game.updateLoaderText(`Загрузка: ${formatTransferBytes(loaded)} / ${formatTransferBytes(finalTotal)} (100%)`);
            }
            const rawType = response.headers.get('content-type') || '';
            const contentType = (game.isGif && !/gif/i.test(rawType)) ? 'image/gif' : rawType;
            const blob = contentType ? new Blob(chunks as BlobPart[], { type: contentType }) : new Blob(chunks as BlobPart[]);
            if (loadToken === game._resourceLoadToken) game.handleBlob(blob, loadToken);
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
        } finally {
            if (loadToken === game._resourceLoadToken) {
                game._activeLoadUrl = null;
                game._activeLoadPromise = null;
            }
        }
    })();

    game._activeLoadUrl = url;
    game._activeLoadPromise = task;
    return task;
}

export function updateAllImages(game: any): void {
    if (!game.displayUrl) return;
    if (game.board && game.board.classList.contains('intro-mode')) {
        const bgUrl = `url("${game.displayUrl}")`;
        if (game.board.style.backgroundImage !== bgUrl) {
            game.board.style.backgroundImage = bgUrl;
        }
        game.board.style.opacity = '1';
    }
    const targetTileSrc = game.tileDisplayUrl || game.displayUrl;
    if (game.tileElements) {
        let hasSvgFallbackImg = false;
        game.tileElements.forEach((el: HTMLElement) => {
            const img = el.querySelector('.puzzle-tile-img img') as HTMLImageElement | null;
            if (img) {
                hasSvgFallbackImg = true;
                if (img.src !== targetTileSrc) {
                    img.src = targetTileSrc;
                }
            }
        });
        if (!hasSvgFallbackImg && game.tiles && game.tiles.length > 0 && game._spriteSourceUrl !== targetTileSrc) {
            if (typeof game._refreshTileSprites === 'function') {
                game._refreshTileSprites();
            }
        }
    }
    if (game.hintOverlay) {
        const hintImg = game.hintOverlay.querySelector('img') as HTMLImageElement | null;
        if (hintImg && hintImg.src !== game.displayUrl) {
            hintImg.src = game.displayUrl;
        }
    }
}

export function showLoader(game: any, show: boolean): void {
    game._loaderActive = show;
    if (!game.loaderOverlay) return;
    if (show) {
        game.loaderOverlay.classList.add('active');
    } else {
        game.loaderOverlay.classList.remove('active');
    }
}

export function updateLoaderProgress(game: any, pct: number): void {
    const clamped = Math.max(0, Math.min(100, pct));
    game._loadProgress = clamped;
    if (!game.loaderProgressBar) return;
    const isConnecting = clamped <= 0;
    game.loaderProgressBar.classList.toggle('puzzle-loader-progress-bar--indeterminate', isConnecting);
    game.loaderProgressBar.style.width = isConnecting ? '' : `${clamped}%`;
}

export function updateLoaderText(game: any, text: string): void {
    game._loadText = text;
    if (!game.loaderText) return;
    game.loaderText.textContent = localizeLoaderText(text);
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
        const hasLoadedBlob = Boolean(game.displayUrl && game.displayUrl.startsWith('blob:') && game.originalUrl === imageUrl);
        game.imgUrl = imageUrl;
        if (!hasLoadedBlob) {
            if (!/^https?:\/\//i.test(imageUrl)) {
                game.displayUrl = imageUrl;
                game.tileDisplayUrl = imageUrl;
            } else if (!game._activeLoadUrl || game._activeLoadUrl !== imageUrl) {
                game.displayUrl = imageUrl;
                game.tileDisplayUrl = imageUrl;
            }
        }
        if (game.board) {
            game.board.classList.remove('cutting');
            game.updateLibraryButtonState?.();
            if (!/^https?:\/\//i.test(imageUrl) || hasLoadedBlob) {
                game.board.style.backgroundImage = `url('${game.displayUrl}')`;
            }
            game.board.style.backgroundSize = '100% 100%';
            game.board.style.backgroundPosition = 'center';
            game.board.style.backgroundRepeat = 'no-repeat';
            game.board.style.opacity = '1';
        }
        if (!/^https?:\/\//i.test(imageUrl) || hasLoadedBlob) {
            game.updateAllImages();
        }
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
