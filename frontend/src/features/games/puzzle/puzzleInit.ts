import { icon } from '../../../shared/utils/icons';
import { playSound } from './puzzleAudio';

export function initPuzzle(game: any): void {
    game.status = 'preview';
    game.gameId = 'pg_' + Math.random().toString(36).substring(2, 8);
    const currentId = game.gameId;
    game.stopTimer();
    if (game.introHintTimer) { clearTimeout(game.introHintTimer); game.introHintTimer = null; }
    if (game.introAnimTimer) { clearTimeout(game.introAnimTimer); game.introAnimTimer = null; }
    if (game.introCutTimer) { clearTimeout(game.introCutTimer); game.introCutTimer = null; }

    game._suppressLayoutReads = false;

    game.seconds = 0;
    game.moves = 0;
    game.selectedIdx = null;
    game.isPlaying = true;
    game.hasWon = false;
    game.isSolving = false;
    game.wasAutoSolved = false;
    game.isSurrendered = false;
    game.wasOverlappingLastCheck = false;
    game._trayGridDirty = true;

    if (game.hintTimer) { clearTimeout(game.hintTimer); game.hintTimer = null; }
    if (game.hintCountInterval) { clearInterval(game.hintCountInterval); game.hintCountInterval = null; }
    if (game.hintCooldownTimer) { clearInterval(game.hintCooldownTimer); game.hintCooldownTimer = null; }

    game.isHintActive = false;
    game.hintCooldown = 0;
    game.showHintActive = false;
    game.loadRecord();
    game.updateStats();
    game.hintOverlay.classList.remove('visible');
    if (game.boardContainer) game.boardContainer.classList.remove('hint-active');
    game.winOverlay.classList.remove('visible');

    if (game.trayDiv) {
        game.trayDiv.style.borderColor = 'rgba(255,255,255,0.08)';
        if (window.innerWidth < 900) { game.trayDiv.style.overflowY = 'auto'; }
    }

    game.setControlsEnabled(false);
    if (game.hintBtn) {
        game.hintBtn.classList.remove('active-toggle');
        game.hintBtn.innerHTML = `<span>${icon('eye', { size: 16 })}</span><span>Исходник</span>`;
    }
    if (game.board) {
        game.board.classList.remove('won');
        if (Math.max(game.cols, game.rows) >= 6) { game.board.classList.add('size-large'); }
        else { game.board.classList.remove('size-large'); }
    }

    game.generateJigsawSeams();
    if (game.boardContainer) { game.boardContainer.style.overflow = 'visible'; game.boardContainer.style.maxHeight = 'none'; }
    if (game.trayDiv) game.trayDiv.style.display = 'block';
    game.updateBoardSize(true);

    game.tiles = [];
    game.tileById = new Map();
    game._trayTileCount = 0;
    const total = game.cols * game.rows;
    for (let i = 0; i < total; i++) {
        const row = Math.floor(i / game.cols);
        const col = i % game.cols;
        const tile = { id: i, correctRow: row, correctCol: col, currentPos: i, groupId: i, boardX: 0, boardY: 0 };
        game.tiles.push(tile);
        game.tileById.set(tile.id, tile);
    }
    game.tiles.forEach((tile: any) => {
        const pos = game.getCorrectTilePosition(tile);
        tile.boardX = pos.x;
        tile.boardY = pos.y;
    });

    game.updateGroups();
    game._updatePosToTileMap();
    game.renderBoard();
    game.updateBoardSize();

    if (game.board) {
        game.board.classList.add('intro-mode');
        game.board.style.backgroundImage = `url('${game.displayUrl || game.imgUrl}')`;
        game.board.style.backgroundSize = '100% 100%';
        game.board.style.backgroundPosition = 'center';
        game.board.style.backgroundRepeat = 'no-repeat';
    }

    game.updatePuzzleStatus('preview');

    if (game._pendingCoopSnapshot) {
        const coopSnap = game._pendingCoopSnapshot;
        game._pendingCoopSnapshot = null;
        if (game.applyBoardSnapshot(coopSnap)) {
            if (game.board) {
                game.board.classList.remove('intro-mode');
                game.board.style.backgroundImage = '';
            }
            game.updateBoardSize();
            game.startTimer();
            game.setControlsEnabled(true);
            game.updatePuzzleStatus('playing');
            return;
        }
    }

    if (game._pendingResume) {
        const restored = game.applyPendingResume();
        if (restored) {
            if (game.board) {
                game.board.classList.remove('intro-mode');
                game.board.style.backgroundImage = '';
            }
            game.updateBoardSize();
            game.startTimer();
            game._startResumeAutosave();
            game.setControlsEnabled(true);
            game.updatePuzzleStatus('playing');
            return;
        }
    }

    const cutTimerId = setTimeout(() => {
        if (game.gameId !== currentId) return;
        if (game.board && game.isPlaying) {
            game.board.classList.add('cutting');
            game.board.classList.remove('intro-mode');
            game.board.style.opacity = '1';
            setTimeout(() => {
                if (game.gameId !== currentId) return;
                if (game.board) game.board.style.backgroundImage = '';
            }, 500);
            game.updatePuzzleStatus('cutting');
            game.updateLibraryButtonState?.();
        }
    }, 3000);
    game.introCutTimer = cutTimerId;

    if (game.introAnimTimer) clearTimeout(game.introAnimTimer);
    game.introAnimTimer = setTimeout(() => {
        if (game.gameId !== currentId) return;
        if (!game.isPlaying) return;

        game.updatePuzzleStatus('scattering');
        if (game.board) {
            game.board.classList.remove('cutting');
            game.board.style.backgroundImage = '';
        }
        game.updateLibraryButtonState?.();

        const totalLocal = game.cols * game.rows;

        game._suppressLayoutReads = true;

        game.tiles.forEach((tile: any, i: number) => { tile.currentPos = totalLocal + i; });
        game.shuffle();
        const trayPositions = game.tiles.map((tile: any) => tile.currentPos);
        game.tiles.forEach((tile: any, i: number) => { tile.currentPos = i; });
        game.updateBoardSize();

        const maxDiag = (game.rows - 1) + (game.cols - 1);
        for (let d = 0; d <= maxDiag; d++) {
            setTimeout(() => {
                if (game.gameId !== currentId) return;
                if (!game.isPlaying) return;
                playSound('fold');

                game.tiles.forEach((tile: any, i: number) => {
                    const tileDiag = tile.correctRow + tile.correctCol;
                    if (tileDiag === d) {
                        tile.currentPos = trayPositions[i];
                        const el = game.tileElements.get(tile.id);
                        if (el) {
                            el.style.zIndex = '100';
                            el.classList.add('folding-to-tray');
                            game.updateTileElementPosition(el, tile);
                        }
                    }
                });

                game._trayTileCount = game.tiles.filter((t: any) => t.currentPos >= totalLocal).length;
                game.updateBoardSize(true);
                game.updateLibraryButtonState?.();

                setTimeout(() => {
                    if (game.gameId !== currentId) return;
                    game.tiles.forEach((tile: any) => {
                        const tileDiag = tile.correctRow + tile.correctCol;
                        if (tileDiag === d) {
                            const el = game.tileElements.get(tile.id);
                            if (el) {
                                el.style.zIndex = '';
                                el.classList.remove('folding-to-tray');
                            }
                        }
                    });
                    game.updateLibraryButtonState?.();
                }, 600);
            }, d * 80);
        }

        const totalScatterTime = (maxDiag + 1) * 80 + 700;
        setTimeout(() => {
            if (game.gameId !== currentId) return;
            if (!game.isPlaying) return;
            game._suppressLayoutReads = false;
            game.compactTray();
            game.updateGroups();
            if (game._pendingResume) game.applyPendingResume();
            if (game.isOnline && game.onlineMode === 'coop' && game.onlineManager
                && typeof game.onlineManager.applyCoopStateIfReady === 'function') {
                game.onlineManager.applyCoopStateIfReady();
            }
            game.updateBoardSize();
            game.startTimer();
            game._startResumeAutosave();
            game.setControlsEnabled(true);
            game.updatePuzzleStatus('playing');
            game.updateLibraryButtonState?.();
            game.markResumeDirty?.();

            if (game.isOnline && game.onlineManager) {
                const progress = game.getConnectionProgress();
                game.onlineManager.sendRaceProgress(progress.connected, progress.total, game.moves, game.seconds);
                game.onlineManager.updateOnlineHUD();
            }

            if (window.innerWidth >= 900 && game.trayDiv) {
                game.trayDiv.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }, totalScatterTime);

        if (game.gameId === currentId) {
            game.introAnimTimer = null;
            game.introCutTimer = null;
        }
    }, 5000);
}

export function updatePuzzleStatus(game: any, status: string): void {
    game.status = status;
    if (status === 'playing' && game.tileElements) {
        game.tileElements.forEach((el: HTMLElement) => {
            el.style.touchAction = 'none';
            el.style.removeProperty('--row-delay');
        });
    }
    const statusText = document.getElementById('puzzle-status-text');
    const statusIcon = document.getElementById('puzzle-status-icon');
    const statusBar = document.getElementById('puzzle-progress-bar');
    const progressFill = document.getElementById('puzzle-progress-fill') as HTMLElement | null;
    const statusIndicator = document.getElementById('puzzle-status-indicator');
    if (!statusText || !statusIcon || !statusIndicator) return;

    switch (status) {
        case 'preview':
            statusText.textContent = 'Предпросмотр';
            statusIcon.innerHTML = icon('target', { size: 32 });
            statusIndicator.style.display = 'flex';
            if (statusBar && progressFill) {
                statusBar.style.display = 'block';
                progressFill.style.width = '0%';
                progressFill.style.transition = 'width 3s linear';
                setTimeout(() => { progressFill.style.width = '33%'; }, 50);
            }
            break;
        case 'cutting':
            statusText.textContent = 'Разбивание на пазлы';
            statusIcon.innerHTML = icon('scissors', { size: 32 });
            statusIndicator.style.display = 'flex';
            if (statusBar && progressFill) {
                progressFill.style.transition = 'width 0.5s ease';
                progressFill.style.width = '33%';
                setTimeout(() => { progressFill.style.width = '66%'; }, 500);
            }
            break;
        case 'scattering':
            statusText.textContent = 'Разброс деталей';
            statusIcon.innerHTML = icon('box', { size: 32 });
            statusIndicator.style.display = 'flex';
            if (statusBar && progressFill) {
                progressFill.style.transition = 'width 2s ease';
                progressFill.style.width = '66%';
                setTimeout(() => { progressFill.style.width = '83%'; }, 500);
                setTimeout(() => { progressFill.style.width = '100%'; }, 1500);
            }
            break;
        case 'playing':
            statusIndicator.style.display = 'none';
            if (statusBar) statusBar.style.display = 'none';
            break;
    }
}

export function shuffle(game: any): void {
    const total = game.tiles.length;
    for (let step = 0; step < 200; step++) {
        const idx1 = Math.floor(game.getRandom() * total);
        const idx2 = Math.floor(game.getRandom() * total);
        if (idx1 !== idx2) {
            const temp = game.tiles[idx1].currentPos;
            game.tiles[idx1].currentPos = game.tiles[idx2].currentPos;
            game.tiles[idx2].currentPos = temp;
        }
    }
    game.updateGroups();
}
