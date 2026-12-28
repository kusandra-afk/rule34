import { StorageManager } from '../../shared/services/storage';
import type { GalleryHost, MediaCardElement } from './galleryTypes';

export function clampWatchViewerColumns(hostColumns: number, viewportWidth: number): number {
    const validColumns = Number.isInteger(hostColumns) && hostColumns > 0 ? hostColumns : 1;
    const maxColumns = viewportWidth < 600 ? 3 : viewportWidth < 900 ? 4 : Number.POSITIVE_INFINITY;
    return Math.min(validColumns, maxColumns);
}

export function getDisplayedColumns(gallery: GalleryHost): number {
    const width = window.innerWidth;
    if (Number.isInteger(gallery.watchViewerColumnOverride)) {
        return clampWatchViewerColumns(Number(gallery.watchViewerColumnOverride), width);
    }
    if (width < 600) return Math.min(gallery.currentColumns, 2);
    if (width < 900) return Math.min(gallery.currentColumns, 3);
    return gallery.currentColumns;
}

export function applyColumnsStyle(gallery: GalleryHost): void {
    if (!gallery.resultsDiv) return;

    const cols = getDisplayedColumns(gallery);
    const currentCols = gallery.resultsDiv.style.getPropertyValue('--gallery-cols');
    if (currentCols !== `${cols}`) {
        gallery.resultsDiv.style.gridTemplateColumns =
            cols === 1 ? '1fr' : `repeat(${cols}, minmax(0, 1fr))`;
        gallery.resultsDiv.style.setProperty('--gallery-cols', `${cols}`);
        document.body.setAttribute('data-gallery-cols', String(cols));
    }
    gallery.resultsDiv.classList.toggle('multi-cols-mode', cols >= 2);
    if (cols < 2 && !gallery.isFavoritesActive) {
        gallery._closeGridInspector(true);
    }
}

export function setColumns(gallery: GalleryHost, cols: number, isCustom = false): void {
    gallery._closeGridInspector(true);
    gallery.currentColumns = cols;
    gallery.isCustomColumns = isCustom;
    StorageManager.setItem('r34_gallery_cols', String(cols));
    StorageManager.setItem('r34_gallery_is_custom', isCustom ? 'true' : 'false');

    gallery.hydrateAllPlaceholders();
    applyColumnsStyle(gallery);

    if (!gallery.resultsDiv) return;
    gallery.resultsDiv.querySelectorAll<MediaCardElement>('.media-container').forEach(card => {
        const idx = parseInt(card.dataset.idx || '', 10);
        const post = gallery.currentPosts[idx];
        if (!post) return;

        let aspectRatio = post.width && post.height
            ? post.width / post.height
            : 4 / 3;
        aspectRatio = Math.min(2.2, Math.max(0.5, aspectRatio));
        card.classList.toggle('custom-cols', isCustom || cols >= 2);
        if (card.classList.contains('long-expanded') && post.width && post.height) {
            card.style.setProperty('--card-aspect', String(post.width / post.height));
            return;
        }
        card.style.setProperty('--card-aspect', String(aspectRatio));
    });
}
