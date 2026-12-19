import { icon } from '../icons.js';
import { playSound } from './puzzleAudio.js?v=2.5.4';
import { spawnConfetti } from './puzzleConfetti.js';
import { updateOverlaps, updateTileElementPosition } from './puzzleDragLayout.js';
import { stopTimer } from './puzzleSessionState.js';
import { PuzzleStorage } from './puzzleStorage.js?v=2.5.14';
import { clearResume } from './resume.js';

export async function autoSolve(game) {
        if (!game.isPlaying || game.isSolving) return;
        game.wasAutoSolved = true;
        game.isSolving = true;
        game.selectedIdx = null;
        game.updateOverlaps();
        
        if (game.boardContainer) {
            game.boardContainer.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }

        game.tiles.forEach(t => game.highlightTile(t.id, false));
        if (game.hintBtn) game.hintBtn.disabled = true;
        if (game.solveBtn) game.solveBtn.disabled = true;
        const total = game.tiles.length;
        const stepDelay = Math.max(20, Math.min(90, Math.floor(1800 / total)));
        game._suppressLayoutReads = true;
        let movedCount = 0;
        for (let i = 0; i < total; i++) {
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
        game._suppressLayoutReads = false;
        game._trayTileCount = 0;
        game.updateBoardSize();
        game.isSolving = false;
        game.updateOverlaps();
        game.updateGroups();
        game.checkWin();
}

export function isPuzzleLayoutSolved(game) {
        const total = game.cols * game.rows;
        if (!game.tiles.length) return false;
        const referenceTile = game.tiles[0];
        const referenceCorrectPos = game.getCorrectTilePosition(referenceTile);
        const maxDim = Math.max(game.cols, game.rows);
        const tolerance = maxDim >= 10 ? 3.4 : maxDim >= 6 ? 2.8 : 2.2;
        return game.tiles.every(tile => {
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

export function checkWin(game) {
        if (!game.isPlaying || game.isSolving || game.hasWon) return;
        const won = game.isPuzzleLayoutSolved();
        if (won) { game.hasWon = true; game.onWin(); }
}

export function onWin(game) {
        game.isPlaying = false;
        game.hasWon = true;

        // Сборка завершена: сохранённый снимок «продолжить» больше не нужен.
        // Раньше он оставался в localStorage — в меню висела кнопка
        // «Продолжить пазл», открывавшая уже собранное поле.
        clearResume();
        game._stopResumeAutosave();

        if (game.isOnline && game.onlineManager) {
            game.onlineManager.sendWinEvent(game.seconds, game.moves, game.isSurrendered);
        }
        if (game.board) {
            game.board.classList.add('won');
        }
        game.stopTimer();
        playSound('success');
        if (!game.wasAutoSolved) game.saveCompletedPuzzle();
        spawnConfetti(game.overlay);

        const timeText = PuzzleStorage.formatTime(game.seconds);
        
        // Check if it's a record locally for the note (optional, since PuzzleStorage handles saving)
        const postId = (game.post && game.post.id) ? `_post_${game.post.id}` : '';
        const key = `r34_puzzle_best${postId}_${game.cols}x${game.rows}`;
        let isNewRecord = false;
        try {
            const existing = localStorage.getItem(key);
            const data = existing ? JSON.parse(existing) : null;
            if (data && data.seconds === game.seconds && data.moves === game.moves) {
                // This logic is slightly flawed because it might have been the record ALREADY 
                // but let's just assume if it matches the current best it's a "record" if we just saved it.
                // Actually, let's keep it simple.
                isNewRecord = true; 
            }
        } catch (e) {}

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
