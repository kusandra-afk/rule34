import { playSound } from './puzzleAudio.js?v=2.5.4';
import { clampDragPointToBoard, clearDragHighlight, compactTray, getPosFromCoords, handleAutoScroll, stopAutoScroll, updateDragTargetHighlight, updateOverlaps, updateTileElementPosition } from './puzzleDragLayout.js';

export function renderBoard(game) {
        if (game.trayDiv) {
            game.trayDiv.querySelectorAll('.puzzle-tile').forEach(el => el.remove());
        }
        game.board.innerHTML = '';
        game.board.classList.remove('perf-mode');
        game.tileElements.clear();
        game.svgDefsContainer.innerHTML = '';

        const boardChildren = document.createDocumentFragment();
        const P = 0.40;
        const F = 1.80;
        const colW = 100 / game.cols;
        const rowH = 100 / game.rows;
        const widthExpanded = colW * F;
        const heightExpanded = rowH * F;

        const boardRatio = (game.cols && game.rows) ? (game.cols / game.rows) : (game.aspectRatio || 1.0);
        const bWidth = game.board.clientWidth || game.boardContainer.clientWidth || 480;
        const bHeight = game.board.clientHeight || Math.round(bWidth / boardRatio) || 480;
        game.board.style.setProperty('--bw', `${bWidth}px`);
        game.board.style.setProperty('--bh', `${bHeight}px`);
        if (bWidth > 0 && bHeight > 0) { game._boardHToW = bHeight / bWidth; }

        const gridSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        gridSvg.setAttribute('class', 'puzzle-grid-mesh');
        gridSvg.style.cssText = `position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:1;`;
        gridSvg.setAttribute('viewBox', `0 0 ${game.cols} ${game.rows}`);
        gridSvg.setAttribute('preserveAspectRatio', 'none');
        for (let i = 1; i < game.rows; i++) {
            const hLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            hLine.setAttribute('x1', '0');
            hLine.setAttribute('y1', (game.gridY[i] * game.rows).toString());
            hLine.setAttribute('x2', game.cols.toString());
            hLine.setAttribute('y2', (game.gridY[i] * game.rows).toString());
            hLine.setAttribute('stroke', 'rgba(255,255,255,0.15)');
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
            vLine.setAttribute('stroke', 'rgba(255,255,255,0.15)');
            vLine.setAttribute('stroke-width', '0.04');
            vLine.setAttribute('stroke-dasharray', '0.1 0.1');
            gridSvg.appendChild(vLine);
        }
        boardChildren.appendChild(gridSvg);

        game.tiles.forEach((tile) => {
            const clipId = `clip-${game.gameId}-${tile.id}`;
            const tileData = game.getTileJigsawShape(tile.correctRow, tile.correctCol);
            const normalizedPath = tileData.pathStr;
            const widthExpanded = tileData.tileW * 100 * tileData.F;
            const heightExpanded = tileData.tileH * 100 * tileData.F;

            const clipPath = document.createElementNS('http://www.w3.org/2000/svg', 'clipPath');
            clipPath.setAttribute('id', clipId);
            clipPath.setAttribute('clipPathUnits', 'objectBoundingBox');
            const pathElem = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            pathElem.setAttribute('d', normalizedPath);
            clipPath.appendChild(pathElem);
            game.svgDefsContainer.appendChild(clipPath);

            const element = document.createElement('div');
            element.className = `puzzle-tile ${game.showNumbersActive ? 'show-num' : ''}`;
            element.dataset.tileId = tile.id;
            element.setAttribute('draggable', 'false');
            element.style.touchAction = (game.status === 'playing') ? 'none' : 'auto';
            game.tileElements.set(tile.id, element);

            const maxDelay = 1.3;
            const rowDelay = game.rows > 1 ? (tile.correctRow / (game.rows - 1)) * maxDelay : 0;
            element.style.setProperty('--row-delay', `${rowDelay}s`);
            element.style.clipPath = `url(#${clipId})`;
            element.style.webkitClipPath = `url(#${clipId})`;

            const clipper = document.createElement('div');
            clipper.style.cssText = `position:absolute;width:100%;height:100%;overflow:hidden;`;
            element.appendChild(clipper);
            element.style.width = `${widthExpanded.toFixed(5)}%`;
            element.style.height = `${heightExpanded.toFixed(5)}%`;
            game.updateTileElementPosition(element, tile);

            const imgWrap = document.createElement('div');
            imgWrap.className = 'puzzle-tile-img';
            imgWrap.style.position = 'absolute';
            const boardWRel = 1 / (tileData.tileW * tileData.F);
            const boardHRel = 1 / (tileData.tileH * tileData.F);
            const leftRel = (tileData.P - tileData.xMin / tileData.tileW) / tileData.F;
            const topRel = (tileData.P - tileData.yMin / tileData.tileH) / tileData.F;
            imgWrap.style.width = `calc(100% * ${boardWRel.toFixed(6)})`;
            imgWrap.style.height = `calc(100% * ${boardHRel.toFixed(6)})`;
            imgWrap.style.left = `calc(100% * ${leftRel.toFixed(6)})`;
            imgWrap.style.top = `calc(100% * ${topRel.toFixed(6)})`;
            imgWrap.style.pointerEvents = 'none';

            const tileImg = document.createElement('img');
            tileImg.src = game.tileDisplayUrl || game.displayUrl || game.imgUrl;
            tileImg.style.cssText = `width:100%;height:100%;object-fit:fill;display:block;pointer-events:none;`;
            tileImg.decoding = 'async';
            tileImg.onerror = () => { if (tileImg.src !== game.imgUrl) { tileImg.src = game.imgUrl; } };
            tileImg.setAttribute('draggable', 'false');
            imgWrap.appendChild(tileImg);
            clipper.appendChild(imgWrap);

            const isPerfMode = localStorage.getItem('r34_puzzle_perf_mode') === 'true' || localStorage.getItem('r34_low_power_mode') === 'true';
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
                strokeLight.setAttribute('stroke', 'rgba(255,255,255,0.72)');
                strokeLight.setAttribute('stroke-width', maxDim > 8 ? '1.0' : '2.0');
                strokeLight.setAttribute('vector-effect', 'non-scaling-stroke');
                strokeLight.setAttribute('stroke-linejoin', 'round');
                strokeLight.setAttribute('stroke-linecap', 'round');
                outlineSvg.appendChild(strokeLight);

                const strokeDark = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                strokeDark.setAttribute('class', 'stroke-dark');
                strokeDark.setAttribute('d', normalizedPath);
                strokeDark.setAttribute('fill', 'none');
                strokeDark.setAttribute('transform', 'translate(0.002, 0.002)');
                strokeDark.setAttribute('stroke', 'rgba(0,0,0,0.72)');
                strokeDark.setAttribute('stroke-width', maxDim > 8 ? '0.9' : '1.6');
                strokeDark.setAttribute('vector-effect', 'non-scaling-stroke');
                strokeDark.setAttribute('stroke-linejoin', 'round');
                strokeDark.setAttribute('stroke-linecap', 'round');
                outlineSvg.appendChild(strokeDark);
                element.appendChild(outlineSvg);

                const shading = document.createElement('div');
                shading.className = 'puzzle-tile-shading';
                shading.style.cssText = `position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:3;`;
                element.appendChild(shading);
            } else if (maxDim < 8) {
                // В режиме производительности рисуем только один простой контур для сетки < 8x8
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
                element.appendChild(outlineSvg);
            } else {
                // Контуров нет — вспышку правильной стыковки рисуем заливкой,
                // а разрез показываем линиями сетки (см. .perf-mode в CSS).
                game.board.classList.add('perf-mode');
                const flash = document.createElement('div');
                flash.className = 'puzzle-tile-flash';
                element.appendChild(flash);
            }

            const numSpan = document.createElement('span');
            numSpan.className = 'puzzle-tile-num';
            numSpan.textContent = tile.id + 1;
            element.appendChild(numSpan);

            // Hover, click, drag handlers — БЕЗ ИЗМЕНЕНИЙ
            element.onmouseenter = () => {
                if (!game.isPlaying || game.isSolving || game.isHintActive) return;
                const groupTiles = game.groupTiles.get(tile.groupId) || [];
                groupTiles.forEach(gt => {
                    const el = game.tileElements.get(gt.id);
                    if (el && el !== element) { el.classList.add('group-hover'); }
                });
            };
            element.onmouseleave = () => {
                const groupTiles = game.groupTiles.get(tile.groupId) || [];
                groupTiles.forEach(gt => {
                    const el = game.tileElements.get(gt.id);
                    if (el) { el.classList.remove('group-hover'); }
                });
            };

            let lastClickTime = 0;
            element.onclick = (e) => {
                e.stopPropagation();
                if (game.status !== 'playing') return;
                if (game._dragSuppressNextClick) { game._dragSuppressNextClick = false; return; }
                if (game.isTileRemoteLocked(tile.id)) return;
                const now = Date.now();
                if (now - lastClickTime < 300) {
                    if (game.isPlaying && !game.isSolving && !game.isHintActive && tile.id !== tile.currentPos) {
                        const total = game.cols * game.rows;
                        if (tile.currentPos < total) {
                            const trayTiles = game.tiles.filter(t => t.currentPos >= total);
                            const targetPos = total + trayTiles.length;
                            tile.currentPos = targetPos;
                            playSound('fold');
                            element.classList.add('folding-to-tray');
                            game.updateTileElementPosition(element, tile);
                            game.compactTray();
                            game.updateBoardSize();
                            game.updateOverlaps();
                            game.updateGroups();
                            setTimeout(() => { element.classList.remove('folding-to-tray'); }, 600);
                        }
                    }
                    lastClickTime = 0;
                    return;
                }
                lastClickTime = now;
                game.onTileClick(tile.id, e);
            };

            // Mouse drag — БЕЗ ИЗМЕНЕНИЙ (слишком длинный, оставляем как есть)
            element.onmousedown = (e) => {
                if (game.status !== 'playing') return;
                if (!game.isPlaying || game.isSolving || game.isHintActive || tile.id === tile.currentPos || e.button !== 0 || game.isTileRemoteLocked(tile.id)) return;
                e.preventDefault();
                e.stopPropagation();
                game._cachedBoardRect = game.board ? game.board.getBoundingClientRect() : null;
                game.draggedTileId = tile.id;
                game._dragSuppressNextClick = false;
                game._desktopDragState = { tileId: tile.id, startX: e.clientX, startY: e.clientY, moved: false };
                const groupTiles = game.tiles.filter(t => t.groupId === tile.groupId);
                groupTiles.forEach(gt => { const el = game.tileElements.get(gt.id); if (el) el.style.opacity = '0.4'; });
                const groupContainer = document.createElement('div');
                groupContainer.id = 'puzzle-drag-clone';
                groupContainer.style.cssText = `position:fixed;pointer-events:none;z-index:999999;transition:none;margin:0;padding:0;will-change:transform;`;
                const boardRect = game._cachedBoardRect;
                groupContainer.style.width = boardRect ? (boardRect.width + 'px') : '0px';
                groupContainer.style.height = boardRect ? (boardRect.height + 'px') : '0px';
                const F = 1.80;
                const tileData = game.getTileJigsawShape(tile.correctRow, tile.correctCol);
                const mainTileW = boardRect ? (tileData.tileW * F * boardRect.width) : 0;
                const mainTileH = boardRect ? (tileData.tileH * F * boardRect.height) : 0;
                const offsetX = mainTileW / 2;
                const offsetY = mainTileH / 2;
                groupContainer.dataset.offsetX = offsetX;
                groupContainer.dataset.offsetY = offsetY;
                groupTiles.forEach(gt => {
                    const el = game.tileElements.get(gt.id);
                    if (el) {
                        const clone = el.cloneNode(true);
                        const savedClip = el.style.clipPath || '';
                        const savedWebkitClip = el.style.webkitClipPath || '';
                        clone.style.cssText = `position:absolute;pointer-events:none;opacity:0.9;transition:none;margin:0;transform:scale(1);transform-origin:0 0;`;
                        if (savedClip) clone.style.clipPath = savedClip;
                        if (savedWebkitClip) clone.style.webkitClipPath = savedWebkitClip;
                        const gtData = game.getTileJigsawShape(gt.correctRow, gt.correctCol);
                        clone.style.width = `${gtData.tileW * F * 100}%`;
                        clone.style.height = `${gtData.tileH * F * 100}%`;
                        clone.style.left = `${gt.boardX - tile.boardX}%`;
                        clone.style.top = `${gt.boardY - tile.boardY}%`;
                        groupContainer.appendChild(clone);
                    }
                });
                groupContainer.style.left = '0';
                groupContainer.style.top = '0';
                groupContainer.style.transform = `translate3d(${(e.clientX - offsetX).toFixed(1)}px, ${(e.clientY - offsetY).toFixed(1)}px, 0)`;
                document.body.appendChild(groupContainer);

                game._desktopDragMoveHandler = (moveEvent) => {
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
                            const offsetX = parseFloat(clone.dataset.offsetX || '0');
                            const offsetY = parseFloat(clone.dataset.offsetY || '0');
                            const clampedPoint = game.clampDragPointToBoard(moveEvent.clientX, moveEvent.clientY);
                            clone.style.transform = `translate3d(${(clampedPoint.x - offsetX).toFixed(1)}px, ${(clampedPoint.y - offsetY).toFixed(1)}px, 0)`;
                        }
                        const targetPos = game.getPosFromCoords(moveEvent.clientX, moveEvent.clientY);
                        game.updateDragTargetHighlight(targetPos);
                        game._dragRAFId = null;

                        if (game.isOnline && game.onlineMode === 'coop' && game.onlineManager) {
                            const now = Date.now();
                            if (now - game._lastDragEmitTime > 40) {
                                const rect = game._cachedBoardRect;
                                if (rect) {
                                    const offsetX = parseFloat(clone.dataset.offsetX || '0');
                                    const offsetY = parseFloat(clone.dataset.offsetY || '0');
                                    const clampedPoint = game.clampDragPointToBoard(moveEvent.clientX, moveEvent.clientY);
                                    const leftPct = ((clampedPoint.x - offsetX - rect.left) / rect.width) * 100;
                                    const topPct = ((clampedPoint.y - offsetY - rect.top) / rect.height) * 100;
                                    const groupTileIds = game.tiles.filter(t => t.groupId === tile.groupId).map(t => t.id);
                                    game.onlineManager.sendCoopDrag(tile.id, leftPct, topPct, groupTileIds);
                                    game._lastDragEmitTime = now;
                                }
                            }
                        }
                    });
                };

                game._desktopDragUpHandler = (upEvent) => {
                    const state = game._desktopDragState;
                    const groupTiles = game.tiles.filter(t => t.groupId === tile.groupId);
                    groupTiles.forEach(gt => { const el = game.tileElements.get(gt.id); if (el) el.style.opacity = '1'; });
                    if (state && state.tileId === tile.id) {
                        if (state.moved) {
                            const targetPos = game.getPosFromCoords(upEvent.clientX, upEvent.clientY);
                            const rect = game.board ? game.board.getBoundingClientRect() : null;
                            const clone = document.getElementById('puzzle-drag-clone');
                            let isTrayTarget = false;
                            const total = game.cols * game.rows;
                            if (targetPos >= total) isTrayTarget = true;
                            let leftPct = 0, topPct = 0;
                            if (rect && clone) {
                                const offsetX = parseFloat(clone.dataset.offsetX || '0');
                                const offsetY = parseFloat(clone.dataset.offsetY || '0');
                                const clampedPoint = game.clampDragPointToBoard(upEvent.clientX, upEvent.clientY);
                                leftPct = ((clampedPoint.x - offsetX - rect.left) / rect.width) * 100;
                                topPct = ((clampedPoint.y - offsetY - rect.top) / rect.height) * 100;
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
                    if (game._dragRAFId) { cancelAnimationFrame(game._dragRAFId); game._dragRAFId = null; }
                };

                window.addEventListener('mousemove', game._desktopDragMoveHandler, { passive: false });
                window.addEventListener('mouseup', game._desktopDragUpHandler, { passive: false });
            };

            // Touch handlers — БЕЗ ИЗМЕНЕНИЙ (слишком длинные)
            let touchStartX = 0, touchStartY = 0, touchMoveStarted = false;
            element.addEventListener('touchstart', (e) => {
                if (game.status !== 'playing') return;
                if (!game.isPlaying || game.isSolving || game.isHintActive || tile.id === tile.currentPos || game.isTileRemoteLocked(tile.id)) return;
                if (!e.touches || e.touches.length > 1) return;
                const touch = e.touches && e.touches[0];
                if (!touch) return;
                touchStartX = touch.clientX;
                touchStartY = touch.clientY;
                game._lastTouchY = touch.clientY;
                
                // Детектируем, началось ли перетаскивание из лотка
                const trayRect = game.trayDiv ? game.trayDiv.getBoundingClientRect() : null;
                game._dragStartedInTray = !!(trayRect && touch.clientY >= trayRect.top - 10);
                
                touchMoveStarted = false;
                e.stopPropagation();
            }, { passive: true });

            element.addEventListener('touchmove', (e) => {
                if (game.status !== 'playing') return;
                if (!e.touches || e.touches.length === 0) return;
                const touch = e.touches && e.touches[0];
                if (!touch) return;
                const dx = touch.clientX - touchStartX;
                const dy = touch.clientY - touchStartY;
                if (!touchMoveStarted && Math.hypot(dx, dy) > 5) {
                    if (!game.isPlaying || game.isSolving || game.isHintActive || tile.id === tile.currentPos || game.isTileRemoteLocked(tile.id)) return;
                    touchMoveStarted = true;
                    game._cachedBoardRect = game.board.getBoundingClientRect();
                    game.draggedTileId = tile.id;
                    const groupTiles = game.tiles.filter(t => t.groupId === tile.groupId);
                    groupTiles.forEach(gt => { const el = game.tileElements.get(gt.id); if (el) el.style.opacity = '0.4'; });
                    const groupContainer = document.createElement('div');
                    groupContainer.id = 'puzzle-drag-clone';
                    groupContainer.style.cssText = `position:fixed;pointer-events:none;z-index:999999;transition:none;margin:0;padding:0;will-change:transform;`;
                    const boardRect = game._cachedBoardRect;
                    groupContainer.style.width = boardRect.width + 'px';
                    groupContainer.style.height = boardRect.height + 'px';
                    const F = 1.80;
                    const tileData = game.getTileJigsawShape(tile.correctRow, tile.correctCol);
                    const mainTileW = tileData.tileW * F * boardRect.width;
                    const mainTileH = tileData.tileH * F * boardRect.height;
                    const offsetX = mainTileW / 2;
                    const offsetY = mainTileH / 2;
                    groupContainer.dataset.offsetX = offsetX;
                    groupContainer.dataset.offsetY = offsetY;
                    groupTiles.forEach(gt => {
                        const el = game.tileElements.get(gt.id);
                        if (el) {
                            const clone = el.cloneNode(true);
                            const savedClip = el.style.clipPath || '';
                            const savedWebkitClip = el.style.webkitClipPath || '';
                            clone.style.cssText = `position:absolute;pointer-events:none;opacity:0.9;transition:none;margin:0;transform:scale(1);transform-origin:0 0;`;
                            if (savedClip) clone.style.clipPath = savedClip;
                            if (savedWebkitClip) clone.style.webkitClipPath = savedWebkitClip;
                            const gtData = game.getTileJigsawShape(gt.correctRow, gt.correctCol);
                            clone.style.width = `${gtData.tileW * F * 100}%`;
                            clone.style.height = `${gtData.tileH * F * 100}%`;
                            clone.style.left = `${gt.boardX - tile.boardX}%`;
                            clone.style.top = `${gt.boardY - tile.boardY}%`;
                            groupContainer.appendChild(clone);
                        }
                    });
                    groupContainer.style.left = '0';
                    groupContainer.style.top = '0';
                    groupContainer.style.transform = `translate3d(${(touchStartX - offsetX).toFixed(1)}px, ${(touchStartY - offsetY).toFixed(1)}px, 0)`;
                    document.body.appendChild(groupContainer);
                }
                if (touchMoveStarted && game.draggedTileId === tile.id) {
                    if (e.cancelable) e.preventDefault();

                    const currentY = touch.clientY;
                    game._lastTouchY = currentY;

                    // Сбрасываем флаг старта из лотка, если палец поднялся выше зоны активации скролла вниз
                    if (game._dragStartedInTray) {
                        const boardRect = game.boardContainer ? game.boardContainer.getBoundingClientRect() : (game.board ? game.board.getBoundingClientRect() : null);
                        if (boardRect) {
                            const visibleBoardBottom = Math.min(boardRect.bottom, window.innerHeight);
                            const threshold = 60;
                            if (currentY < visibleBoardBottom - threshold) {
                                game._dragStartedInTray = false;
                            }
                        }
                    }

                    // Auto-scroll logic for mobile (теперь без постоянного дергания)
                    game.handleAutoScroll(currentY);

                    if (game._dragRAFId) cancelAnimationFrame(game._dragRAFId);
                    game._dragRAFId = requestAnimationFrame(() => {
                        const clone = document.getElementById('puzzle-drag-clone');
                        if (clone) {
                            const offsetX = parseFloat(clone.dataset.offsetX);
                            const offsetY = parseFloat(clone.dataset.offsetY);
                            const clampedPoint = game.clampDragPointToBoard(touch.clientX, touch.clientY);
                            clone.style.transform = `translate3d(${(clampedPoint.x - offsetX).toFixed(1)}px, ${(clampedPoint.y - offsetY).toFixed(1)}px, 0)`;
                            const targetPos = game.getPosFromCoords(touch.clientX, touch.clientY);
                            game.updateDragTargetHighlight(targetPos);

                            if (game.isOnline && game.onlineMode === 'coop' && game.onlineManager) {
                                const now = Date.now();
                                if (now - game._lastDragEmitTime > 40) {
                                    const rect = game._cachedBoardRect;
                                    if (rect) {
                                        const offsetX = parseFloat(clone.dataset.offsetX || '0');
                                        const offsetY = parseFloat(clone.dataset.offsetY || '0');
                                        const clampedPoint = game.clampDragPointToBoard(touch.clientX, touch.clientY);
                                        const leftPct = ((clampedPoint.x - offsetX - rect.left) / rect.width) * 100;
                                        const topPct = ((clampedPoint.y - offsetY - rect.top) / rect.height) * 100;
                                        const groupTileIds = game.tiles.filter(t => t.groupId === tile.groupId).map(t => t.id);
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

            element.addEventListener('touchend', (e) => {
                if (game.status !== 'playing') return;
                game.stopAutoScroll();
                game._lastTouchY = null;
                game._dragStartedInTray = false;
                if (game.draggedTileId !== tile.id) { touchMoveStarted = false; return; }
                if (touchMoveStarted) {
                    e.preventDefault();
                    e.stopPropagation();
                    const touch = (e.changedTouches && e.changedTouches[0]) || (e.touches && e.touches[0]);
                    const clientX = touch ? touch.clientX : touchStartX;
                    const clientY = touch ? touch.clientY : touchStartY;
                    const groupTiles = game.tiles.filter(t => t.groupId === tile.groupId);
                    groupTiles.forEach(gt => { const el = game.tileElements.get(gt.id); if (el) el.style.opacity = '1'; });
                    game._cachedBoardRect = null;
                    const clone = document.getElementById('puzzle-drag-clone');
                    const targetPos = game.getPosFromCoords(clientX, clientY);
                    const rect = game.board.getBoundingClientRect();
                    let isTrayTarget = false;
                    const total = game.cols * game.rows;
                    if (targetPos >= total) isTrayTarget = true;
                    let leftPct, topPct;
                    if (clone) {
                        const offsetX = parseFloat(clone.dataset.offsetX) || 0;
                        const offsetY = parseFloat(clone.dataset.offsetY) || 0;
                        const clampedPoint = game.clampDragPointToBoard(clientX, clientY);
                        leftPct = ((clampedPoint.x - offsetX - rect.left) / rect.width) * 100;
                        topPct = ((clampedPoint.y - offsetY - rect.top) / rect.height) * 100;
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
                    if (game._dragRAFId) { cancelAnimationFrame(game._dragRAFId); game._dragRAFId = null; }
                }
                touchMoveStarted = false;
            }, { passive: false });

            element.addEventListener('touchcancel', () => {
                if (game.status !== 'playing') return;
                game.stopAutoScroll();
                game._dragStartedInTray = false;
                if (game.draggedTileId === tile.id) {
                    const groupTiles = game.tiles.filter(t => t.groupId === tile.groupId);
                    groupTiles.forEach(gt => { const el = game.tileElements.get(gt.id); if (el) el.style.opacity = '1'; });
                    const clone = document.getElementById('puzzle-drag-clone');
                    if (clone) clone.remove();
                    game.clearDragHighlight();
                    game._cachedBoardRect = null;
                    game.draggedTileId = null;
                }
                touchMoveStarted = false;
            }, { passive: true });

            boardChildren.appendChild(element);
        });

        game.board.appendChild(boardChildren);

        if (game._wheelHandler) { game.board.removeEventListener('wheel', game._wheelHandler); }
        game._wheelHandler = (e) => {
            const isDesktop = window.innerWidth >= 900;
            if (isDesktop && game.trayDiv) {
                const rect = game.board.getBoundingClientRect();
                const x = e.clientX - rect.left;
                if (x < 0) { game.trayDiv.scrollTop += e.deltaY; e.preventDefault(); }
            }
        };
        game.board.addEventListener('wheel', game._wheelHandler, { passive: false });

        game.board.onclick = (e) => {
            if (!game.isPlaying || game.isSolving || game.isHintActive || game.selectedIdx === null) return;
            if (!e.target.closest('.puzzle-tile')) {
                const targetPos = game.getPosFromCoords(e.clientX, e.clientY);
                if (targetPos !== -1) {
                    const rect = game.board.getBoundingClientRect();
                    const xPx = e.clientX - rect.left;
                    const yPx = e.clientY - rect.top;
                    const selTile = game.tiles.find(t => t.id === game.selectedIdx);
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
