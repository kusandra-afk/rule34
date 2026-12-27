import { icon } from '../../../shared/utils/icons';
import { playSound } from './puzzleAudio';
import { shouldSkipConfetti, spawnConfetti } from './puzzleConfetti';
import { PuzzleStorage } from './puzzleStorage';
import { clearResume } from './resume';

export async function autoSolve(game: any): Promise<void> {
    if (!game.isPlaying || game.isSolving) return;
    game.wasAutoSolved = true;
    game.isSolving = true;
    game.selectedIdx = null;
    if (game.board) game.board.classList.add('solving');
    game.updateOverlaps();

    if (game.boardContainer) {
        game.boardContainer.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    game.tiles.forEach((t: any) => game.highlightTile(t.id, false));
    if (game.hintBtn) game.hintBtn.disabled = true;
    if (game.solveBtn) game.solveBtn.disabled = true;
    const total = game.tiles.length;
    const stepDelay = Math.max(20, Math.min(90, Math.floor(1800 / total)));
    game._suppressLayoutReads = true;
    let movedCount = 0;
    try {
        for (let i = 0; i < total; i++) {
            if (!game.isPlaying) return;
            const tile = game.tiles[i];
            if (tile && tile.currentPos !== i) {
                const correctPos = game.getCorrectTilePosition(tile);
                tile.boardX = correctPos.x;
                tile.boardY = correctPos.y;
                tile.currentPos = i;
                const el = game.tileElements.get(tile.id);
                if (el) { game.updateTileElementPosition(el, tile); el.classList.add('flash-green'); setTimeout(() => el.classList.remove('flash-green'), 600); }
                if (movedCount % 3 === 0) playSound('correct');
                movedCount++;
                if (movedCount % 3 === 0) { game.moves = movedCount; game.updateStats(); }
                await new Promise(resolve => setTimeout(resolve, stepDelay));
            }
        }
        game.moves = movedCount;
        game.updateStats();
        game._trayTileCount = 0;
        game.updateBoardSize();
    } finally {
        game._suppressLayoutReads = false;
        game.isSolving = false;
        if (game.board) game.board.classList.remove('solving');
    }
    if (!game.isPlaying) return;
    game.updateOverlaps();
    game.updateGroups();
    game.checkWin();
}

export function isPuzzleLayoutSolved(game: any): boolean {
    const total = game.cols * game.rows;
    if (!game.tiles.length) return false;
    const referenceTile = game.tiles[0];
    const referenceCorrectPos = game.getCorrectTilePosition(referenceTile);
    const maxDim = Math.max(game.cols, game.rows);
    const tolerance = maxDim >= 10 ? 3.4 : maxDim >= 6 ? 2.8 : 2.2;
    return game.tiles.every((tile: any) => {
        if (tile.currentPos >= total) return false;
        const correctPos = game.getCorrectTilePosition(tile);
        const actualDeltaX = tile.boardX - referenceTile.boardX;
        const actualDeltaY = tile.boardY - referenceTile.boardY;
        const correctDeltaX = correctPos.x - referenceCorrectPos.x;
        const correctDeltaY = correctPos.y - referenceCorrectPos.y;
        const errX = actualDeltaX - correctDeltaX;
        const errY = actualDeltaY - correctDeltaY;
        return Math.hypot(errX, errY) < tolerance;
    });
}

export function checkWin(game: any): void {
    if (!game.isPlaying || game.isSolving || game.hasWon) return;
    const won = game.isPuzzleLayoutSolved();
    if (won) { game.hasWon = true; game.onWin(); }
}

export function onWin(game: any): void {
    game.isPlaying = false;
    game.hasWon = true;

    clearResume();
    game._stopResumeAutosave();

    if (game.isOnline && game.onlineManager) {
        game.onlineManager.sendWinEvent(game.seconds, game.moves, game.isSurrendered);
    }
    const isLiteMode = Boolean(game.lowPowerMode || game.puzzlePerfMode || game.reducedMotion || shouldSkipConfetti());
    if (game.board) {
        game.board.classList.add('won');
        if (!isLiteMode) {
            const maxRow = Math.max(1, (game.rows || 1) - 1);
            game.tiles?.forEach((tile: any) => {
                const el = game.tileElements?.get(tile.id) as HTMLElement | undefined;
                if (el) {
                    const delay = ((tile.correctRow || 0) / maxRow) * 0.55;
                    el.style.setProperty('--win-row-delay', `${delay.toFixed(3)}s`);
                }
            });
            game.board.classList.add('won-wave');
            setTimeout(() => {
                game.board?.classList.remove('won-wave');
            }, 1250);
        }
    }
    game.stopTimer();
    playSound('success');
    if (!game.wasAutoSolved) game.saveCompletedPuzzle();
    spawnConfetti(game.overlay);

    const timeText = PuzzleStorage.formatTime(game.seconds);

    const postId = (game.post && game.post.id) ? `_post_${game.post.id}` : '';
    const key = `r34_puzzle_best${postId}_${game.cols}x${game.rows}`;
    let isNewRecord = false;
    try {
        const existing = localStorage.getItem(key);
        const data = existing ? JSON.parse(existing) : null;
        if (data && data.seconds === game.seconds && data.moves === game.moves) {
            isNewRecord = true;
        }
    } catch (_e) {}

    const recordNote = isNewRecord ? `<br><span class="puzzle-record-note">${icon('trophy', { size: 16 })} Новый Рекорд!</span>` : '';
    const autoSolvedNote = game.wasAutoSolved ? `<br><span class="puzzle-autosolved-note">${icon('bot', { size: 16 })} Использован автосбор</span>` : '';
    game.winText.innerHTML = `<div class="puzzle-win-message">Вы собрали пазл (${game.cols * game.rows} дет.) за <b>${timeText}</b>!${recordNote}${autoSolvedNote}</div>`;

    if (game.trayDiv) {
        game.trayDiv.style.display = 'block';
        game.trayDiv.style.borderColor = 'rgba(74,222,128,0.3)';
    }

    setTimeout(() => {
        game.winOverlay.classList.add('visible');
        game.updateBoardSize();
        if (game.trayDiv && window.innerWidth < 900) {
            game.trayDiv.scrollTop = 0;
            game.trayDiv.style.overflowY = 'hidden';
        }
    }, 300);
}
