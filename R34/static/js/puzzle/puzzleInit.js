import { icon } from '../icons.js';
import { playSound } from './puzzleAudio.js?v=2.5.4';
import { compactTray, updateTileElementPosition } from './puzzleDragLayout.js';
import { applyBoardSnapshot, applyPendingResume, startTimer, stopTimer } from './puzzleSessionState.js';

export function initPuzzle(game) {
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
        game.tiles.forEach(tile => {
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

        // Продолжение незаконченной сборки: вступительную анимацию
        // (предпросмотр -> разбивка -> разлёт в лоток) не проигрываем.
        // Иначе детали сначала уезжают в лоток, а потом возврат позиций
        // выглядит так, будто они сами встали на «правильные» места.
        // Гость вернулся в идущую совместную партию: расстановка уже известна,
        // поэтому вступление (предпросмотр → разлёт в лоток) не играем — сразу
        // открываем поле в том состоянии, в котором его оставили остальные.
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

        // // ИЗМЕНЕНО: Разбивка через 3 секунды вместо 4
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
            }
        }, 3000); // // Было 4000
        game.introCutTimer = cutTimerId;

        // // ИЗМЕНЕНО: Разлёт через 5 секунд вместо 6
        if (game.introAnimTimer) clearTimeout(game.introAnimTimer);
        game.introAnimTimer = setTimeout(() => {
            if (game.gameId !== currentId) return;
            if (!game.isPlaying) return;

            game.updatePuzzleStatus('scattering');
            if (game.board) {
                game.board.classList.remove('cutting');
                game.board.style.backgroundImage = '';
            }

            const total = game.cols * game.rows;

            game._suppressLayoutReads = true;

            game.tiles.forEach((tile, i) => { tile.currentPos = total + i; });
            game.shuffle();
            const trayPositions = game.tiles.map(tile => tile.currentPos);
            game.tiles.forEach((tile, i) => { tile.currentPos = i; });
            game.updateBoardSize();

            // // ИЗМЕНЕНО: Диагональный разлёт вместо построчного
            const maxDiag = (game.rows - 1) + (game.cols - 1);
            for (let d = 0; d <= maxDiag; d++) {
                setTimeout(() => {
                    if (game.gameId !== currentId) return;
                    if (!game.isPlaying) return;
                    playSound('fold');

                    game.tiles.forEach((tile, i) => {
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

                    game._trayTileCount = game.tiles.filter(t => t.currentPos >= total).length;
                    game.updateBoardSize(true);

                    setTimeout(() => {
                        if (game.gameId !== currentId) return;
                        game.tiles.forEach((tile) => {
                            const tileDiag = tile.correctRow + tile.correctCol;
                            if (tileDiag === d) {
                                const el = game.tileElements.get(tile.id);
                                if (el) {
                                    el.style.zIndex = '';
                                    el.classList.remove('folding-to-tray');
                                }
                            }
                        });
                    }, 600); // // Было 800
                }, d * 80); // // Было r * 350
            }

            // // ИЗМЕНЕНО: Общая длительность разлёта
            const totalScatterTime = (maxDiag + 1) * 80 + 700;
            setTimeout(() => {
                if (game.gameId !== currentId) return;
                if (!game.isPlaying) return;
                game._suppressLayoutReads = false;
                game.compactTray();
                game.updateGroups();
                // Возврат к незаконченной сборке: позиции применяем уже после
                // вступительной анимации, иначе разлёт деталей затёр бы их.
                if (game._pendingResume) game.applyPendingResume();
                // Снимок поля гостя, вернувшегося в идущую совместную игру:
                // до конца разлёта применять его нельзя — лоток перезаписал бы
                // расстановку деталей (см. applyCoopStateIfReady).
                if (game.isOnline && game.onlineMode === 'coop' && game.onlineManager
                    && typeof game.onlineManager.applyCoopStateIfReady === 'function') {
                    game.onlineManager.applyCoopStateIfReady();
                }
                game.updateBoardSize();
                game.startTimer();
                game._startResumeAutosave();
                game.setControlsEnabled(true);
                game.updatePuzzleStatus('playing');
                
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
        }, 5000); // // Было 6000
}

export function updatePuzzleStatus(game, status) {
        game.status = status;
        if (status === 'playing' && game.tileElements) {
            game.tileElements.forEach(el => {
                el.style.touchAction = 'none';
                // Ступенчатая задержка нужна только вступительной нарезке:
                // на нижних рядах она доходит до 1.3 с и гасит зелёную
                // вспышку стыковки, которая живёт 0.6 с.
                el.style.removeProperty('--row-delay');
            });
        }
        const statusText = document.getElementById('puzzle-status-text');
        const statusIcon = document.getElementById('puzzle-status-icon');
        const statusBar = document.getElementById('puzzle-progress-bar');
        const progressFill = document.getElementById('puzzle-progress-fill');
        const statusIndicator = document.getElementById('puzzle-status-indicator');
        if (!statusText || !statusIcon || !statusIndicator) return;

        switch (status) {
            case 'preview':
                statusText.textContent = 'Предпросмотр';
                statusIcon.innerHTML = icon('target', { size: 32 });
                statusIndicator.style.display = 'flex';
                if (statusBar) {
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
                if (statusBar) {
                    progressFill.style.transition = 'width 0.5s ease';
                    progressFill.style.width = '33%';
                    setTimeout(() => progressFill.style.width = '66%', 500);
                }
                break;
            case 'scattering':
                statusText.textContent = 'Разброс деталей';
                statusIcon.innerHTML = icon('box', { size: 32 });
                statusIndicator.style.display = 'flex';
                if (statusBar) {
                    progressFill.style.transition = 'width 2s ease';
                    progressFill.style.width = '66%';
                    setTimeout(() => progressFill.style.width = '83%', 500);
                    setTimeout(() => progressFill.style.width = '100%', 1500);
                }
                break;
            case 'playing':
                statusIndicator.style.display = 'none';
                if (statusBar) statusBar.style.display = 'none';
                break;
        }
}

export function shuffle(game) {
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
