import { playSound } from './puzzleAudio.js?v=2.5.4';
import { compactTray, updateOverlaps, updateTileElementPosition } from './puzzleDragLayout.js';

export function onTileClick(game, tileId, e) {
        if (game.status !== 'playing') return;
        if (!game.isPlaying || game.isSolving || game.isHintActive || game.isTileRemoteLocked(tileId)) return;
        if (game._dragSuppressNextClick) { game._dragSuppressNextClick = false; return; }
        const tile = game.tileById.get(tileId) || null;
        const total = game.cols * game.rows;
        playSound('click');
        if (game.selectedIdx === null) {
            game.selectedIdx = tileId;
            game.highlightGroup(tileId, true);
        } else {
            const selTile = game.tileById.get(game.selectedIdx) || null;
            if (selTile && selTile.groupId === tile.groupId) {
                game.highlightGroup(game.selectedIdx, false);
                game.selectedIdx = null;
            } else {
                if (selTile.currentPos >= total && tile.currentPos >= total) {
                    const tempPos = selTile.currentPos;
                    selTile.currentPos = tile.currentPos;
                    tile.currentPos = tempPos;
                    game.tiles.forEach(t => { const el = game.tileElements.get(t.id); if (el) game.updateTileElementPosition(el, t); });
                    game.highlightGroup(game.selectedIdx, false);
                    game.selectedIdx = null;
                    return;
                }
                if (e && e.clientX && e.clientY && game.board) {
                    const rect = game.board.getBoundingClientRect();
                    const xPx = e.clientX - rect.left;
                    const yPx = e.clientY - rect.top;
                    const tileData = game.getTileJigsawShape(selTile.correctRow, selTile.correctCol);
                    const F = 1.80;
                    const tileW_pct = tileData.tileW * 100 * F;
                    const tileH_pct = tileData.tileH * 100 * F;
                    const leftPct = (xPx / rect.width) * 100 - tileW_pct / 2;
                    const topPct = (yPx / rect.height) * 100 - tileH_pct / 2;
                    game.placeGroupComplex(game.selectedIdx, leftPct, topPct, false, -1);
                } else {
                    game.placeGroupComplex(game.selectedIdx, tile.boardX, tile.boardY, false, -1);
                }
                game.selectedIdx = null;
            }
        }
}

export function highlightTile(game, tileId, select) {
        const el = game.tileElements.get(tileId);
        if (el) { if (select) el.classList.add('selected'); else el.classList.remove('selected'); }
}

export function highlightGroup(game, tileId, select) {
        const tile = game.getTileById(tileId);
        if (!tile) return;
        const groupTiles = game.getGroupTiles(tile.groupId);
        groupTiles.forEach(gt => { game.highlightTile(gt.id, select); });
}

export function updateGroups(game) {
        const total = game.cols * game.rows;
        
        // Сохраняем старые группы ДО сброса
        const oldGroups = new Map();
        game.tiles.forEach(t => { oldGroups.set(t.id, t.groupId); });
        
        game.groupTiles = new Map();
        const correctPositions = new Map();
        game.tiles.forEach(t => { correctPositions.set(t.id, game.getCorrectTilePosition(t)); });
        
        // Сбрасываем группы на индивидуальные id
        game.tiles.forEach(t => { t.groupId = t.id; });
        
        const parent = {};
        game.tiles.forEach(t => { parent[t.id] = t.id; });
        const find = (i) => { if (parent[i] === i) return i; parent[i] = find(parent[i]); return parent[i]; };
        const union = (i, j) => { const rootI = find(i); const rootJ = find(j); if (rootI !== rootJ) parent[rootI] = rootJ; };
        const maxDim = game.boardContainer ? Math.max(game.boardContainer.clientWidth, game.boardContainer.clientHeight) : 800;
        const tolerancePct = (45.0 / maxDim) * 100;

        const checkAdjacent = (t1, t2) => {
            if (t1.currentPos >= total || t2.currentPos >= total) return false;
            const isCorrectAdjacent = (Math.abs(t1.correctRow - t2.correctRow) + Math.abs(t1.correctCol - t2.correctCol)) === 1;
            if (!isCorrectAdjacent) return false;
            const correctPos1 = correctPositions.get(t1.id);
            const correctPos2 = correctPositions.get(t2.id);
            const correctDiffX = correctPos2.x - correctPos1.x;
            const correctDiffY = correctPos2.y - correctPos1.y;
            const actualDiffX = t2.boardX - t1.boardX;
            const actualDiffY = t2.boardY - t1.boardY;
            const err = Math.hypot(actualDiffX - correctDiffX, actualDiffY - correctDiffY);
            return err < tolerancePct;
        };
        game.tiles.forEach((tile) => {
            const row = tile.correctRow;
            const col = tile.correctCol;
            const neighborCandidates = [];
            if (col + 1 < game.cols) neighborCandidates.push(game.tileById.get(row * game.cols + (col + 1)));
            if (col - 1 >= 0) neighborCandidates.push(game.tileById.get(row * game.cols + (col - 1)));
            if (row + 1 < game.rows) neighborCandidates.push(game.tileById.get((row + 1) * game.cols + col));
            if (row - 1 >= 0) neighborCandidates.push(game.tileById.get((row - 1) * game.cols + col));
            neighborCandidates.forEach((neighbor) => {
                if (!neighbor) return;
                if (checkAdjacent(tile, neighbor)) union(tile.id, neighbor.id);
            });
        });
        game.tiles.forEach(t => { t.groupId = find(t.id); });
        game.groupTiles = new Map();
        game.tiles.forEach(t => {
            const groupId = t.groupId;
            if (!game.groupTiles.has(groupId)) game.groupTiles.set(groupId, []);
            game.groupTiles.get(groupId).push(t);
        });

        // ИДЕАЛЬНОЕ СОВМЕЩЕНИЕ: выравниваем все пазлы внутри каждой группы без малейших зазоров
        game.groupTiles.forEach((groupTilesList, groupId) => {
            if (groupTilesList.length <= 1) return;
            const leaderTile = groupTilesList[0];
            const correctLeader = correctPositions.get(leaderTile.id);
            groupTilesList.forEach((t) => {
                if (t.id === leaderTile.id) return;
                const correctT = correctPositions.get(t.id);
                const idealDiffX = correctT.x - correctLeader.x;
                const idealDiffY = correctT.y - correctLeader.y;
                t.boardX = leaderTile.boardX + idealDiffX;
                t.boardY = leaderTile.boardY + idealDiffY;
                const el = game.tileElements.get(t.id);
                if (el) {
                    game.updateTileElementPosition(el, t);
                }
            });
        });
        
        // Определяем пазлы которые были склеены (группа изменилась)
        const newlyConnectedTiles = [];
        game.tiles.forEach(t => {
            const oldGroupId = oldGroups.get(t.id);
            const newGroupId = t.groupId;
            if (oldGroupId !== newGroupId) {
                newlyConnectedTiles.push(t);
            }
        });
}

export function getCorrectTilePosition(game, tile) {
        const cacheKey = `${tile.correctRow}:${tile.correctCol}`;
        if (game.correctTilePositionCache.has(cacheKey)) return game.correctTilePositionCache.get(cacheKey);
        const r = tile.correctRow;
        const c = tile.correctCol;
        const tileData = game.getTileJigsawShape(r, c);
        const P = tileData.P;
        const slotJunction = game.getJunction(r, c);
        const correctLeftPct = (slotJunction.x - P * tileData.tileW - (tileData.tl.x - tileData.xMin)) * 100;
        const correctTopPct = (slotJunction.y - P * tileData.tileH - (tileData.tl.y - tileData.yMin)) * 100;
        const result = { x: correctLeftPct, y: correctTopPct };
        game.correctTilePositionCache.set(cacheKey, result);
        return result;
}

export function flashGroupTiles(game, groupTiles, timeout = 600) {
        groupTiles.forEach(gt => {
            const el = game.tileElements.get(gt.id);
            if (!el) return;
            el.classList.add('flash-green');
            // Повторная стыковка, пока висит прошлая вспышка: продлеваем её.
            // Раньше первый таймер снимал класс почти сразу после новой
            // стыковки, и вспышка выглядела пропущенной.
            clearTimeout(el._flashGreenTimer);
            el._flashGreenTimer = setTimeout(() => {
                el.classList.remove('flash-green');
                el._flashGreenTimer = null;
            }, timeout);
        });
}

export function isTileAtAbsoluteCorrectPosition(game, tile) {
        const correctPos = game.getCorrectTilePosition(tile);
        const dist = Math.hypot(correctPos.x - tile.boardX, correctPos.y - tile.boardY);
        const maxDim = game.boardContainer ? Math.max(game.boardContainer.clientWidth, game.boardContainer.clientHeight) : 800;
        const tolerancePct = (45.0 / maxDim) * 100;
        return dist < tolerancePct;
}

export function getConnectionProgress(game) {
        if (!game.tiles || game.tiles.length === 0) return { connected: 0, total: 0, pct: 0 };
        const totalTiles = game.cols * game.rows;
        const groupCount = game.groupTiles ? game.groupTiles.size : totalTiles;
        const connections = totalTiles - groupCount;
        const maxConnections = totalTiles - 1;
        const pct = maxConnections > 0 ? Math.round((connections / maxConnections) * 100) : 0;
        return { connected: connections, total: maxConnections, pct };
}

export function placeGroupComplex(game, srcTileId, targetLeftPct, targetTopPct, isTrayTarget, targetTrayPos) {
        const srcTile = game.tileById.get(srcTileId) || null;
        if (!srcTile || !game.isPlaying || game.isSolving || game.hasWon) return;
        const boundedLeftPct = targetLeftPct;
        const boundedTopPct = targetTopPct;
        const total = game.cols * game.rows;
        const groupTiles = game.groupTiles.get(srcTile.groupId) || [];
        const dirtyTileIds = new Set();

        if (isTrayTarget) {
            groupTiles.forEach(gt => {
                if (gt.id === gt.currentPos) return;
                const posInTray = total + game._trayTileCount;
                gt.currentPos = posInTray;
                game._trayTileCount++;
                dirtyTileIds.add(gt.id);
                const el = game.tileElements.get(gt.id);
                if (el) {
                    el.classList.add('folding-to-tray');
                    game.updateTileElementPosition(el, gt);
                    el.classList.remove('selected');
                    setTimeout(() => el.classList.remove('folding-to-tray'), 600);
                }
            });
            playSound('fold');
            game.compactTray();
            if (game._trayGridDirty) game.updateBoardSize();
            game.checkWin();
            game.updateOverlaps();
            game.updateGroups();
            
            if (game.isOnline && game.onlineManager && !game._isApplyingRemoteMove) {
                if (game.onlineMode === 'coop') {
                    game.onlineManager.sendCoopMove(srcTileId, boundedLeftPct, boundedTopPct, isTrayTarget, targetTrayPos, groupTiles.map(t => t.id));
                }
                const progress = game.getConnectionProgress();
                game.onlineManager.sendRaceProgress(progress.connected, progress.total, game.moves, game.seconds);
            }
            return;
        }

        let dx = 0, dy = 0;
        const wasInTray = srcTile.currentPos >= total;
        if (!wasInTray) { dx = boundedLeftPct - srcTile.boardX; dy = boundedTopPct - srcTile.boardY; }
        else { srcTile.boardX = boundedLeftPct; srcTile.boardY = boundedTopPct; }

        groupTiles.forEach(gt => {
            if (gt.id === gt.currentPos) return;
            if (!wasInTray) { gt.boardX += dx; gt.boardY += dy; }
            else {
                const correctSrc = game.getCorrectTilePosition(srcTile);
                const correctGt = game.getCorrectTilePosition(gt);
                gt.boardX = srcTile.boardX + (correctGt.x - correctSrc.x);
                gt.boardY = srcTile.boardY + (correctGt.y - correctSrc.y);
            }
            gt.currentPos = -2;
            dirtyTileIds.add(gt.id);
        });

        let snapped = false;
        const maxDim = game.boardContainer ? Math.max(game.boardContainer.clientWidth, game.boardContainer.clientHeight) : 800;
        const RELATIVE_MATCH_THRESHOLD = (45.0 / maxDim) * 100;
        let minRelDist = Infinity;
        let snapToTileDelta = { x: 0, y: 0 };
        for (const gt of groupTiles) {
            const correctGt = game.getCorrectTilePosition(gt);
            for (const oTile of game.tiles) {
                if (oTile.currentPos >= total || groupTiles.some(g => g.id === oTile.id)) continue;
                if (Math.abs(oTile.correctRow - gt.correctRow) + Math.abs(oTile.correctCol - gt.correctCol) !== 1) continue;
                const correctOTile = game.getCorrectTilePosition(oTile);
                const correctDiffX = correctOTile.x - correctGt.x;
                const correctDiffY = correctOTile.y - correctGt.y;
                const actualDiffX = oTile.boardX - gt.boardX;
                const actualDiffY = oTile.boardY - gt.boardY;
                const errX = actualDiffX - correctDiffX;
                const errY = actualDiffY - correctDiffY;
                const errDist = Math.hypot(errX, errY);
                if (errDist < minRelDist) { minRelDist = errDist; snapToTileDelta = { x: errX, y: errY }; }
            }
        }

        const shouldFlash = minRelDist < RELATIVE_MATCH_THRESHOLD;
        if (shouldFlash) {
            groupTiles.forEach(gt => { gt.boardX += snapToTileDelta.x; gt.boardY += snapToTileDelta.y; dirtyTileIds.add(gt.id); });
            const connectedGroups = new Map();
            const placedGroupId = groupTiles[0].groupId;
            connectedGroups.set(placedGroupId, { tiles: groupTiles });
            for (const gt of groupTiles) {
                for (const oTile of game.tiles) {
                    if (oTile.currentPos >= total || groupTiles.some(g => g.id === oTile.id)) continue;
                    const shouldAdjacent = Math.abs(oTile.correctRow - gt.correctRow) + Math.abs(oTile.correctCol - gt.correctCol) === 1;
                    if (!shouldAdjacent) continue;
                    
                    const correctOTile = game.getCorrectTilePosition(oTile);
                    const correctGt = game.getCorrectTilePosition(gt);
                    const correctDiffX = correctOTile.x - correctGt.x;
                    const correctDiffY = correctOTile.y - correctGt.y;
                    const actualDiffX = oTile.boardX - gt.boardX;
                    const actualDiffY = oTile.boardY - gt.boardY;
                    const errDist = Math.hypot(actualDiffX - correctDiffX, actualDiffY - correctDiffY);
                    
                    if (errDist > RELATIVE_MATCH_THRESHOLD) continue;
                    const oGroupId = oTile.groupId;
                    if (!connectedGroups.has(oGroupId)) connectedGroups.set(oGroupId, { tiles: game.tiles.filter(t => t.groupId === oGroupId) });
                }
            }
            const anchorGroupId = placedGroupId;
            const anchorGroup = connectedGroups.get(anchorGroupId);
            for (const [groupId, groupData] of connectedGroups) {
                if (groupId === anchorGroupId) continue;
                let totalShiftX = 0, totalShiftY = 0, matchCount = 0;
                for (const ct of groupData.tiles) {
                    for (const at of anchorGroup.tiles) {
                        const shouldAdjacent = Math.abs(ct.correctRow - at.correctRow) + Math.abs(ct.correctCol - at.correctCol) === 1;
                        if (!shouldAdjacent) continue;
                        const correctCt = game.getCorrectTilePosition(ct);
                        const correctAt = game.getCorrectTilePosition(at);
                        const idealDiffX = correctCt.x - correctAt.x;
                        const idealDiffY = correctCt.y - correctAt.y;
                        const idealCtX = at.boardX + idealDiffX;
                        const idealCtY = at.boardY + idealDiffY;
                        totalShiftX += idealCtX - ct.boardX;
                        totalShiftY += idealCtY - ct.boardY;
                        matchCount++;
                    }
                }
                if (matchCount > 0) {
                    const avgShiftX = totalShiftX / matchCount;
                    const avgShiftY = totalShiftY / matchCount;
                    groupData.tiles.forEach(t => { t.boardX += avgShiftX; t.boardY += avgShiftY; dirtyTileIds.add(t.id); });
                }
            }
            // Вспышка только по перетащенной детали (группе): подсвечивать
            // всю собранную группу дорого — на больших сборках это заметно
            // лагает.
            game.flashGroupTiles(groupTiles);
            playSound('correct');
            snapped = true;
        }
        if (!snapped) playSound('swap');

        game.updateGroups();
        dirtyTileIds.forEach(tileId => {
            const tile = game.tileById.get(tileId);
            if (tile) {
                const el = game.tileElements.get(tileId);
                if (el) { game.updateTileElementPosition(el, tile); el.classList.remove('selected'); }
            }
        });
        game._updatePosToTileMap();
        if (!(wasInTray && isTrayTarget)) { game.moves++; game.updateStats(); }
        game.compactTray();
        if (game._trayGridDirty) game.updateBoardSize();
        game.checkWin();
        game.updateOverlaps();

        if (game.isOnline && game.onlineManager && !game._isApplyingRemoteMove) {
            if (game.onlineMode === 'coop') {
                game.onlineManager.sendCoopMove(srcTileId, boundedLeftPct, boundedTopPct, isTrayTarget, targetTrayPos, groupTiles.map(t => t.id));
            }
            const progress = game.getConnectionProgress();
            game.onlineManager.sendRaceProgress(progress.connected, progress.total, game.moves, game.seconds);
        }
}
