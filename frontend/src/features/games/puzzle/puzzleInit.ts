import { icon } from '../../../shared/utils/icons';
import { playSound } from './puzzleAudio';
import { clearConfetti } from './puzzleConfetti';
import type { TilePositionUpdate } from './puzzleDragLayout';
import {
    closeDesktopPopovers,
    resetBoardView,
    setTrayFilter,
    syncTrayTileFilterVisibility,
    updateProgressHUD,
} from './puzzleDesktopTools';

function clearIntroTimers(game: any): void {
    if (game.introHintTimer) { clearTimeout(game.introHintTimer); game.introHintTimer = null; }
    if (game.introAnimTimer) { clearTimeout(game.introAnimTimer); game.introAnimTimer = null; }
    if (game.introCutTimer) { clearTimeout(game.introCutTimer); game.introCutTimer = null; }
    if (Array.isArray(game._introTimers)) {
        game._introTimers.forEach((id: ReturnType<typeof setTimeout>) => clearTimeout(id));
        game._introTimers.length = 0;
    } else {
        game._introTimers = [];
    }
}

function scheduleIntroTimer(game: any, currentId: string, fn: () => void, delayMs: number): ReturnType<typeof setTimeout> {
    if (!Array.isArray(game._introTimers)) game._introTimers = [];
    const id = setTimeout(() => {
        if (Array.isArray(game._introTimers)) {
            const idx = game._introTimers.indexOf(id);
            if (idx >= 0) game._introTimers.splice(idx, 1);
        }
        if (game.gameId !== currentId || !game.isPlaying) return;
        fn();
    }, delayMs);
    game._introTimers.push(id);
    return id;
}

function placeAllTilesInTray(game: any): void {
    const totalLocal = game.cols * game.rows;
    const anyInTray = game.tiles.some((t: any) => t.currentPos >= totalLocal);
    if (!anyInTray) {
        game.tiles.forEach((tile: any, i: number) => { tile.currentPos = totalLocal + i; });
        game.shuffle();
    } else {
        const usedTrayPos = new Set<number>();
        game.tiles.forEach((t: any) => {
            if (t.currentPos >= totalLocal) usedTrayPos.add(t.currentPos);
        });
        let nextPos = totalLocal;
        game.tiles.forEach((t: any) => {
            if (t.currentPos < totalLocal) {
                while (usedTrayPos.has(nextPos)) nextPos++;
                t.currentPos = nextPos;
                usedTrayPos.add(nextPos);
            }
        });
    }
    game.tiles.forEach((tile: any) => {
        const el = game.tileElements.get(tile.id);
        if (el) {
            el.classList.remove('folding-to-tray');
        }
    });
    game._trayTileCount = game.tiles.filter((t: any) => t.currentPos >= totalLocal).length;
}

function finalizeIntro(game: any, scrollToTray: boolean): void {
    game._suppressLayoutReads = false;
    if (game.tiles && game.tileElements) {
        game.tiles.forEach((tile: any) => {
            const el = game.tileElements.get(tile.id);
            if (el) {
                el.classList.remove('folding-to-tray');
            }
        });
    }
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
    game.scrollActiveDifficultyIntoView?.();
    syncTrayTileFilterVisibility(game);
    updateProgressHUD(game);

    if (game.isOnline && game.onlineManager) {
        const progress = game.getConnectionProgress();
        game.onlineManager.sendRaceProgress(progress.connected, progress.total, game.moves, game.seconds);
        game.onlineManager.updateOnlineHUD();
    }

    void scrollToTray;
}

export function advanceFromPreview(game: any): void {
    if (!game.isPlaying || game.hasWon || game.status !== 'preview') return;
    const currentId = game.gameId;
    if (!currentId) return;
    clearIntroTimers(game);
    playSound('click');

    const isLiteMode = Boolean(game.lowPowerMode || game.puzzlePerfMode);
    const osReducedMotion = Boolean(
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
    if (osReducedMotion || (game.reducedMotion && !isLiteMode)) {
        if (game.board) {
            game.board.classList.remove('intro-mode', 'cutting');
            game.board.style.backgroundImage = '';
        }
        placeAllTilesInTray(game);
        finalizeIntro(game, false);
        return;
    }

    const CUTTING_MS = isLiteMode ? 480 : 900;
    const WAVE_CLEANUP_MS = isLiteMode ? 320 : 460;
    const maxDiag = Math.max(0, (game.rows - 1) + (game.cols - 1));
    const waveStepMs = Math.max(10, Math.min(48, Math.round((isLiteMode ? 300 : 520) / (maxDiag + 1))));
    const scatterTotalMs = maxDiag * waveStepMs + WAVE_CLEANUP_MS + 30;

    if (game.boardContainer) game.boardContainer.classList.remove('awaiting-start');
    if (game.board) {
        game.board.classList.add('cutting');
        game.board.classList.remove('intro-mode');
        game.board.style.opacity = '1';
        scheduleIntroTimer(game, currentId, () => {
            if (game.board) game.board.style.backgroundImage = '';
        }, 350);
    }
    game.updatePuzzleStatus('cutting', CUTTING_MS);
    game.updateLibraryButtonState?.();

    game.introAnimTimer = scheduleIntroTimer(game, currentId, () => {
        game.updatePuzzleStatus('scattering', scatterTotalMs);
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
        game.updateBoardSize(true);
        // Re-enable batched GPU FLIP for each diagonal scatter wave (including low-power/perf mode)
        game._suppressLayoutReads = false;

        for (let d = 0; d <= maxDiag; d++) {
            scheduleIntroTimer(game, currentId, () => {
                if (d === 0 || d % 2 === 0) playSound('fold');

                const waveUpdates: TilePositionUpdate[] = [];
                game.tiles.forEach((tile: any, i: number) => {
                    if ((tile.correctRow + tile.correctCol) === d) {
                        tile.currentPos = trayPositions[i];
                        const el = game.tileElements.get(tile.id);
                        if (el) {
                            el.classList.add('folding-to-tray');
                            waveUpdates.push({ element: el, tile });
                        }
                    }
                });
                if (typeof game.batchUpdateTilePositions === 'function') {
                    game.batchUpdateTilePositions(waveUpdates);
                } else {
                    waveUpdates.forEach(({ element, tile }) => game.updateTileElementPosition(element, tile));
                }

                game._trayTileCount = game.tiles.filter((t: any) => t.currentPos >= totalLocal).length;
                if (game.dockCountLabel) {
                    game.dockCountLabel.textContent = String(game._trayTileCount);
                }

                scheduleIntroTimer(game, currentId, () => {
                    game.tiles.forEach((tile: any) => {
                        if ((tile.correctRow + tile.correctCol) === d) {
                            const el = game.tileElements.get(tile.id);
                            if (el) {
                                el.classList.remove('folding-to-tray');
                            }
                        }
                    });
                    if (d === maxDiag) {
                        game.updateLibraryButtonState?.();
                    }
                }, WAVE_CLEANUP_MS);
            }, d * waveStepMs);
        }

        scheduleIntroTimer(game, currentId, () => {
            finalizeIntro(game, true);
        }, scatterTotalMs);
    }, CUTTING_MS);
}

export function skipIntro(game: any): void {
    if (!game.isPlaying || game.hasWon || game.status === 'playing') return;
    clearIntroTimers(game);
    if (game.boardContainer) game.boardContainer.classList.remove('awaiting-start');
    if (game.board) {
        game.board.classList.remove('intro-mode', 'cutting');
        game.board.style.backgroundImage = '';
    }
    placeAllTilesInTray(game);
    finalizeIntro(game, false);
}

export function initPuzzle(game: any): void {
    game.status = 'preview';
    game.gameId = 'pg_' + Math.random().toString(36).substring(2, 8);
    game.stopTimer();
    clearIntroTimers(game);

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
    game._snapStreak = 0;
    game._lastSnapTime = 0;
    game._trayGridDirty = true;
    clearConfetti(game.overlay);
    resetBoardView(game);
    closeDesktopPopovers(game);
    if (game._desktopRefs) {
        setTrayFilter(game, 'all');
    } else {
        game._trayFilter = 'all';
    }

    if (game.hintTimer) { clearTimeout(game.hintTimer); game.hintTimer = null; }
    if (game.hintCountInterval) { clearInterval(game.hintCountInterval); game.hintCountInterval = null; }
    if (game.hintCooldownTimer) { clearInterval(game.hintCooldownTimer); game.hintCooldownTimer = null; }

    game.isHintActive = false;
    game.hintCooldown = 0;
    game.showHintActive = false;
    game.loadRecord();
    game.updateStats();
    game.hintOverlay.classList.remove('visible');
    if (game.boardContainer) game.boardContainer.classList.remove('hint-active', 'awaiting-start');
    game.winOverlay.classList.remove('visible');

    if (game.trayDiv) {
        game.trayDiv.style.borderColor = '';
        if (window.innerWidth < 900) { game.trayDiv.style.overflowY = 'auto'; }
    }

    game.setControlsEnabled(false);
    if (game.hintBtn) {
        game.hintBtn.classList.remove('active-toggle');
        game.hintBtn.innerHTML = `<span>${icon('eye', { size: 16 })}</span><span>Исходник</span>`;
    }
    if (game.board) {
        game.board.classList.remove('won', 'won-wave', 'cutting', 'solving');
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
    updateProgressHUD(game);
    game.updateBoardSize();

    if (game.board) {
        game.board.classList.add('intro-mode');
        game.board.style.backgroundImage = `url('${game.displayUrl || game.imgUrl}')`;
        game.board.style.backgroundSize = '100% 100%';
        game.board.style.backgroundPosition = 'center';
        game.board.style.backgroundRepeat = 'no-repeat';
        game.board.style.opacity = '1';
    }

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

    if (game.boardContainer) game.boardContainer.classList.add('awaiting-start');
    game.updatePuzzleStatus('preview');
}

export function updatePuzzleStatus(game: any, status: string, phaseMs?: number): void {
    game.status = status;
    if (status === 'playing' && game.tileElements) {
        game.tileElements.forEach((el: HTMLElement) => {
            el.style.touchAction = 'none';
            el.style.removeProperty('--row-delay');
        });
    }
    if (status !== 'preview' && game.boardContainer) {
        game.boardContainer.classList.remove('awaiting-start');
    }
    const statusText = document.getElementById('puzzle-status-text');
    const statusIcon = document.getElementById('puzzle-status-icon');
    const statusBar = document.getElementById('puzzle-progress-bar');
    const progressFill = document.getElementById('puzzle-progress-fill') as HTMLElement | null;
    const statusIndicator = document.getElementById('puzzle-status-indicator');
    const tapHint = document.getElementById('puzzle-status-tap-hint');
    if (!statusText || !statusIcon || !statusIndicator) return;

    const stageOrder = ['preview', 'cutting', 'scattering'];
    const activeIdx = stageOrder.indexOf(status);
    statusIndicator.dataset.stage = status;
    statusIndicator.classList.toggle('is-waiting', status === 'preview');
    if (tapHint) tapHint.style.display = status === 'preview' ? 'inline-flex' : 'none';
    statusIndicator.querySelectorAll('.puzzle-status-dot').forEach((dot) => {
        const stepName = (dot as HTMLElement).dataset.step || '';
        const stepIdx = stageOrder.indexOf(stepName);
        dot.classList.toggle('is-active', stepIdx === activeIdx);
        dot.classList.toggle('is-done', activeIdx >= 0 && stepIdx >= 0 && stepIdx < activeIdx);
    });

    const animateProgress = (fromPct: number | null, toPct: number, durationMs: number, easing: string) => {
        if (!statusBar || !progressFill) return;
        statusBar.style.display = 'block';
        if (fromPct !== null) {
            progressFill.style.transition = 'none';
            progressFill.style.width = `${fromPct}%`;
            void progressFill.offsetWidth;
        }
        requestAnimationFrame(() => {
            progressFill.style.transition = `width ${Math.max(120, durationMs)}ms ${easing}`;
            progressFill.style.width = `${toPct}%`;
        });
    };

    switch (status) {
        case 'preview':
            statusText.textContent = 'Предпросмотр';
            statusIcon.innerHTML = icon('target', { size: 28 });
            statusIndicator.classList.remove('is-hidden');
            statusIndicator.style.display = 'flex';
            if (statusBar && progressFill) {
                statusBar.style.display = 'none';
                progressFill.style.transition = 'none';
                progressFill.style.width = '0%';
            }
            break;
        case 'cutting':
            statusText.textContent = 'Разбивание на пазлы';
            statusIcon.innerHTML = icon('scissors', { size: 28 });
            statusIndicator.classList.remove('is-hidden');
            statusIndicator.style.display = 'flex';
            animateProgress(0, 50, phaseMs || 900, 'cubic-bezier(0.4, 0, 0.2, 1)');
            break;
        case 'scattering':
            statusText.textContent = 'Разброс деталей';
            statusIcon.innerHTML = icon('box', { size: 28 });
            statusIndicator.classList.remove('is-hidden');
            statusIndicator.style.display = 'flex';
            animateProgress(null, 100, phaseMs || 900, 'cubic-bezier(0.22, 1, 0.36, 1)');
            break;
        case 'playing':
            statusIndicator.classList.add('is-hidden');
            if (statusBar) statusBar.style.display = 'none';
            break;
    }
}

export function shuffle(game: any): void {
    const tiles = game.tiles;
    const total = tiles ? tiles.length : 0;
    for (let i = total - 1; i > 0; i--) {
        const j = Math.floor(game.getRandom() * (i + 1));
        if (i !== j) {
            const temp = tiles[i].currentPos;
            tiles[i].currentPos = tiles[j].currentPos;
            tiles[j].currentPos = temp;
        }
    }
    game.updateGroups();
}
