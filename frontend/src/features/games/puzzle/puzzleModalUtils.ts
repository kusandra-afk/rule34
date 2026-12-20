import { PuzzleStorage } from './puzzleStorage';

export function escapeHtml(s: unknown): string {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c] || c);
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
    if (!text) return false;
    try {
        const bridge = (window as any).R34Clipboard;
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

export function safeVariantList(puzzle: any) {
    const variants = Array.isArray(puzzle?.variants) ? puzzle.variants : [];
    return variants.map((v: any) => {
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
    }).filter((v: any) => v.pieces > 0);
}

export function formatTimeFull(sec: number): string {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const mm = String(m).padStart(2, '0');
    const ss = String(s).padStart(2, '0');
    return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function closeLibraryModalElement(modal: any): void {
    if (!modal) return;
    modal._cleanupEsc?.();
    if (modal._sortDropdown && modal._sortDropdown._portalPanel) {
        modal._sortDropdown._portalPanel.remove();
    }
    modal.remove();
}

export function releaseModalOpen(): void {
    if (!document.querySelector('#settings-modal.open, .puzzle-overlay, .puzzle-stats-modal, .puzzle-stats-modal-overlay, .puzzle-lib-modal-overlay, .puzzle-lightbox-overlay')) {
        document.body.classList.remove('modal-open');
        document.documentElement.classList.remove('modal-open');
    }
}
