import { getSnapPitchMultiplier, playSound } from './puzzleAudio';
import { shouldSkipConfetti } from './puzzleConfetti';
import type { TilePositionUpdate } from './puzzleDragLayout';
import type { PuzzleTileRef } from './puzzleSpriteCache';

export function onTileClick(game: any, tileId: number, e?: MouseEvent): void {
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
        if (selTile && tile && selTile.groupId === tile.groupId) {
            game.highlightGroup(game.selectedIdx, false);
            game.selectedIdx = null;
        } else if (selTile && tile) {
            if (selTile.currentPos >= total && tile.currentPos >= total) {
                const tempPos = selTile.currentPos;
                selTile.currentPos = tile.currentPos;
                tile.currentPos = tempPos;
                const updates: TilePositionUpdate[] = [];
                game.tiles.forEach((t: PuzzleTileRef) => {
                    const el = game.tileElements.get(t.id);
                    if (el) updates.push({ element: el, tile: t });
                });
                if (typeof game.batchUpdateTilePositions === 'function') {
                    game.batchUpdateTilePositions(updates);
                } else {
                    updates.forEach(({ element, tile: t }) => game.updateTileElementPosition(element, t));
                }
                game.highlightGroup(game.selectedIdx, false);
                game.selectedIdx = null;
                game.syncTrayFilterVisibility?.();
                game.updateProgressHUD?.();
                game.markResumeDirty?.();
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

export function highlightTile(game: any, tileId: number, select: boolean): void {
    const el = game.tileElements.get(tileId);
    if (el) {
        if (select) el.classList.add('selected');
        else el.classList.remove('selected');
    }
}

export function highlightGroup(game: any, tileId: number, select: boolean): void {
    const tile = game.getTileById(tileId);
    if (!tile) return;
    const groupTiles = game.getGroupTiles(tile.groupId);
    groupTiles.forEach((gt: any) => { game.highlightTile(gt.id, select); });
}

function getBoardDims(game: any): { w: number; h: number } {
    const w = (game.board && game.board.clientWidth) || (game.boardContainer && game.boardContainer.clientWidth) || 800;
    const h = (game.board && game.board.clientHeight) || (game.boardContainer && game.boardContainer.clientHeight) || 800;
    return { w, h };
}

function getSnapTolerancePx(game: any, dims: { w: number; h: number }): number {
    const cols = Math.max(1, game.cols || 1);
    const rows = Math.max(1, game.rows || 1);
    const minTilePx = Math.min(dims.w / cols, dims.h / rows);
    return Math.max(26, Math.min(48, Math.round(minTilePx * 0.45)));
}

function errPctToPx(dxPct: number, dyPct: number, dims: { w: number; h: number }): number {
    return Math.hypot((dxPct / 100) * dims.w, (dyPct / 100) * dims.h);
}

export function updateGroups(game: any): void {
    const total = game.cols * game.rows;

    const oldGroups = new Map<number, number>();
    game.tiles.forEach((t: any) => { oldGroups.set(t.id, t.groupId); });

    game.groupTiles = new Map();
    const correctPositions = new Map<number, { x: number; y: number }>();
    game.tiles.forEach((t: any) => { correctPositions.set(t.id, game.getCorrectTilePosition(t)); });

    game.tiles.forEach((t: any) => { t.groupId = t.id; });

    const parent: Record<number, number> = {};
    game.tiles.forEach((t: any) => { parent[t.id] = t.id; });
    const find = (i: number): number => { if (parent[i] === i) return i; parent[i] = find(parent[i]); return parent[i]; };
    const union = (i: number, j: number) => { const rootI = find(i); const rootJ = find(j); if (rootI !== rootJ) parent[rootI] = rootJ; };
    const boardDims = getBoardDims(game);
    const tolerancePx = getSnapTolerancePx(game, boardDims);

    const checkAdjacent = (t1: any, t2: any): boolean => {
        if (t1.currentPos >= total || t2.currentPos >= total) return false;
        const isCorrectAdjacent = (Math.abs(t1.correctRow - t2.correctRow) + Math.abs(t1.correctCol - t2.correctCol)) === 1;
        if (!isCorrectAdjacent) return false;
        const correctPos1 = correctPositions.get(t1.id)!;
        const correctPos2 = correctPositions.get(t2.id)!;
        const correctDiffX = correctPos2.x - correctPos1.x;
        const correctDiffY = correctPos2.y - correctPos1.y;
        const actualDiffX = t2.boardX - t1.boardX;
        const actualDiffY = t2.boardY - t1.boardY;
        const errPx = errPctToPx(actualDiffX - correctDiffX, actualDiffY - correctDiffY, boardDims);
        return errPx < tolerancePx;
    };
    game.tiles.forEach((tile: any) => {
        const row = tile.correctRow;
        const col = tile.correctCol;
        const neighborCandidates: any[] = [];
        if (col + 1 < game.cols) neighborCandidates.push(game.tileById.get(row * game.cols + (col + 1)));
        if (col - 1 >= 0) neighborCandidates.push(game.tileById.get(row * game.cols + (col - 1)));
        if (row + 1 < game.rows) neighborCandidates.push(game.tileById.get((row + 1) * game.cols + col));
        if (row - 1 >= 0) neighborCandidates.push(game.tileById.get((row - 1) * game.cols + col));
        neighborCandidates.forEach((neighbor) => {
            if (!neighbor) return;
            if (checkAdjacent(tile, neighbor)) union(tile.id, neighbor.id);
        });
    });
    game.tiles.forEach((t: any) => { t.groupId = find(t.id); });
    game.groupTiles = new Map();
    game.tiles.forEach((t: any) => {
        const groupId = t.groupId;
        if (!game.groupTiles.has(groupId)) game.groupTiles.set(groupId, []);
        game.groupTiles.get(groupId).push(t);
    });

    const groupMoveUpdates: TilePositionUpdate[] = [];
    game.groupTiles.forEach((groupTilesList: any[]) => {
        if (groupTilesList.length <= 1) return;
        const leaderTile = groupTilesList[0];
        const correctLeader = correctPositions.get(leaderTile.id)!;
        groupTilesList.forEach((t) => {
            if (t.id === leaderTile.id) return;
            const correctT = correctPositions.get(t.id)!;
            const idealDiffX = correctT.x - correctLeader.x;
            const idealDiffY = correctT.y - correctLeader.y;
            t.boardX = leaderTile.boardX + idealDiffX;
            t.boardY = leaderTile.boardY + idealDiffY;
            const el = game.tileElements.get(t.id);
            if (el) {
                groupMoveUpdates.push({ element: el, tile: t });
            }
        });
    });
    if (groupMoveUpdates.length > 0) {
        if (typeof game.batchUpdateTilePositions === 'function') {
            game.batchUpdateTilePositions(groupMoveUpdates);
        } else {
            groupMoveUpdates.forEach(({ element, tile }) => game.updateTileElementPosition(element, tile));
        }
    }

    const newlyConnectedTiles: any[] = [];
    game.tiles.forEach((t: any) => {
        const oldGroupId = oldGroups.get(t.id);
        const newGroupId = t.groupId;
        if (oldGroupId !== newGroupId) {
            newlyConnectedTiles.push(t);
        }
    });
    void newlyConnectedTiles;
}

export function getCorrectTilePosition(game: any, tile: any): { x: number; y: number } {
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

export function flashGroupTiles(game: any, groupTiles: any[], timeout = 600): void {
    groupTiles.forEach(gt => {
        const el: any = game.tileElements.get(gt.id);
        if (!el) return;
        el.classList.add('flash-green');
        clearTimeout(el._flashGreenTimer);
        el._flashGreenTimer = setTimeout(() => {
            el.classList.remove('flash-green');
            el._flashGreenTimer = null;
        }, timeout);
    });
}

export function isTileAtAbsoluteCorrectPosition(game: any, tile: any): boolean {
    const correctPos = game.getCorrectTilePosition(tile);
    const boardDims = getBoardDims(game);
    const tolerancePx = getSnapTolerancePx(game, boardDims);
    const distPx = errPctToPx(correctPos.x - tile.boardX, correctPos.y - tile.boardY, boardDims);
    return distPx < tolerancePx;
}

export function getConnectionProgress(game: any): { connected: number; total: number; pct: number } {
    if (!game.tiles || game.tiles.length === 0) return { connected: 0, total: 0, pct: 0 };
    const totalTiles = game.cols * game.rows;
    const groupCount = game.groupTiles ? game.groupTiles.size : totalTiles;
    const connections = totalTiles - groupCount;
    const maxConnections = totalTiles - 1;
    const pct = maxConnections > 0 ? Math.round((connections / maxConnections) * 100) : 0;
    return { connected: connections, total: maxConnections, pct };
}

export function placeGroupComplex(game: any, srcTileId: number, targetLeftPct: number, targetTopPct: number, isTrayTarget: boolean, targetTrayPos: number): void {
    const srcTile = game.tileById.get(srcTileId) || null;
    if (!srcTile || !game.isPlaying || game.isSolving || game.hasWon) return;
    const boundedLeftPct = targetLeftPct;
    const boundedTopPct = targetTopPct;
    const total = game.cols * game.rows;
    const groupTiles: any[] = game.groupTiles.get(srcTile.groupId) || [];
    const dirtyTileIds = new Set<number>();

    if (isTrayTarget) {
        let movedFromBoard = false;
        groupTiles.forEach(gt => {
            if (gt.id === gt.currentPos) return;
            if (gt.currentPos < total) {
                const posInTray = total + game._trayTileCount;
                gt.currentPos = posInTray;
                game._trayTileCount++;
                movedFromBoard = true;
            }
            dirtyTileIds.add(gt.id);
            const el = game.tileElements.get(gt.id);
            if (el) {
                el.classList.add('folding-to-tray');
                game.updateTileElementPosition(el, gt);
                el.classList.remove('selected');
                setTimeout(() => {
                    el.classList.remove('folding-to-tray');
                    game.updateLibraryButtonState?.();
                }, 600);
            }
        });
        game.updateLibraryButtonState?.();
        playSound('fold');
        if (movedFromBoard) {
            game.compactTray();
            if (game._trayGridDirty) game.updateBoardSize();
        }
        game._updatePosToTileMap();
        game.checkWin();
        game.updateOverlaps();
        game.updateGroups();
        game.syncTrayFilterVisibility?.();
        game.updateProgressHUD?.();
        if (movedFromBoard) game.markResumeDirty?.();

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

    // O(1) coordinate lookup helper (uses direct row*cols+col id map with fallback map)
    let fallbackCoordMap: Map<string, PuzzleTileRef> | null = null;
    const getTileAtCoord = (row: number, col: number): PuzzleTileRef | null => {
        if (row < 0 || col < 0 || row >= game.rows || col >= game.cols) return null;
        const fast = game.tileById ? game.tileById.get(row * game.cols + col) : null;
        if (fast && fast.correctRow === row && fast.correctCol === col) return fast;
        if (!fallbackCoordMap) {
            fallbackCoordMap = new Map();
            for (const t of game.tiles) {
                fallbackCoordMap.set(`${t.correctRow}:${t.correctCol}`, t);
            }
        }
        return fallbackCoordMap.get(`${row}:${col}`) || null;
    };

    const neighborOffsets: ReadonlyArray<[number, number]> = [
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
    ];
    const groupTileIdSet = new Set<number>(groupTiles.map((g) => g.id));

    let snapped = false;
    const boardDims = getBoardDims(game);
    const snapTolerancePx = getSnapTolerancePx(game, boardDims);
    let minRelDistPx = Infinity;
    let snapToTileDelta = { x: 0, y: 0 };
    for (const gt of groupTiles) {
        const correctGt = game.getCorrectTilePosition(gt);
        for (const [dr, dc] of neighborOffsets) {
            const oTile = getTileAtCoord(gt.correctRow + dr, gt.correctCol + dc);
            if (!oTile || oTile.currentPos >= total || groupTileIdSet.has(oTile.id)) continue;
            const correctOTile = game.getCorrectTilePosition(oTile);
            const correctDiffX = correctOTile.x - correctGt.x;
            const correctDiffY = correctOTile.y - correctGt.y;
            const actualDiffX = oTile.boardX - gt.boardX;
            const actualDiffY = oTile.boardY - gt.boardY;
            const errX = actualDiffX - correctDiffX;
            const errY = actualDiffY - correctDiffY;
            const errDistPx = errPctToPx(errX, errY, boardDims);
            if (errDistPx < minRelDistPx) {
                minRelDistPx = errDistPx;
                snapToTileDelta = { x: errX, y: errY };
            }
        }
    }

    const shouldFlash = minRelDistPx < snapTolerancePx;
    if (shouldFlash) {
        groupTiles.forEach(gt => { gt.boardX += snapToTileDelta.x; gt.boardY += snapToTileDelta.y; dirtyTileIds.add(gt.id); });
        const seamTileIds = new Set<number>();
        const connectedGroups = new Map<number, { tiles: any[] }>();
        const placedGroupId = groupTiles[0].groupId;
        connectedGroups.set(placedGroupId, { tiles: groupTiles });
        for (const gt of groupTiles) {
            const correctGt = game.getCorrectTilePosition(gt);
            for (const [dr, dc] of neighborOffsets) {
                const oTile = getTileAtCoord(gt.correctRow + dr, gt.correctCol + dc);
                if (!oTile || oTile.currentPos >= total || groupTileIdSet.has(oTile.id)) continue;
                const correctOTile = game.getCorrectTilePosition(oTile);
                const correctDiffX = correctOTile.x - correctGt.x;
                const correctDiffY = correctOTile.y - correctGt.y;
                const actualDiffX = oTile.boardX - gt.boardX;
                const actualDiffY = oTile.boardY - gt.boardY;
                const errDistPx = errPctToPx(actualDiffX - correctDiffX, actualDiffY - correctDiffY, boardDims);
                if (errDistPx > snapTolerancePx) continue;
                seamTileIds.add(gt.id);
                seamTileIds.add(oTile.id);
                const oGroupId = oTile.groupId;
                if (!connectedGroups.has(oGroupId)) {
                    const existingGroup = game.groupTiles?.get(oGroupId);
                    connectedGroups.set(oGroupId, {
                        tiles: existingGroup || game.tiles.filter((t: any) => t.groupId === oGroupId),
                    });
                }
            }
        }
        const anchorGroupId = placedGroupId;
        const anchorGroup = connectedGroups.get(anchorGroupId)!;
        const anchorTileIds = new Set<number>(anchorGroup.tiles.map((t) => t.id));
        for (const [groupId, groupData] of connectedGroups) {
            if (groupId === anchorGroupId) continue;
            let totalShiftX = 0, totalShiftY = 0, matchCount = 0;
            for (const ct of groupData.tiles) {
                const correctCt = game.getCorrectTilePosition(ct);
                for (const [dr, dc] of neighborOffsets) {
                    const at = getTileAtCoord(ct.correctRow + dr, ct.correctCol + dc);
                    if (!at || !anchorTileIds.has(at.id)) continue;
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
        const nowMs = Date.now();
        if (typeof game._lastSnapTime === 'number' && nowMs - game._lastSnapTime < 6000) {
            game._snapStreak = Math.min(6, (game._snapStreak || 0) + 1);
        } else {
            game._snapStreak = 0;
        }
        game._lastSnapTime = nowMs;

        const isLiteMode = Boolean(game.lowPowerMode || game.puzzlePerfMode || game.reducedMotion || shouldSkipConfetti());

        game.flashGroupTiles(groupTiles);
        if (!isLiteMode && seamTileIds.size > 0) {
            seamTileIds.forEach((id) => {
                const el = game.tileElements?.get(id) as (HTMLElement & { _seamFlashTimer?: ReturnType<typeof setTimeout> | null }) | undefined;
                if (!el) return;
                el.classList.remove('puzzle-tile--seam-flash');
                void el.offsetWidth;
                el.classList.add('puzzle-tile--seam-flash');
                if (el._seamFlashTimer) clearTimeout(el._seamFlashTimer);
                el._seamFlashTimer = setTimeout(() => {
                    el.classList.remove('puzzle-tile--seam-flash');
                    el._seamFlashTimer = null;
                }, 460);
            });
        }
        const snapProgress = typeof game.getConnectionProgress === 'function' ? game.getConnectionProgress() : null;
        const progressRatio = snapProgress && snapProgress.total > 0 ? snapProgress.connected / snapProgress.total : 0;
        const pitch = getSnapPitchMultiplier({ progressRatio, streak: game._snapStreak || 0 });
        playSound('correct', { progressRatio, streak: game._snapStreak || 0, pitch });
        snapped = true;
    }
    if (!snapped) playSound('swap');

    game.updateGroups();
    const dirtyUpdates: TilePositionUpdate[] = [];
    dirtyTileIds.forEach(tileId => {
        const tile = game.tileById.get(tileId);
        if (tile) {
            const el = game.tileElements.get(tileId);
            if (el) {
                el.classList.remove('selected');
                dirtyUpdates.push({ element: el, tile });
            }
        }
    });
    if (dirtyUpdates.length > 0) {
        if (typeof game.batchUpdateTilePositions === 'function') {
            game.batchUpdateTilePositions(dirtyUpdates);
        } else {
            dirtyUpdates.forEach(({ element, tile }) => game.updateTileElementPosition(element, tile));
        }
    }
    game._updatePosToTileMap();
    if (!(wasInTray && isTrayTarget)) { game.moves++; game.updateStats(); }
    game.compactTray();
    if (game._trayGridDirty) game.updateBoardSize();
    game.checkWin();
    game.updateOverlaps();
    game.syncTrayFilterVisibility?.();
    game.updateProgressHUD?.();
    game.markResumeDirty?.();

    if (game.isOnline && game.onlineManager && !game._isApplyingRemoteMove) {
        if (game.onlineMode === 'coop') {
            game.onlineManager.sendCoopMove(srcTileId, boundedLeftPct, boundedTopPct, isTrayTarget, targetTrayPos, groupTiles.map(t => t.id));
        }
        const progress = game.getConnectionProgress();
        game.onlineManager.sendRaceProgress(progress.connected, progress.total, game.moves, game.seconds);
    }
}
