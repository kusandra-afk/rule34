import { playSound } from './puzzleAudio';
import type { PuzzleTileRef } from './puzzleSpriteCache';
import {
    buildVisualTrayPositionMap,
    getTrayFilter,
    getVisibleTrayTiles,
} from './puzzleDesktopTools';

export function getTrayGrid(game: any) {
    if (game._cachedTrayGrid && !game._trayGridDirty) return game._cachedTrayGrid;
    const colW = 100 / game.cols;
    const F = 1.80;
    const isDesktop = window.innerWidth >= 900;
    const rawTrayCount = game._trayTileCount || 0;
    const hasFilter = typeof game.tiles !== 'undefined' && getTrayFilter(game) !== 'all';
    const trayCount = hasFilter ? getVisibleTrayTiles(game).length : rawTrayCount;
    let trayWidthPct = 100;
    let trayCols: number;
    const desiredTrayCellW = colW * 1.4;
    if (isDesktop) {
        trayWidthPct = 100;
        const trayW = (game._layoutTrayRect && game._layoutTrayRect.width)
            || (game.trayDiv && game.trayDiv.clientWidth)
            || Math.min(400, Math.max(310, window.innerWidth * 0.25));
        const minPieceW = 62;
        const maxTrayCols = Math.max(2, Math.min(6, Math.floor(trayW / minPieceW)));
        if (trayW >= 360) trayCols = Math.min(maxTrayCols, 4);
        else trayCols = Math.min(maxTrayCols, 3);
        if (trayCount > 0 && trayCount <= 6) trayCols = Math.min(trayCols, Math.max(2, trayCount));
    } else {
        trayWidthPct = 100;
        const trayW = (game._layoutTrayRect && game._layoutTrayRect.width)
            || (game.trayDiv && game.trayDiv.clientWidth)
            || 360;
        const trayH = Math.max(140, game._mobileTrayH
            || (game._layoutTrayRect && game._layoutTrayRect.height)
            || 260);
        const count = Math.max(1, trayCount);
        const avgTileHToW = (game._boardHToW || 1) * (game.cols / game.rows);
        const maxCols = 8;
        const minPieceW = 44;
        let best = 0;
        for (let c = 2; c <= maxCols; c++) {
            const pieceW = trayW / c - 4;
            if (pieceW < minPieceW) break;
            const rows = Math.ceil(count / c);
            const needH = rows * (pieceW * avgTileHToW + 4) + 8;
            if (needH <= trayH * 1.6) { best = c; break; }
        }
        if (!best) {
            for (let c = 2; c <= maxCols; c++) {
                if (trayW / c - 4 >= minPieceW) best = c;
            }
        }
        trayCols = Math.max(2, best || 2);
    }
    if (game.trayColsUser !== null && game.trayColsUser >= 2) {
        const minCellW = isDesktop ? 8 : 6;
        const maxAllowed = Math.max(2, Math.floor(trayWidthPct / minCellW));
        trayCols = Math.min(game.trayColsUser, maxAllowed);
    }
    const trayCellW = trayWidthPct / trayCols;
    const boardHToW = game._boardHToW || 1;
    const avgTileHToW = boardHToW * (game.cols / game.rows);
    const trayCellH = trayCellW * avgTileHToW;
    let scaleFactor = 1.1;
    if (trayCount > 0) {
        const baseCapacity = trayCols * 4;
        if (trayCount > baseCapacity) {
            const maxDim = Math.max(game.cols, game.rows);
            const reductionRate = maxDim >= 7 ? 0.01 : 0.015;
            const minScale = maxDim >= 7 ? 0.85 : 0.7;
            scaleFactor = Math.max(minScale, 1.1 - (trayCount - baseCapacity) * reductionRate);
        }
    }
    if (game.trayColsUser !== null) {
        const autoCols = isDesktop
            ? Math.max(2, Math.min(6, Math.ceil(Math.sqrt(Math.max(1, trayCount)))))
            : Math.max(2, Math.min(Math.floor(95 / Math.max(6, desiredTrayCellW)), Math.ceil(Math.sqrt(Math.max(1, trayCount)))));
        const ratio = autoCols / trayCols;
        scaleFactor = Math.min(1.3, Math.max(0.6, scaleFactor * Math.sqrt(ratio)));
    }
    game._cachedTrayGrid = { trayCellW, trayCellH, trayCols, scaleFactor, F, isDesktop, trayWidthPct };
    game._trayGridDirty = false;
    return game._cachedTrayGrid;
}

export function updateDragTargetHighlight(game: any, pos: number): void {
    if (pos === game.lastDragTarget) return;
    game.clearDragHighlight();
    game.lastDragTarget = pos;
    const targetTile = game._posToTileMap.get(pos);
    if (targetTile && targetTile.id !== game.draggedTileId) {
        const el = game.tileElements.get(targetTile.id);
        if (el) el.classList.add('drag-target');
    }
}

export function clearDragHighlight(game: any): void {
    game._cachedBoardRect = null;
    game._cachedTrayRect = null;
    if (game.lastDragTarget !== null) {
        const targetTile = game._posToTileMap.get(game.lastDragTarget);
        if (targetTile) {
            const el = game.tileElements.get(targetTile.id);
            if (el) el.classList.remove('drag-target');
        }
        game.lastDragTarget = null;
    }
}

export function updatePosToTileMap(game: any): void {
    game._posToTileMap.clear();
    game.tiles.forEach((tile: any) => { game._posToTileMap.set(tile.currentPos, tile); });
}

export function getPosFromCoords(game: any, clientX: number, clientY: number): number {
    let rect: DOMRect | null = game._cachedBoardRect;
    if (!rect && game.board) {
        rect = game.board.getBoundingClientRect();
        game._cachedBoardRect = rect;
    }
    if (!rect) return -1;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const xPct = (x / rect.width) * 100;
    const yPct = (y / rect.height) * 100;
    const clampedX = game.clampBoardPercent(xPct);
    const clampedY = game.clampBoardPercent(yPct);
    let targetPos = -1;
    const { trayCols, isDesktop, trayWidthPct } = game.getTrayGrid();

    let trayRect: DOMRect | null = game._cachedTrayRect;
    if (!trayRect && game.trayDiv) {
        trayRect = game.trayDiv.getBoundingClientRect();
        game._cachedTrayRect = trayRect;
    }

    const total = game.cols * game.rows;
    const isInDesktopTray = isDesktop && (
        (trayRect && clientX >= trayRect.left - 8 && clientX <= trayRect.right + 8 && clientY >= trayRect.top - 8 && clientY <= trayRect.bottom + 8) ||
        (!trayRect && clampedX < -4 && clampedX >= -(trayWidthPct + 8))
    );

    if (isInDesktopTray) {
        if (trayRect) {
            const trayScrollY = game.trayDiv ? game.trayDiv.scrollTop : 0;
            const trayXPx = clientX - trayRect.left;
            const trayYPx = clientY - trayRect.top + trayScrollY;

            const cellWidthPx = trayRect.width / trayCols;
            const gapBetween = 4;
            const tileWidthPx = Math.max(20, cellWidthPx - gapBetween);
            const boardHToW = game._boardHToW || 1;
            const avgTileHToW = boardHToW * (game.cols / game.rows);
            const trayRowHeightPx = tileWidthPx * avgTileHToW;

            const c = Math.floor(trayXPx / cellWidthPx);
            const r = Math.floor(trayYPx / (trayRowHeightPx + gapBetween));

            if (c >= 0 && c < trayCols && r >= 0) {
                const pos = r * trayCols + c;
                if (getTrayFilter(game) !== 'all') {
                    const visible = getVisibleTrayTiles(game);
                    const matched = visible[pos];
                    targetPos = matched ? matched.currentPos : (total + (game._trayTileCount || visible.length));
                } else {
                    targetPos = (pos >= 0 && pos < total) ? (total + pos) : (total * 2);
                }
            } else {
                targetPos = total * 2;
            }
        }
    } else if (!isDesktop && game.trayDiv && trayRect && (() => {
        if (game.bottomDock && game.bottomDock.classList.contains('puzzle-bottom-dock--collapsed')) return false;
        const isBoardBottom = Boolean(game.card && game.card.classList.contains('puzzle-card--board-bottom') && !game._boardTall);
        return isBoardBottom
            ? (clientY >= trayRect.top - 12 && clientY <= trayRect.bottom + 4)
            : (clientY >= trayRect.top - 20);
    })()) {
        const trayScrollY = game.trayDiv ? game.trayDiv.scrollTop : 0;
        const trayXPx = clientX - trayRect.left;
        const trayYPx = clientY - trayRect.top + trayScrollY;

        const cellWidthPx = trayRect.width / trayCols;
        const gapBetween = 4;
        const tileWidthPx = Math.max(20, cellWidthPx - gapBetween);
        const boardHToW = game._boardHToW || 1;
        const avgTileHToW = boardHToW * (game.cols / game.rows);
        const trayRowHeightPx = tileWidthPx * avgTileHToW;

        const c = Math.floor(trayXPx / cellWidthPx);
        const r = Math.floor(trayYPx / (trayRowHeightPx + gapBetween));

        if (c >= 0 && c < trayCols && r >= 0) {
            const pos = r * trayCols + c;
            targetPos = (pos >= 0 && pos < total) ? (total + pos) : (total * 2);
        } else {
            targetPos = total * 2;
        }
    } else if (clampedY >= -10 && clampedY <= 110 && clampedX >= -10 && clampedX <= 110) {
        const normX = clampedX / 100;
        const normY = clampedY / 100;
        const c = Math.min(game.cols - 1, Math.max(0, Math.floor(normX * game.cols)));
        const r = Math.min(game.rows - 1, Math.max(0, Math.floor(normY * game.rows)));
        targetPos = r * game.cols + c;
    }
    return targetPos;
}

export function handleAutoScroll(game: any, clientY: number): void {
    const boardRect = game.boardContainer ? game.boardContainer.getBoundingClientRect() : (game.board ? game.board.getBoundingClientRect() : null);
    if (!boardRect) return;

    const isDesktop = window.innerWidth >= 900;
    let scrollContainer = game.card || game.overlay;
    if (isDesktop && game.card) {
        const rightPanel = game.card.querySelector('.puzzle-right-panel');
        if (rightPanel) scrollContainer = rightPanel;
    }
    if (!scrollContainer) return;

    const trayRect = game.trayDiv ? game.trayDiv.getBoundingClientRect() : null;

    const threshold = 60;
    const maxSpeed = 20;
    let speed = 0;

    const isTallMobile = Boolean(game._boardTall && !isDesktop && game.bottomDock);
    const dockTop = isTallMobile ? game.bottomDock.getBoundingClientRect().top : window.innerHeight;
    const visibleBottom = isTallMobile ? dockTop : window.innerHeight;
    const inTray = trayRect && (
        isTallMobile
            ? (clientY > dockTop + 8)
            : (clientY >= trayRect.top - 10 && clientY <= trayRect.bottom + 10)
    );

    let bottomEdge = boardRect.bottom;
    if (trayRect && !isDesktop && !isTallMobile) {
        bottomEdge = Math.max(boardRect.bottom, trayRect.bottom);
    }

    if (!inTray) {
        if (clientY >= 0 && clientY <= threshold) {
            if (boardRect.top < 5 && scrollContainer.scrollTop > 2) {
                const ratio = (threshold - clientY) / threshold;
                speed = -maxSpeed * Math.pow(Math.max(0, Math.min(1, ratio)), 1.5);
            }
        } else if (clientY >= visibleBottom - threshold && clientY <= visibleBottom + (isTallMobile ? 8 : 0)) {
            const canScrollFromDrag = isTallMobile ? true : !game._dragStartedInTray;
            if (canScrollFromDrag && bottomEdge > visibleBottom + 5) {
                const maxScroll = scrollContainer.scrollHeight - scrollContainer.clientHeight;
                if (scrollContainer.scrollTop < maxScroll - 2) {
                    const clampedY = Math.min(clientY, visibleBottom);
                    const ratio = (threshold - (visibleBottom - clampedY)) / threshold;
                    speed = maxSpeed * Math.pow(Math.max(0, Math.min(1, ratio)), 1.5);
                }
            }
        }
    }

    game._currentScrollSpeed = speed;

    if (Math.abs(speed) > 0.1) {
        if (!game.autoScrollInterval) {
            game.autoScrollInterval = setInterval(() => {
                const isDesk = window.innerWidth >= 900;
                let activeScrollContainer = game.card || game.overlay;
                if (isDesk && game.card) {
                    const rightPanel = game.card.querySelector('.puzzle-right-panel');
                    if (rightPanel) activeScrollContainer = rightPanel;
                }
                if (activeScrollContainer && game._currentScrollSpeed) {
                    const rect = game.boardContainer ? game.boardContainer.getBoundingClientRect() : (game.board ? game.board.getBoundingClientRect() : null);
                    if (game._currentScrollSpeed < 0) {
                        if (rect && rect.top >= 5) {
                            game.stopAutoScroll();
                            return;
                        }
                    }
                    if (game._currentScrollSpeed > 0) {
                        const isDesk2 = window.innerWidth >= 900;
                        const tallMob = Boolean(game._boardTall && !isDesk2 && game.bottomDock);
                        const visBottom = tallMob ? game.bottomDock.getBoundingClientRect().top : window.innerHeight;
                        const tRect = game.trayDiv ? game.trayDiv.getBoundingClientRect() : null;
                        let bEdge = rect ? rect.bottom : 0;
                        if (rect && tRect && !isDesk2 && !tallMob) {
                            bEdge = Math.max(rect.bottom, tRect.bottom);
                        }
                        if (rect && bEdge <= visBottom + 5) {
                            game.stopAutoScroll();
                            return;
                        }
                    }
                    activeScrollContainer.scrollBy(0, game._currentScrollSpeed);
                }
            }, 16);
        }
    } else {
        game.stopAutoScroll();
    }
}

export function stopAutoScroll(game: any): void {
    if (game.autoScrollInterval) {
        clearInterval(game.autoScrollInterval);
        game.autoScrollInterval = null;
    }
    game._currentScrollSpeed = 0;
}

export function clampDragPointToBoard(game: any, clientX: number, clientY: number): { x: number; y: number } {
    let rect: DOMRect | null = game._cachedBoardRect;
    if (!rect && game.board) {
        rect = game.board.getBoundingClientRect();
        game._cachedBoardRect = rect;
    }
    if (!rect) return { x: clientX, y: clientY };
    return { x: Math.min(Math.max(clientX, rect.left), rect.right), y: Math.min(Math.max(clientY, rect.top), rect.bottom) };
}

export function clampBoardPercent(value: number): number { return Math.min(110, Math.max(-10, value)); }

export function clampTilePositionToBoard(game: any, leftPct: number, topPct: number, tile: any) {
    const tileData = game.getTileJigsawShape(tile.correctRow, tile.correctCol);
    const widthPct = tileData.tileW * 100 * 1.8;
    const heightPct = tileData.tileH * 100 * 1.8;
    const padding = 8;
    const maxLeft = Math.max(0, 100 - widthPct + padding);
    const maxTop = Math.max(0, 100 - heightPct + padding);
    return { leftPct: Math.min(Math.max(leftPct, -padding), maxLeft), topPct: Math.min(Math.max(topPct, -padding), maxTop) };
}

export interface TilePositionUpdate {
    element: HTMLElement;
    tile: PuzzleTileRef;
    skipAnimation?: boolean;
}

interface LayoutBoardHost {
    cols: number;
    rows: number;
    board?: HTMLElement | null;
    trayDiv?: HTMLElement | null;
    tiles?: Array<{ id: number; correctRow: number; correctCol: number; currentPos: number; groupId: number; boardX: number; boardY: number }>;
    _trayFilter?: 'all' | 'edge' | 'center';
    _layoutBoardRect?: { width: number; height: number } | null;
    _layoutTrayRect?: { width: number; height: number } | null;
    _boardHToW?: number;
    _suppressLayoutReads?: boolean;
    lowPowerMode?: boolean;
    reducedMotion?: boolean;
    puzzlePerfMode?: boolean;
    getTrayGrid: () => { trayCols: number };
    getTileJigsawShape: (r: number, c: number) => { tileW: number; tileH: number };
}

function getLayoutBoardRect(game: LayoutBoardHost): { width: number; height: number } {
    const boardRect = game._layoutBoardRect || (game.board ? game.board.getBoundingClientRect() : { width: 0, height: 0 });
    if (game.board && !game._layoutBoardRect) game._layoutBoardRect = boardRect;
    return boardRect;
}

function getLayoutTrayWidth(game: LayoutBoardHost, boardRect: { width: number; height: number }): number {
    if (game._layoutTrayRect) return game._layoutTrayRect.width;
    if (game.trayDiv) {
        const rect = game.trayDiv.getBoundingClientRect();
        game._layoutTrayRect = rect;
        return rect.width;
    }
    return boardRect.width;
}

function applyTilePositionStyles(
    game: LayoutBoardHost,
    element: HTMLElement,
    tile: PuzzleTileRef,
    total: number,
    boardRect: { width: number; height: number },
    trayWidth: number,
    visualTrayPosMap: Map<number, number> | null
): void {
    const F = 1.80;
    const isTray = tile.currentPos >= total;

    if (isTray) {
        if (game.trayDiv && element.parentElement !== game.trayDiv) game.trayDiv.appendChild(element);
        const mappedPos = visualTrayPosMap?.get(tile.id);
        const pos = Math.max(0, (mappedPos !== undefined ? mappedPos : tile.currentPos) - total);
        const grid = game.getTrayGrid();
        const trayCols = grid.trayCols;
        const r = Math.floor(pos / trayCols);
        const c = pos % trayCols;
        const gapBetween = 4;
        const cellWidthPx = trayWidth / trayCols;
        const tileWidthPx = Math.max(20, cellWidthPx - gapBetween);
        const boardHToW = (boardRect.width > 0 && boardRect.height > 0) ? boardRect.height / boardRect.width : (game._boardHToW || 1);
        const avgTileHToW = boardHToW * (game.cols / game.rows);
        const trayRowHeightPx = tileWidthPx * avgTileHToW;
        const tileData = game.getTileJigsawShape(tile.correctRow, tile.correctCol);
        const exactTileHToW = (boardRect.height > 0 && boardRect.width > 0) ? (boardRect.height * tileData.tileH) / (boardRect.width * tileData.tileW) : avgTileHToW;
        const exactTileHeightPx = tileWidthPx * exactTileHToW;

        const leftPx = c * cellWidthPx + (cellWidthPx - tileWidthPx) / 2;
        const topPx = r * (trayRowHeightPx + gapBetween) + gapBetween / 2 + Math.max(0, (trayRowHeightPx - exactTileHeightPx) / 2);

        element.style.left = `${leftPx.toFixed(1)}px`;
        element.style.top = `${topPx.toFixed(1)}px`;
        element.style.width = `${tileWidthPx.toFixed(1)}px`;
        element.style.height = `${exactTileHeightPx.toFixed(1)}px`;
        element.style.transform = '';
        element.style.transformOrigin = '0 0';
        element.style.setProperty('--tile-z', '1');
    } else {
        if (game.board && element.parentElement !== game.board) game.board.appendChild(element);
        const leftPx = (tile.boardX / 100) * (boardRect.width || 1);
        const topPx = (tile.boardY / 100) * (boardRect.height || 1);
        const tileData = game.getTileJigsawShape(tile.correctRow, tile.correctCol);
        const widthPx = (boardRect.width || 1) * tileData.tileW * F;
        const heightPx = (boardRect.height || 1) * tileData.tileH * F;
        element.style.width = `${widthPx.toFixed(1)}px`;
        element.style.height = `${heightPx.toFixed(1)}px`;
        element.style.left = `${leftPx.toFixed(1)}px`;
        element.style.top = `${topPx.toFixed(1)}px`;
        element.style.transform = '';
        element.style.transformOrigin = '0 0';
        element.style.setProperty('--tile-z', tile.currentPos === tile.id ? '2' : '3');
    }
}

export function batchUpdateTilePositions(
    game: LayoutBoardHost,
    updates: TilePositionUpdate[],
    skipAnimation = false
): void {
    if (!updates || updates.length === 0) return;

    const total = game.cols * game.rows;
    const boardRect = getLayoutBoardRect(game);
    const hasTrayTarget = updates.some((u) => u.tile.currentPos >= total);
    const trayWidth = hasTrayTarget ? getLayoutTrayWidth(game, boardRect) : boardRect.width;
    const hasTrayFilter = hasTrayTarget && Array.isArray(game.tiles) && (game._trayFilter === 'edge' || game._trayFilter === 'center');
    const visualTrayPosMap = hasTrayFilter ? buildVisualTrayPositionMap(game) : null;
    const isLiteMode = Boolean(game.lowPowerMode || game.puzzlePerfMode);
    const osReducedMotion = Boolean(
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
    const skipForReduced = osReducedMotion || (Boolean(game.reducedMotion) && !isLiteMode);
    const globalCanAnimate = !skipAnimation && !game._suppressLayoutReads && !skipForReduced;

    // Phase 1: Batch ALL DOM geometry reads before mutating styles
    const snapshots: Array<{
        element: HTMLElement;
        tile: PuzzleTileRef;
        oldTransition: string;
        beforeRect: DOMRect | null;
        canAnimate: boolean;
    }> = new Array(updates.length);

    for (let i = 0; i < updates.length; i++) {
        const { element, tile, skipAnimation: itemSkip } = updates[i];
        const canAnimate = globalCanAnimate && !itemSkip && element.isConnected;
        snapshots[i] = {
            element,
            tile,
            oldTransition: element.style.transition,
            beforeRect: canAnimate ? element.getBoundingClientRect() : null,
            canAnimate,
        };
    }

    // Phase 2: Batch ALL DOM writes without interleaved layout reads
    for (let i = 0; i < snapshots.length; i++) {
        const snap = snapshots[i];
        snap.element.style.setProperty('transition', 'none');
        applyTilePositionStyles(game, snap.element, snap.tile, total, boardRect, trayWidth, visualTrayPosMap);
    }

    // Phase 3: Batch ALL post-write rect reads, then launch FLIP animations
    const pendingAnims: Array<{ element: HTMLElement; dx: number; dy: number; sx: number; sy: number }> = [];
    for (let i = 0; i < snapshots.length; i++) {
        const snap = snapshots[i];
        if (!snap.canAnimate || !snap.beforeRect) continue;
        const afterRect = snap.element.getBoundingClientRect();
        if (
            Math.abs(snap.beforeRect.left - afterRect.left) > 1 ||
            Math.abs(snap.beforeRect.top - afterRect.top) > 1 ||
            Math.abs(snap.beforeRect.width - afterRect.width) > 1
        ) {
            pendingAnims.push({
                element: snap.element,
                dx: snap.beforeRect.left - afterRect.left,
                dy: snap.beforeRect.top - afterRect.top,
                sx: snap.beforeRect.width / (afterRect.width || 1),
                sy: snap.beforeRect.height / (afterRect.height || 1),
            });
        }
    }

    for (let i = 0; i < pendingAnims.length; i++) {
        const a = pendingAnims[i];
        a.element.animate([
            { transform: `translate(${a.dx}px, ${a.dy}px) scale(${a.sx}, ${a.sy})` },
            { transform: 'translate(0px, 0px) scale(1, 1)' },
        ], {
            duration: isLiteMode ? 320 : 540,
            easing: isLiteMode ? 'cubic-bezier(0.22, 1, 0.36, 1)' : 'cubic-bezier(0.34, 1.56, 0.64, 1)',
        });
    }

    // Restore transitions in a single batched rAF instead of N separate callbacks
    requestAnimationFrame(() => {
        for (let i = 0; i < snapshots.length; i++) {
            const snap = snapshots[i];
            if (!snap.oldTransition || snap.oldTransition === 'none') {
                snap.element.style.removeProperty('transition');
            } else {
                snap.element.style.setProperty('transition', snap.oldTransition);
            }
        }
    });
}

export function updateTileElementPosition(game: any, element: HTMLElement, tile: any, skipAnimation = false): void {
    batchUpdateTilePositions(game, [{ element, tile, skipAnimation }], skipAnimation);
}

export function swapTiles(game: any, id1: number, id2: number, skipStats = false): void {
    game._trayGridDirty = true;
    const t1 = game.tileById.get(id1) || null;
    const t2 = game.tileById.get(id2) || null;
    if (!t1 || !t2) return;
    if (!skipStats && (t1.id === t1.currentPos || t2.id === t2.currentPos)) return;
    const temp = t1.currentPos;
    t1.currentPos = t2.currentPos;
    t2.currentPos = temp;
    const el1 = game.tileElements.get(id1);
    const el2 = game.tileElements.get(id2);
    if (el1) { game.updateTileElementPosition(el1, t1); el1.classList.remove('selected'); }
    if (el2) { game.updateTileElementPosition(el2, t2); el2.classList.remove('selected'); }
    playSound('swap');
    if (!skipStats) { game.moves++; game.updateStats(); game.compactTray(); game.updateBoardSize(); game.checkWin(); game.updateOverlaps(); game.markResumeDirty?.(); }
    game.updateGroups();
}

export function compactTray(game: any): void {
    game._trayGridDirty = true;
    const total = game.cols * game.rows;
    const trayTiles = game.tiles.filter((t: any) => t.currentPos >= total);
    trayTiles.sort((a: any, b: any) => a.currentPos - b.currentPos);
    trayTiles.forEach((tile: any, index: number) => { tile.currentPos = total + index; });
    game._trayTileCount = trayTiles.length;
}

export function getTileEdgeInfo(game: any, tile: any) {
    const trueRow = Math.floor(tile.id / game.cols);
    const trueCol = tile.id % game.cols;
    let extendsRight = false, hasHoleRight = false;
    if (trueCol < game.cols - 1) { const seam = game.vertSeams[trueRow] && game.vertSeams[trueRow][trueCol]; if (seam) { extendsRight = (seam.dir === -1); hasHoleRight = (seam.dir === 1); } }
    let extendsLeft = false, hasHoleLeft = false;
    if (trueCol > 0) { const seam = game.vertSeams[trueRow] && game.vertSeams[trueRow][trueCol - 1]; if (seam) { extendsLeft = (seam.dir === 1); hasHoleLeft = (seam.dir === -1); } }
    let extendsDown = false, hasHoleBottom = false;
    if (trueRow < game.rows - 1) { const seam = game.horizSeams[trueRow] && game.horizSeams[trueRow][trueCol]; if (seam) { extendsDown = (seam.dir === 1); hasHoleBottom = (seam.dir === -1); } }
    let extendsUp = false, hasHoleTop = false;
    if (trueRow > 0) { const seam = game.horizSeams[trueRow - 1] && game.horizSeams[trueRow - 1][trueCol]; if (seam) { extendsUp = (seam.dir === -1); hasHoleTop = (seam.dir === 1); } }
    return { trueRow, trueCol, extendsRight, hasHoleRight, extendsLeft, hasHoleLeft, extendsDown, hasHoleBottom, extendsUp, hasHoleTop };
}

export function updateOverlaps(game: any): void {
    if (!game.board) return;
    if (game._overlapFrame) return;
    game._overlapFrame = requestAnimationFrame(() => { game._overlapFrame = null; game._updateOverlapsNow(); });
}

export function updateOverlapsNow(_game: any): void {
    // Red flash effect removed per user request
}
