import { playSound } from './puzzleAudio';
import type { TilePositionUpdate } from './puzzleDragLayout';
import {
    buildPuzzleSpriteCache,
    cloneTileVisualForDrag,
    disposePuzzleSpriteCache,
    pathStrToCssPolygon,
    type PuzzleSpriteHost,
    type PuzzleTileRef,
} from './puzzleSpriteCache';
import {
    syncTrayTileFilterVisibility,
    updateProgressHUD,
} from './puzzleDesktopTools';

type BoardDynamicProps = Record<string, any>;
type RenderBoardHost = PuzzleSpriteHost & BoardDynamicProps;
type ReadyBoardHost = Omit<PuzzleSpriteHost, 'cols' | 'rows' | 'tiles' | 'board' | 'boardContainer'> & {
    cols: number;
    rows: number;
    tiles: PuzzleTileRef[];
    board: HTMLElement;
    boardContainer: HTMLElement;
} & BoardDynamicProps;

function isPuzzlePerfMode(): boolean {
    try {
        return (
            localStorage.getItem('r34_puzzle_perf_mode') === 'true' ||
            localStorage.getItem('r34_low_power_mode') === 'true'
        );
    } catch {
        return false;
    }
}

function populateSvgFallbackTile(
    game: ReadyBoardHost,
    element: HTMLElement,
    tile: PuzzleTileRef,
    isPerfMode: boolean
): void {
    const clipId = `clip-${game.gameId}-${tile.id}`;
    const tileData = game.getTileJigsawShape(tile.correctRow, tile.correctCol);
    const normalizedPath = tileData.pathStr;

    element.classList.remove('puzzle-tile--sprite');
    element.classList.add('puzzle-tile--svg');
    element.style.setProperty('clip-path', `url(#${clipId})`);
    element.style.setProperty('-webkit-clip-path', `url(#${clipId})`);

    let clipPath = document.getElementById(clipId) as SVGClipPathElement | null;
    if (!clipPath) {
        clipPath = document.createElementNS('http://www.w3.org/2000/svg', 'clipPath');
        clipPath.setAttribute('id', clipId);
        clipPath.setAttribute('clipPathUnits', 'objectBoundingBox');
        const pathElem = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        pathElem.setAttribute('d', normalizedPath);
        clipPath.appendChild(pathElem);
        game.svgDefsContainer.appendChild(clipPath);
    }

    const numSpan = element.querySelector('.puzzle-tile-num');

    // Remove any existing visual nodes before inserting SVG fallback markup
    Array.from(element.children).forEach((child) => {
        if (child !== numSpan) child.remove();
    });

    const clipper = document.createElement('div');
    clipper.className = 'puzzle-tile-clipper';

    const imgWrap = document.createElement('div');
    imgWrap.className = 'puzzle-tile-img';
    const boardWRel = 1 / (tileData.tileW * tileData.F);
    const boardHRel = 1 / (tileData.tileH * tileData.F);
    const leftRel = (tileData.P - tileData.xMin / tileData.tileW) / tileData.F;
    const topRel = (tileData.P - tileData.yMin / tileData.tileH) / tileData.F;
    imgWrap.style.setProperty('width', `calc(100% * ${boardWRel.toFixed(6)})`);
    imgWrap.style.setProperty('height', `calc(100% * ${boardHRel.toFixed(6)})`);
    imgWrap.style.setProperty('left', `calc(100% * ${leftRel.toFixed(6)})`);
    imgWrap.style.setProperty('top', `calc(100% * ${topRel.toFixed(6)})`);

    const tileImg = document.createElement('img');
    tileImg.src = game.tileDisplayUrl || game.displayUrl || game.imgUrl;
    tileImg.className = 'puzzle-tile-img-el';
    tileImg.decoding = 'async';
    tileImg.onerror = () => {
        if (tileImg.src !== game.imgUrl) {
            tileImg.src = game.imgUrl;
        }
    };
    tileImg.setAttribute('draggable', 'false');
    imgWrap.appendChild(tileImg);
    clipper.appendChild(imgWrap);

    if (numSpan) {
        element.insertBefore(clipper, numSpan);
    } else {
        element.appendChild(clipper);
    }

    const maxDim = Math.max(game.cols, game.rows);
    if (!isPerfMode) {
        const outlineSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        outlineSvg.setAttribute('class', 'puzzle-tile-outline');
        outlineSvg.setAttribute('viewBox', '0 0 1 1');
        outlineSvg.setAttribute('preserveAspectRatio', 'none');

        const strokeLight = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        strokeLight.setAttribute('class', 'stroke-light');
        strokeLight.setAttribute('d', normalizedPath);
        strokeLight.setAttribute('fill', 'none');
        strokeLight.setAttribute('transform', 'translate(-0.002, -0.002)');
        strokeLight.setAttribute('stroke', 'rgba(255,255,255,0.38)');
        strokeLight.setAttribute('stroke-width', maxDim > 8 ? '0.8' : '1.3');
        strokeLight.setAttribute('vector-effect', 'non-scaling-stroke');
        strokeLight.setAttribute('stroke-linejoin', 'round');
        strokeLight.setAttribute('stroke-linecap', 'round');
        outlineSvg.appendChild(strokeLight);

        const strokeDark = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        strokeDark.setAttribute('class', 'stroke-dark');
        strokeDark.setAttribute('d', normalizedPath);
        strokeDark.setAttribute('fill', 'none');
        strokeDark.setAttribute('transform', 'translate(0.002, 0.002)');
        strokeDark.setAttribute('stroke', 'rgba(0,0,0,0.42)');
        strokeDark.setAttribute('stroke-width', maxDim > 8 ? '0.75' : '1.2');
        strokeDark.setAttribute('vector-effect', 'non-scaling-stroke');
        strokeDark.setAttribute('stroke-linejoin', 'round');
        strokeDark.setAttribute('stroke-linecap', 'round');
        outlineSvg.appendChild(strokeDark);

        const shading = document.createElement('div');
        shading.className = 'puzzle-tile-shading';

        if (numSpan) {
            element.insertBefore(outlineSvg, numSpan);
            element.insertBefore(shading, numSpan);
        } else {
            element.appendChild(outlineSvg);
            element.appendChild(shading);
        }
    } else if (maxDim < 8) {
        const outlineSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        outlineSvg.setAttribute('class', 'puzzle-tile-outline');
        outlineSvg.setAttribute('viewBox', '0 0 1 1');
        outlineSvg.setAttribute('preserveAspectRatio', 'none');

        const strokeDark = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        strokeDark.setAttribute('class', 'stroke-dark');
        strokeDark.setAttribute('d', normalizedPath);
        strokeDark.setAttribute('fill', 'none');
        strokeDark.setAttribute('stroke', 'rgba(0,0,0,0.5)');
        strokeDark.setAttribute('stroke-width', '1.0');
        strokeDark.setAttribute('vector-effect', 'non-scaling-stroke');
        strokeDark.setAttribute('stroke-linejoin', 'round');
        outlineSvg.appendChild(strokeDark);

        if (numSpan) {
            element.insertBefore(outlineSvg, numSpan);
        } else {
            element.appendChild(outlineSvg);
        }
    } else {
        game.board?.classList.add('perf-mode');
        const flash = document.createElement('div');
        flash.className = 'puzzle-tile-flash';
        if (numSpan) {
            element.insertBefore(flash, numSpan);
        } else {
            element.appendChild(flash);
        }
    }
}

function attachSpriteCanvasToTile(
    game: RenderBoardHost,
    element: HTMLElement,
    tile: PuzzleTileRef,
    sprite: HTMLCanvasElement | HTMLImageElement,
    isPerfMode: boolean
): void {
    element.classList.remove('puzzle-tile--svg');
    element.classList.add('puzzle-tile--sprite');
    const tileData = game.getTileJigsawShape(tile.correctRow, tile.correctCol);
    const cssPoly = pathStrToCssPolygon(tileData.pathStr);
    if (cssPoly) {
        element.style.setProperty('clip-path', cssPoly);
        element.style.setProperty('-webkit-clip-path', cssPoly);
    }

    const numSpan = element.querySelector('.puzzle-tile-num');
    Array.from(element.children).forEach((child) => {
        if (child !== numSpan) child.remove();
    });

    sprite.className = 'puzzle-tile-sprite';
    sprite.setAttribute('aria-hidden', 'true');
    if (numSpan) {
        element.insertBefore(sprite, numSpan);
    } else {
        element.appendChild(sprite);
    }

    if (isPerfMode) {
        game.board?.classList.add('perf-mode');
    }
}

export async function refreshBoardTileSprites(rawGame: RenderBoardHost): Promise<void> {
    if (!rawGame || !rawGame.board || !rawGame.cols || !rawGame.rows || !Array.isArray(rawGame.tiles) || rawGame.tiles.length === 0) return;
    const game = rawGame as ReadyBoardHost;
    const isPerfMode = isPuzzlePerfMode();
    const targetUrl = game.tileDisplayUrl || game.displayUrl || game.imgUrl || '';

    if (game.isGif || !targetUrl) {
        disposePuzzleSpriteCache(game);
        game.svgDefsContainer?.replaceChildren();
        game.tiles.forEach((tile: PuzzleTileRef) => {
            const el = game.tileElements.get(tile.id);
            if (el) populateSvgFallbackTile(game, el, tile, isPerfMode);
        });
        return;
    }

    const token = (game._spriteBuildToken = (game._spriteBuildToken || 0) + 1);
    const activeGameId = game.gameId;
    const result = await buildPuzzleSpriteCache(game, targetUrl, isPerfMode);

    // Ignore stale async build after board reset / new game / destroy
    if (!game.board || token !== game._spriteBuildToken || game.gameId !== activeGameId) {
        return;
    }

    if (!result || result.sprites.size === 0) {
        disposePuzzleSpriteCache(game);
        game.svgDefsContainer?.replaceChildren();
        game.tiles.forEach((tile: PuzzleTileRef) => {
            const el = game.tileElements.get(tile.id);
            if (el) populateSvgFallbackTile(game, el, tile, isPerfMode);
        });
        return;
    }

    const preparedSprites = await Promise.all(
        Array.from(result.sprites, async ([tileId, canvas]) => {
            const blob = await new Promise<Blob | null>((resolve) => {
                try {
                    canvas.toBlob(resolve, 'image/png');
                } catch {
                    resolve(null);
                }
            });
            if (!blob) {
                return { tileId, element: canvas, objectUrl: null };
            }

            let objectUrl: string;
            try {
                objectUrl = URL.createObjectURL(blob);
            } catch {
                return { tileId, element: canvas, objectUrl: null };
            }

            const image = document.createElement('img');
            image.className = 'puzzle-tile-sprite';
            image.alt = '';
            image.setAttribute('aria-hidden', 'true');
            image.draggable = false;
            image.decoding = 'async';
            image.src = objectUrl;
            return { tileId, element: image, objectUrl };
        })
    );
    await Promise.all(
        preparedSprites.map(({ element }) => (
            element instanceof HTMLImageElement
                ? element.decode().catch(() => undefined)
                : Promise.resolve()
        ))
    );
    const spriteObjectUrls = preparedSprites.flatMap(({ objectUrl }) => (
        objectUrl ? [objectUrl] : []
    ));

    // Ignore stale async encode/decode after board reset / new game / destroy
    if (!game.board || token !== game._spriteBuildToken || game.gameId !== activeGameId) {
        if (typeof URL.revokeObjectURL === 'function') {
            spriteObjectUrls.forEach((url) => URL.revokeObjectURL(url));
        }
        return;
    }

    disposePuzzleSpriteCache(game);
    game.svgDefsContainer?.replaceChildren();
    game.tileSprites = result.sprites;
    game._spriteObjectUrls = spriteObjectUrls;
    game._spriteSourceUrl = result.sourceUrl;
    game._spriteBitmap = result.bitmap;

    const spriteElements = new Map(
        preparedSprites.map(({ tileId, element }) => [tileId, element] as const)
    );
    game.tiles.forEach((tile: PuzzleTileRef) => {
        const el = game.tileElements.get(tile.id);
        const sprite = spriteElements.get(tile.id);
        if (el && sprite) {
            attachSpriteCanvasToTile(game, el, tile, sprite, result.isPerfMode);
        }
    });
}

function createDragGroupContainer(
    game: RenderBoardHost,
    tile: PuzzleTileRef,
    groupTiles: PuzzleTileRef[],
    boardRect: DOMRect | null,
    originX: number,
    originY: number
): HTMLDivElement {
    const groupContainer = document.createElement('div');
    const osReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isLiteDrag = isPuzzlePerfMode() || Boolean(game.lowPowerMode || game.reducedMotion || osReducedMotion);
    groupContainer.id = 'puzzle-drag-clone';
    groupContainer.className = isLiteDrag
        ? 'puzzle-drag-clone puzzle-drag-clone--perf'
        : 'puzzle-drag-clone puzzle-drag-clone--lifted';
    groupContainer.style.setProperty('width', boardRect ? `${boardRect.width}px` : '0px');
    groupContainer.style.setProperty('height', boardRect ? `${boardRect.height}px` : '0px');

    const F = 1.80;
    const tileDataInner = game.getTileJigsawShape(tile.correctRow, tile.correctCol);
    const mainTileW = boardRect ? (tileDataInner.tileW * F * boardRect.width) : 0;
    const mainTileH = boardRect ? (tileDataInner.tileH * F * boardRect.height) : 0;
    const offsetX = mainTileW / 2;
    const offsetY = mainTileH / 2;
    groupContainer.dataset.offsetX = String(offsetX);
    groupContainer.dataset.offsetY = String(offsetY);

    groupTiles.forEach((gt) => {
        const el = game.tileElements.get(gt.id);
        if (!el) return;
        const clone = cloneTileVisualForDrag(el, game, gt.id);
        const savedClip = el.style.getPropertyValue('clip-path') || '';
        const savedWebkitClip = el.style.getPropertyValue('-webkit-clip-path') || '';
        clone.className = el.classList.contains('puzzle-tile--sprite')
            ? 'puzzle-tile puzzle-tile--sprite puzzle-drag-clone-tile'
            : 'puzzle-tile puzzle-tile--svg puzzle-drag-clone-tile';
        clone.removeAttribute('style');
        if (savedClip) clone.style.setProperty('clip-path', savedClip);
        if (savedWebkitClip) clone.style.setProperty('-webkit-clip-path', savedWebkitClip);
        const gtData = game.getTileJigsawShape(gt.correctRow, gt.correctCol);
        clone.style.setProperty('width', `${gtData.tileW * F * 100}%`);
        clone.style.setProperty('height', `${gtData.tileH * F * 100}%`);
        clone.style.setProperty('left', `${gt.boardX - tile.boardX}%`);
        clone.style.setProperty('top', `${gt.boardY - tile.boardY}%`);
        groupContainer.appendChild(clone);
    });

    groupContainer.style.setProperty('left', '0');
    groupContainer.style.setProperty('top', '0');
    groupContainer.style.setProperty(
        'transform',
        `translate3d(${(originX - offsetX).toFixed(1)}px, ${(originY - offsetY).toFixed(1)}px, 0)`
    );
    document.body.appendChild(groupContainer);
    return groupContainer;
}

export function renderBoard(rawGame: RenderBoardHost): void {
    if (!rawGame.board || !rawGame.boardContainer || !rawGame.cols || !rawGame.rows || !Array.isArray(rawGame.tiles)) return;
    const game = rawGame as ReadyBoardHost;
    if (game.trayDiv) {
        game.trayDiv.querySelectorAll('.puzzle-tile').forEach((el: Element) => el.remove());
    }
    disposePuzzleSpriteCache(game);
    game._spriteBuildToken = (game._spriteBuildToken || 0) + 1;

    game.board.replaceChildren();
    game.board.classList.remove('perf-mode');
    game.tileElements.clear();
    game.svgDefsContainer?.replaceChildren();

    const isPerfMode = isPuzzlePerfMode();
    if (isPerfMode) {
        game.board.classList.add('perf-mode');
    }

    const boardChildren = document.createDocumentFragment();
    const boardRatio = (game.cols && game.rows) ? (game.cols / game.rows) : (game.aspectRatio || 1.0);
    const bWidth = game.board.clientWidth || game.boardContainer.clientWidth || 480;
    const bHeight = game.board.clientHeight || Math.round(bWidth / boardRatio) || 480;
    game.board.style.setProperty('--bw', `${bWidth}px`);
    game.board.style.setProperty('--bh', `${bHeight}px`);
    if (bWidth > 0 && bHeight > 0) {
        game._boardHToW = bHeight / bWidth;
    }

    const gridSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    gridSvg.setAttribute('class', 'puzzle-grid-mesh');
    gridSvg.setAttribute('viewBox', `0 0 ${game.cols} ${game.rows}`);
    gridSvg.setAttribute('preserveAspectRatio', 'none');
    for (let i = 1; i < game.rows; i++) {
        const hLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        hLine.setAttribute('x1', '0');
        hLine.setAttribute('y1', (game.gridY[i] * game.rows).toString());
        hLine.setAttribute('x2', game.cols.toString());
        hLine.setAttribute('y2', (game.gridY[i] * game.rows).toString());
        hLine.setAttribute('stroke', 'rgba(255,255,255,0.22)');
        hLine.setAttribute('stroke-width', '0.04');
        hLine.setAttribute('stroke-dasharray', '0.1 0.1');
        gridSvg.appendChild(hLine);
    }
    for (let i = 1; i < game.cols; i++) {
        const vLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        vLine.setAttribute('x1', (game.gridX[i] * game.cols).toString());
        vLine.setAttribute('y1', '0');
        vLine.setAttribute('x2', (game.gridX[i] * game.cols).toString());
        vLine.setAttribute('y2', game.rows.toString());
        vLine.setAttribute('stroke', 'rgba(255,255,255,0.22)');
        vLine.setAttribute('stroke-width', '0.04');
        vLine.setAttribute('stroke-dasharray', '0.1 0.1');
        gridSvg.appendChild(vLine);
    }
    boardChildren.appendChild(gridSvg);

    const initialUpdates: TilePositionUpdate[] = [];
    const maxDelay = 0.65;

    (game.tiles || []).forEach((tile: PuzzleTileRef) => {
        const tileData = game.getTileJigsawShape(tile.correctRow, tile.correctCol);
        const widthExpanded = tileData.tileW * 100 * tileData.F;
        const heightExpanded = tileData.tileH * 100 * tileData.F;

        const element = document.createElement('div');
        element.className = `puzzle-tile ${game.isGif ? 'puzzle-tile--svg' : 'puzzle-tile--sprite'}${game.showNumbersActive ? ' show-num' : ''}`;
        element.dataset.tileId = String(tile.id);
        element.setAttribute('draggable', 'false');
        element.style.touchAction = (game.status === 'playing') ? 'none' : 'auto';
        game.tileElements.set(tile.id, element);

        const rowDelay = game.rows > 1 ? (tile.correctRow / (game.rows - 1)) * maxDelay : 0;
        element.style.setProperty('--row-delay', `${rowDelay}s`);
        element.style.setProperty('width', `${widthExpanded.toFixed(5)}%`);
        element.style.setProperty('height', `${heightExpanded.toFixed(5)}%`);

        const numSpan = document.createElement('span');
        numSpan.className = 'puzzle-tile-num';
        numSpan.textContent = String(tile.id + 1);
        element.appendChild(numSpan);

        if (game.isGif) {
            populateSvgFallbackTile(game, element, tile, isPerfMode);
        } else {
            const cssPoly = pathStrToCssPolygon(tileData.pathStr);
            if (cssPoly) {
                element.style.setProperty('clip-path', cssPoly);
                element.style.setProperty('-webkit-clip-path', cssPoly);
            }
        }

        element.onmouseenter = () => {
            if (!game.isPlaying || game.isSolving || game.isHintActive) return;
            const groupTiles: any[] = game.groupTiles.get(tile.groupId) || [];
            groupTiles.forEach((gt) => {
                const el = game.tileElements.get(gt.id);
                if (el && el !== element) el.classList.add('group-hover');
            });
        };
        element.onmouseleave = () => {
            const groupTiles: any[] = game.groupTiles.get(tile.groupId) || [];
            groupTiles.forEach((gt) => {
                const el = game.tileElements.get(gt.id);
                if (el) el.classList.remove('group-hover');
            });
        };

        let lastClickTime = 0;
        element.onclick = (e) => {
            e.stopPropagation();
            if (game.status !== 'playing') return;
            if (game._dragSuppressNextClick) {
                game._dragSuppressNextClick = false;
                return;
            }
            if (game.isTileRemoteLocked(tile.id)) return;
            const now = Date.now();
            if (now - lastClickTime < 300) {
                if (game.isPlaying && !game.isSolving && !game.isHintActive && tile.id !== tile.currentPos) {
                    const total = game.cols * game.rows;
                    if (tile.currentPos < total) {
                        const trayTiles = game.tiles.filter((t: any) => t.currentPos >= total);
                        const targetPos = total + trayTiles.length;
                        tile.currentPos = targetPos;
                        playSound('fold');
                        element.classList.add('folding-to-tray');
                        game.updateLibraryButtonState?.();
                        game.updateTileElementPosition(element, tile);
                        game.compactTray();
                        game.updateBoardSize();
                        game.updateOverlaps();
                        game.updateGroups();
                        syncTrayTileFilterVisibility(game as any);
                        updateProgressHUD(game as any);
                        game.markResumeDirty?.();
                        setTimeout(() => {
                            element.classList.remove('folding-to-tray');
                            game.updateLibraryButtonState?.();
                        }, 600);
                    }
                }
                lastClickTime = 0;
                return;
            }
            lastClickTime = now;
            game.onTileClick(tile.id, e);
        };

        element.onmousedown = (e) => {
            if (game.status !== 'playing') return;
            if (!game.isPlaying || game.isSolving || game.isHintActive || tile.id === tile.currentPos || e.button !== 0 || game.isTileRemoteLocked(tile.id)) return;
            e.preventDefault();
            e.stopPropagation();
            game._cachedBoardRect = game.board ? game.board.getBoundingClientRect() : null;
            game.draggedTileId = tile.id;
            game._dragSuppressNextClick = false;
            game._desktopDragState = { tileId: tile.id, startX: e.clientX, startY: e.clientY, moved: false };
            const groupTiles: any[] = game.groupTiles?.get(tile.groupId) || game.tiles.filter((t: any) => t.groupId === tile.groupId);
            groupTiles.forEach((gt) => {
                const el = game.tileElements.get(gt.id);
                if (el) el.style.opacity = '0.4';
            });
            createDragGroupContainer(game, tile, groupTiles, game._cachedBoardRect, e.clientX, e.clientY);

            game._desktopDragMoveHandler = (moveEvent: MouseEvent) => {
                if (!game._desktopDragState || game._desktopDragState.tileId !== tile.id) return;
                const dx = moveEvent.clientX - game._desktopDragState.startX;
                const dy = moveEvent.clientY - game._desktopDragState.startY;
                if (!game._desktopDragState.moved && Math.hypot(dx, dy) > 4) {
                    game._desktopDragState.moved = true;
                    game._dragSuppressNextClick = true;
                }
                if (!game._desktopDragState.moved) return;
                moveEvent.preventDefault();
                if (game._dragRAFId) cancelAnimationFrame(game._dragRAFId);
                game._dragRAFId = requestAnimationFrame(() => {
                    const clone = document.getElementById('puzzle-drag-clone');
                    if (clone) {
                        const oX = parseFloat(clone.dataset.offsetX || '0');
                        const oY = parseFloat(clone.dataset.offsetY || '0');
                        const clampedPoint = game.clampDragPointToBoard(moveEvent.clientX, moveEvent.clientY);
                        clone.style.transform = `translate3d(${(clampedPoint.x - oX).toFixed(1)}px, ${(clampedPoint.y - oY).toFixed(1)}px, 0)`;
                    }
                    const targetPos = game.getPosFromCoords(moveEvent.clientX, moveEvent.clientY);
                    game.updateDragTargetHighlight(targetPos);
                    game._dragRAFId = null;

                    if (game.isOnline && game.onlineMode === 'coop' && game.onlineManager && clone) {
                        const now = Date.now();
                        if (now - game._lastDragEmitTime > 40) {
                            const rect = game._cachedBoardRect;
                            if (rect) {
                                const oX = parseFloat(clone.dataset.offsetX || '0');
                                const oY = parseFloat(clone.dataset.offsetY || '0');
                                const clampedPoint = game.clampDragPointToBoard(moveEvent.clientX, moveEvent.clientY);
                                const leftPct = ((clampedPoint.x - oX - rect.left) / rect.width) * 100;
                                const topPct = ((clampedPoint.y - oY - rect.top) / rect.height) * 100;
                                const groupTileIds = (game.groupTiles?.get(tile.groupId) || []).map((t: any) => t.id);
                                game.onlineManager.sendCoopDrag(tile.id, leftPct, topPct, groupTileIds);
                                game._lastDragEmitTime = now;
                            }
                        }
                    }
                });
            };

            game._desktopDragUpHandler = (upEvent: MouseEvent) => {
                const state = game._desktopDragState;
                const grpTiles: any[] = game.groupTiles?.get(tile.groupId) || game.tiles.filter((t: any) => t.groupId === tile.groupId);
                grpTiles.forEach((gt) => {
                    const el = game.tileElements.get(gt.id);
                    if (el) el.style.opacity = '1';
                });
                if (state && state.tileId === tile.id) {
                    if (state.moved) {
                        const targetPos = game.getPosFromCoords(upEvent.clientX, upEvent.clientY);
                        const rect = game.board ? game.board.getBoundingClientRect() : null;
                        const clone = document.getElementById('puzzle-drag-clone');
                        let isTrayTarget = false;
                        const total = game.cols * game.rows;
                        if (targetPos >= total) isTrayTarget = true;
                        else if (tile.currentPos >= total && rect && (
                            upEvent.clientX < rect.left - 24 || upEvent.clientX > rect.right + 24 ||
                            upEvent.clientY < rect.top - 24 || upEvent.clientY > rect.bottom + 24
                        )) {
                            isTrayTarget = true;
                        }
                        let leftPct = 0, topPct = 0;
                        if (rect && clone) {
                            const oX = parseFloat(clone.dataset.offsetX || '0');
                            const oY = parseFloat(clone.dataset.offsetY || '0');
                            const clampedPoint = game.clampDragPointToBoard(upEvent.clientX, upEvent.clientY);
                            leftPct = ((clampedPoint.x - oX - rect.left) / rect.width) * 100;
                            topPct = ((clampedPoint.y - oY - rect.top) / rect.height) * 100;
                        } else if (rect) {
                            const clampedPoint = game.clampDragPointToBoard(upEvent.clientX, upEvent.clientY);
                            leftPct = ((clampedPoint.x - rect.left) / rect.width) * 100 - 10;
                            topPct = ((clampedPoint.y - rect.top) / rect.height) * 100 - 10;
                        }
                        game.placeGroupComplex(game.draggedTileId, leftPct, topPct, isTrayTarget, targetPos);
                    } else {
                        game._dragSuppressNextClick = false;
                    }
                }
                game.draggedTileId = null;
                const clone = document.getElementById('puzzle-drag-clone');
                if (clone) clone.remove();
                game.clearDragHighlight();
                game._cachedBoardRect = null;
                game._desktopDragState = null;
                if (game._desktopDragMoveHandler) window.removeEventListener('mousemove', game._desktopDragMoveHandler);
                if (game._desktopDragUpHandler) window.removeEventListener('mouseup', game._desktopDragUpHandler);
                game._desktopDragMoveHandler = null;
                game._desktopDragUpHandler = null;
                if (game._dragRAFId) {
                    cancelAnimationFrame(game._dragRAFId);
                    game._dragRAFId = null;
                }
            };

            const dragSignal = game._uiAbortController?.signal;
            window.addEventListener('mousemove', game._desktopDragMoveHandler, dragSignal ? { passive: false, signal: dragSignal } : { passive: false });
            window.addEventListener('mouseup', game._desktopDragUpHandler, dragSignal ? { passive: false, signal: dragSignal } : { passive: false });
        };

        let touchStartX = 0, touchStartY = 0, touchMoveStarted = false;
        element.addEventListener('touchstart', (e: TouchEvent) => {
            if (game.status !== 'playing') return;
            if (!game.isPlaying || game.isSolving || game.isHintActive || tile.id === tile.currentPos || game.isTileRemoteLocked(tile.id)) return;
            if (!e.touches || e.touches.length > 1) return;
            const touch = e.touches[0];
            if (!touch) return;
            touchStartX = touch.clientX;
            touchStartY = touch.clientY;
            game._lastTouchY = touch.clientY;

            const trayRect = game.trayDiv ? game.trayDiv.getBoundingClientRect() : null;
            game._dragStartedInTray = !!(trayRect && touch.clientY >= trayRect.top - 10 && touch.clientY <= trayRect.bottom + 10);

            touchMoveStarted = false;
            e.stopPropagation();
        }, { passive: true });

        element.addEventListener('touchmove', (e: TouchEvent) => {
            if (game.status !== 'playing') return;
            if (!e.touches || e.touches.length === 0) return;
            const touch = e.touches[0];
            if (!touch) return;
            const dx = touch.clientX - touchStartX;
            const dy = touch.clientY - touchStartY;
            if (!touchMoveStarted && Math.hypot(dx, dy) > 5) {
                if (!game.isPlaying || game.isSolving || game.isHintActive || tile.id === tile.currentPos || game.isTileRemoteLocked(tile.id)) return;
                touchMoveStarted = true;
                game._cachedBoardRect = game.board.getBoundingClientRect();
                game.draggedTileId = tile.id;
                const groupTiles: any[] = game.groupTiles?.get(tile.groupId) || game.tiles.filter((t: any) => t.groupId === tile.groupId);
                groupTiles.forEach((gt) => {
                    const el = game.tileElements.get(gt.id);
                    if (el) el.style.opacity = '0.4';
                });
                createDragGroupContainer(game, tile, groupTiles, game._cachedBoardRect, touchStartX, touchStartY);
            }
            if (touchMoveStarted && game.draggedTileId === tile.id) {
                if (e.cancelable) e.preventDefault();

                const currentY = touch.clientY;
                game._lastTouchY = currentY;

                if (game._dragStartedInTray) {
                    const boardRect = game.boardContainer ? game.boardContainer.getBoundingClientRect() : (game.board ? game.board.getBoundingClientRect() : null);
                    if (boardRect) {
                        const visibleBoardBottom = Math.min(boardRect.bottom, window.innerHeight);
                        if (currentY < visibleBoardBottom - 60) {
                            game._dragStartedInTray = false;
                        }
                    }
                }

                game.handleAutoScroll(currentY);

                if (game._dragRAFId) cancelAnimationFrame(game._dragRAFId);
                game._dragRAFId = requestAnimationFrame(() => {
                    const clone = document.getElementById('puzzle-drag-clone');
                    if (clone) {
                        const oX = parseFloat(clone.dataset.offsetX || '0');
                        const oY = parseFloat(clone.dataset.offsetY || '0');
                        const clampedPoint = game.clampDragPointToBoard(touch.clientX, touch.clientY);
                        clone.style.transform = `translate3d(${(clampedPoint.x - oX).toFixed(1)}px, ${(clampedPoint.y - oY).toFixed(1)}px, 0)`;
                        const targetPos = game.getPosFromCoords(touch.clientX, touch.clientY);
                        game.updateDragTargetHighlight(targetPos);

                        if (game.isOnline && game.onlineMode === 'coop' && game.onlineManager) {
                            const now = Date.now();
                            if (now - game._lastDragEmitTime > 40) {
                                const rect = game._cachedBoardRect;
                                if (rect) {
                                    const leftPct = ((clampedPoint.x - oX - rect.left) / rect.width) * 100;
                                    const topPct = ((clampedPoint.y - oY - rect.top) / rect.height) * 100;
                                    const groupTileIds = (game.groupTiles?.get(tile.groupId) || []).map((t: any) => t.id);
                                    game.onlineManager.sendCoopDrag(tile.id, leftPct, topPct, groupTileIds);
                                    game._lastDragEmitTime = now;
                                }
                            }
                        }
                    }
                    game._dragRAFId = null;
                });
            }
        }, { passive: false });

        element.addEventListener('touchend', (e: TouchEvent) => {
            if (game.status !== 'playing') return;
            game.stopAutoScroll();
            game._lastTouchY = null;
            game._dragStartedInTray = false;
            if (game.draggedTileId !== tile.id) {
                touchMoveStarted = false;
                return;
            }
            if (touchMoveStarted) {
                e.preventDefault();
                e.stopPropagation();
                const touch = (e.changedTouches && e.changedTouches[0]) || (e.touches && e.touches[0]);
                const clientX = touch ? touch.clientX : touchStartX;
                const clientY = touch ? touch.clientY : touchStartY;
                const groupTiles: any[] = game.groupTiles?.get(tile.groupId) || game.tiles.filter((t: any) => t.groupId === tile.groupId);
                groupTiles.forEach((gt) => {
                    const el = game.tileElements.get(gt.id);
                    if (el) el.style.opacity = '1';
                });
                game._cachedBoardRect = null;
                const clone = document.getElementById('puzzle-drag-clone');
                const targetPos = game.getPosFromCoords(clientX, clientY);
                const rect = game.board.getBoundingClientRect();
                let isTrayTarget = false;
                const total = game.cols * game.rows;
                if (targetPos >= total) isTrayTarget = true;
                else if (tile.currentPos >= total && rect && (
                    clientX < rect.left - 24 || clientX > rect.right + 24 ||
                    clientY < rect.top - 24 || clientY > rect.bottom + 24
                )) {
                    isTrayTarget = true;
                }
                let leftPct: number, topPct: number;
                if (clone) {
                    const oX = parseFloat(clone.dataset.offsetX || '0') || 0;
                    const oY = parseFloat(clone.dataset.offsetY || '0') || 0;
                    const clampedPoint = game.clampDragPointToBoard(clientX, clientY);
                    leftPct = ((clampedPoint.x - oX - rect.left) / rect.width) * 100;
                    topPct = ((clampedPoint.y - oY - rect.top) / rect.height) * 100;
                } else {
                    const clampedPoint = game.clampDragPointToBoard(clientX, clientY);
                    leftPct = ((clampedPoint.x - rect.left) / rect.width) * 100 - 10;
                    topPct = ((clampedPoint.y - rect.top) / rect.height) * 100 - 10;
                }
                game.placeGroupComplex(game.draggedTileId, leftPct, topPct, isTrayTarget, targetPos);
                game.draggedTileId = null;
                if (clone) clone.remove();
                game.clearDragHighlight();
                game._cachedBoardRect = null;
                if (game._dragRAFId) {
                    cancelAnimationFrame(game._dragRAFId);
                    game._dragRAFId = null;
                }
            }
            touchMoveStarted = false;
        }, { passive: false });

        element.addEventListener('touchcancel', () => {
            if (game.status !== 'playing') return;
            game.stopAutoScroll();
            game._dragStartedInTray = false;
            if (game.draggedTileId === tile.id) {
                const groupTiles: any[] = game.groupTiles?.get(tile.groupId) || game.tiles.filter((t: any) => t.groupId === tile.groupId);
                groupTiles.forEach((gt) => {
                    const el = game.tileElements.get(gt.id);
                    if (el) el.style.opacity = '1';
                });
                const clone = document.getElementById('puzzle-drag-clone');
                if (clone) clone.remove();
                game.clearDragHighlight();
                game._cachedBoardRect = null;
                game.draggedTileId = null;
            }
            touchMoveStarted = false;
        }, { passive: true });

        boardChildren.appendChild(element);
        initialUpdates.push({ element, tile, skipAnimation: true });
    });

    game.board.appendChild(boardChildren);
    if (typeof game.batchUpdateTilePositions === 'function') {
        game.batchUpdateTilePositions(initialUpdates, true);
    } else {
        initialUpdates.forEach(({ element, tile }) => game.updateTileElementPosition(element, tile, true));
    }

    if (!game.isGif) {
        void refreshBoardTileSprites(game);
    }

    if (game._wheelHandler) {
        game.board.removeEventListener('wheel', game._wheelHandler);
        game._wheelHandler = null;
    }
    syncTrayTileFilterVisibility(game as any);
    updateProgressHUD(game as any);

    game.board.onclick = (e: MouseEvent) => {
        if (!game.isPlaying || game.isSolving || game.isHintActive || game.selectedIdx === null) return;
        const target = e.target as HTMLElement | null;
        if (!target?.closest('.puzzle-tile')) {
            const targetPos = game.getPosFromCoords(e.clientX, e.clientY);
            if (targetPos !== -1) {
                const rect = game.board.getBoundingClientRect();
                const xPx = e.clientX - rect.left;
                const yPx = e.clientY - rect.top;
                const selTile = game.tileById?.get(game.selectedIdx) || game.tiles.find((t: any) => t.id === game.selectedIdx);
                if (!selTile) return;
                const tileData = game.getTileJigsawShape(selTile.correctRow, selTile.correctCol);
                const F = 1.80;
                const tileW_pct = tileData.tileW * 100 * F;
                const tileH_pct = tileData.tileH * 100 * F;
                const leftPct = (xPx / rect.width) * 100 - tileW_pct / 2;
                const topPct = (yPx / rect.height) * 100 - tileH_pct / 2;
                const isTrayTarget = targetPos >= (game.cols * game.rows);
                game.placeGroupComplex(game.selectedIdx, leftPct, topPct, isTrayTarget, targetPos);
                game.selectedIdx = null;
            }
        }
    };
    game.updateOverlaps();
}
