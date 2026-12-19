import { PuzzleStorage } from './puzzleStorage.js?v=2.5.14';

export function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);
}

export async function copyTextToClipboard(text) {
    if (!text) return false;
    // В APK WebView буфер обмена иногда недоступен — сначала мост в Android.
    try {
        const bridge = window.R34Clipboard;
        if (bridge && typeof bridge.copyText === 'function' && bridge.copyText(String(text))) {
            return true;
        }
    } catch (_) {}
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch (_) {}
    }
    try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
    } catch (_) {
        return false;
    }
}

export function safeVariantList(puzzle) {
    const variants = Array.isArray(puzzle?.variants) ? puzzle.variants : [];
    return variants.map(v => {
        const { cols, rows } = PuzzleStorage.getVariantGrid(v);
        const pieces = PuzzleStorage.getVariantPieces(v);
        const targetPieces = PuzzleStorage.getVariantTargetPieces(v);
        return {
            cols,
            rows,
            pieces,
            targetPieces,
            time: Number(v.time),
            moves: Number(v.moves)
        };
    }).filter(v => v.pieces > 0);
}

export function formatTimeFull(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const mm = String(m).padStart(2, '0');
    const ss = String(s).padStart(2, '0');
    return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function closeLibraryModalElement(modal) {
    if (!modal) return;
    modal._cleanupEsc?.();
    if (modal._sortDropdown && modal._sortDropdown._portalPanel) {
        modal._sortDropdown._portalPanel.remove();
    }
    modal.remove();
}

export function releaseModalOpen() {
    if (!document.querySelector('#settings-modal.open, .puzzle-overlay, .puzzle-stats-modal, .puzzle-stats-modal-overlay, .puzzle-lib-modal-overlay, .puzzle-lightbox-overlay')) {
        document.body.classList.remove('modal-open');
        document.documentElement.classList.remove('modal-open');
    }
}
