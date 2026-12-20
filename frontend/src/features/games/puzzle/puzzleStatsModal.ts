import { t } from '../../../shared/i18n/i18n';
import { icon } from '../../../shared/utils/icons';
import { PuzzleStorage } from './puzzleStorage';
import {
    escapeHtml,
    copyTextToClipboard,
    safeVariantList,
    formatTimeFull,
    closeLibraryModalElement,
    releaseModalOpen,
} from './puzzleModalUtils';
import { showFullImage } from './puzzleFullImage';

const QUICK_REPLAY_TARGETS = [25, 36, 49, 64, 100];

export async function showPuzzleStats(puzzleGame: any, puzzle: any, fromLibrary = false): Promise<void> {
    if (puzzleGame.board) {
        puzzleGame.board.style.display = 'none';
    }
    const libraryModal = fromLibrary ? (document.querySelector('.puzzle-lib-modal-overlay') as HTMLElement | null) : null;
    if (libraryModal) libraryModal.style.display = 'none';

    const variants = safeVariantList(puzzle);
    const best = PuzzleStorage.getBestVariant(puzzle);
    const bestPieces = best ? PuzzleStorage.getVariantPieces(best) : 0;
    const bestTime = best ? Number(best.time) : -1;
    const postId = PuzzleStorage.getPuzzleId(puzzle);
    const launchPost = PuzzleStorage.getLaunchPost(puzzle);
    const solvedPieceSet = new Set<number>();
    variants.forEach((v: any) => {
        solvedPieceSet.add(v.pieces);
        solvedPieceSet.add(v.targetPieces);
    });

    const quickButtonsHtml = QUICK_REPLAY_TARGETS.map((target) => {
        const solved = solvedPieceSet.has(target);
        return `<button type="button" class="puzzle-stats-quick-btn${solved ? ' is-solved' : ''}" data-target="${target}">${solved ? icon('check', { size: 13 }) : ''}<span>${target} дет.</span></button>`;
    }).join('');

    const modal = document.createElement('div') as HTMLDivElement & { _cleanupEsc?: () => void };
    modal.className = 'puzzle-stats-modal-overlay';
    modal.innerHTML = `
        <div class="puzzle-stats-modal-content" role="dialog" aria-modal="true" aria-label="Статистика пазла">
            <div class="puzzle-stats-header">
                <div class="puzzle-stats-title-container">
                    <h2 class="puzzle-stats-title">${icon('barChart', { size: 22 })} <span>Статистика</span></h2>
                    ${postId ? `<button type="button" class="puzzle-lib-post-badge puzzle-stats-id-badge" title="Нажмите, чтобы скопировать ID">ID: ${escapeHtml(postId)}</button>` : ''}
                </div>
                <button type="button" class="puzzle-stats-close-btn" title="Закрыть" aria-label="Закрыть">${icon('x', { size: 18 })}</button>
            </div>
            <div class="puzzle-stats-content-container">
                <div class="puzzle-stats-media-col">
                    <button type="button" class="puzzle-stats-image-container" id="puzzle-stats-zoom-trigger" title="Открыть на весь экран" aria-label="Открыть на весь экран">
                        <img class="puzzle-stats-image" alt="Превью пазла">
                        <span class="puzzle-stats-zoom-hint">${icon('zoomIn', { size: 15 })} <span>Полный просмотр</span></span>
                    </button>
                    <div class="puzzle-stats-quick-replay">
                        <div class="puzzle-stats-quick-title">${icon('zap', { size: 15 })} <span>Быстрый перезапуск</span></div>
                        <div class="puzzle-stats-quick-grid">${quickButtonsHtml}</div>
                    </div>
                </div>
                <div class="puzzle-stats-variants">${variants.length ? '' : '<div class="puzzle-lib-empty-subtitle puzzle-stats-empty-msg">Нет сохранённых вариантов</div>'}</div>
            </div>
        </div>`;

    const imageEl = modal.querySelector('.puzzle-stats-image') as HTMLImageElement;
    const zoomTrigger = modal.querySelector('#puzzle-stats-zoom-trigger') as HTMLButtonElement;
    const variantsList = modal.querySelector('.puzzle-stats-variants') as HTMLDivElement;
    const idBadge = modal.querySelector('.puzzle-stats-id-badge') as HTMLButtonElement | null;

    const imgSrc = PuzzleStorage.getPuzzleImageUrl(puzzle);
    if (imgSrc) {
        imageEl.src = imgSrc;
        imageEl.onerror = () => {
            if (!imageEl.dataset.fallback && puzzle.imageUrl && imageEl.src !== puzzle.imageUrl) {
                imageEl.dataset.fallback = '1';
                imageEl.src = puzzle.imageUrl;
            }
        };
    } else if (puzzle?.post?.id || puzzle?.id || puzzle?.postId) {
        PuzzleStorage.resolvePuzzleImageUrl(puzzle)
            .then((r) => {
                if (r) imageEl.src = r;
            })
            .catch(() => {});
    }

    zoomTrigger.addEventListener('click', () => {
        const currentSrc = imageEl.getAttribute('src') || PuzzleStorage.getPuzzleImageUrl(puzzle);
        showFullImage(currentSrc, postId, puzzle);
    });

    if (idBadge) {
        idBadge.addEventListener('click', async () => {
            const ok = await copyTextToClipboard(postId);
            if (ok) {
                idBadge.classList.add('copied');
                const old = idBadge.innerHTML;
                idBadge.innerHTML = 'Скопировано!';
                setTimeout(() => {
                    idBadge.classList.remove('copied');
                    idBadge.innerHTML = old;
                }, 1500);
            }
        });
    }

    const launchVariant = (targetPieces: number) => {
        modal._cleanupEsc?.();
        modal.classList.add('closing');
        setTimeout(() => {
            modal.remove();
            if (libraryModal) closeLibraryModalElement(libraryModal);
            releaseModalOpen();
            const currentSrc = imageEl.getAttribute('src') || PuzzleStorage.getPuzzleImageUrl(puzzle);
            puzzleGame.launchLibraryPuzzle(launchPost, targetPieces, currentSrc);
        }, 180);
    };

    modal.querySelectorAll('.puzzle-stats-quick-btn').forEach((node) => {
        const btn = node as HTMLButtonElement;
        btn.addEventListener('click', () => {
            const target = parseInt(btn.dataset.target || '0', 10);
            if (target > 0) launchVariant(target);
        });
    });

    variants.forEach((variant: any) => {
        const isBest = best && variant.pieces === bestPieces && variant.time === bestTime;
        const card = document.createElement('div');
        card.className = 'puzzle-stats-variant-card' + (isBest ? ' is-best' : '');
        card.innerHTML = `
            <div class="puzzle-stats-variant-header">
                <div class="puzzle-stats-size-wrap">
                    <div class="puzzle-stats-size-label">${variant.cols} × ${variant.rows}</div>
                    ${isBest ? `<span class="puzzle-stats-best-badge">${icon('trophy', { size: 12 })} <span>Лучший</span></span>` : ''}
                </div>
                <div class="puzzle-stats-pieces">${variant.pieces} деталей</div>
            </div>
            <div class="puzzle-stats-grid">
                <div class="puzzle-stats-box"><span>${icon('clock', { size: 14 })} Время</span><b>${formatTimeFull(variant.time)}</b></div>
                <div class="puzzle-stats-box"><span>${icon('target', { size: 14 })} Ходов</span><b>${variant.moves}</b></div>
            </div>
            <div class="puzzle-stats-variant-actions">
                <button type="button" class="puzzle-stats-play-btn">${icon('play', { size: 18 })} Играть снова</button>
                <button type="button" class="puzzle-stats-copy-btn" title="Скопировать рекорд" aria-label="Скопировать рекорд">${icon('copy', { size: 16 })}<span>Скопировать рекорд</span></button>
            </div>`;

        (card.querySelector('.puzzle-stats-play-btn') as HTMLButtonElement).addEventListener('click', () =>
            launchVariant(variant.targetPieces || variant.pieces)
        );

        const copyBtn = card.querySelector('.puzzle-stats-copy-btn') as HTMLButtonElement;
        copyBtn.addEventListener('click', async () => {
            const recordSummary = [
                postId ? `ID #${postId}` : t('Пазл'),
                `${variant.cols}×${variant.rows} (${t(`${variant.pieces} деталей`)})`,
                formatTimeFull(variant.time),
                `${variant.moves} ${t('Ходов').toLowerCase()}`,
            ]
                .filter(Boolean)
                .join(' • ');
            const ok = await copyTextToClipboard(recordSummary);
            if (ok) {
                copyBtn.classList.add('copied');
                const old = copyBtn.innerHTML;
                copyBtn.innerHTML = `${icon('check', { size: 16 })}<span>Скопировано!</span>`;
                setTimeout(() => {
                    copyBtn.classList.remove('copied');
                    copyBtn.innerHTML = old;
                }, 1500);
            }
        });

        variantsList.appendChild(card);
    });

    const close = () => {
        modal._cleanupEsc?.();
        modal.classList.add('closing');
        setTimeout(() => {
            modal.remove();
            if (libraryModal) {
                libraryModal.style.display = '';
                libraryModal.classList.add('open');
            } else {
                puzzleGame.board && (puzzleGame.board.style.display = 'grid');
            }
            releaseModalOpen();
        }, 180);
    };
    (modal.querySelector('.puzzle-stats-close-btn') as HTMLButtonElement).addEventListener('click', close);
    modal.addEventListener('click', (e: MouseEvent) => {
        if (e.target === modal) close();
    });
    const escHandler = (e: KeyboardEvent) => {
        if (e.key !== 'Escape' || e.defaultPrevented) return;
        if (document.querySelector('.puzzle-lightbox-overlay, #confirm-modal.open')) return;
        e.preventDefault();
        close();
    };
    document.addEventListener('keydown', escHandler);
    modal._cleanupEsc = () => document.removeEventListener('keydown', escHandler);

    document.body.classList.add('modal-open');
    document.documentElement.classList.add('modal-open');
    document.body.appendChild(modal);
    requestAnimationFrame(() => modal.classList.add('open'));
}
