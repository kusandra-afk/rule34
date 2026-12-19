import { playSound } from './puzzleAudio.js?v=2.5.4';

export function getTrayGrid(game) {
        if (game._cachedTrayGrid && !game._trayGridDirty) return game._cachedTrayGrid;
        const colW = 100 / game.cols;
        const F = 1.80;
        const isDesktop = window.innerWidth >= 900;
        const totalTiles = game.cols * game.rows;
        const trayCount = game._trayTileCount || 0;
        let trayWidthPct = 100;
        let trayCols;
        const desiredTrayCellW = colW * 1.4;
        if (isDesktop) {
            const screenWidth = window.innerWidth;
            if (screenWidth >= 1400) trayWidthPct = 130;
            else if (screenWidth >= 1200) trayWidthPct = 120;
            else if (screenWidth >= 1000) trayWidthPct = 110;
            else trayWidthPct = 100;
            const minCellW = 8;
            const maxTrayCols = Math.max(2, Math.floor(trayWidthPct / minCellW));
            if (trayCount > 0) trayCols = Math.max(2, Math.min(maxTrayCols, Math.ceil(Math.sqrt(trayCount))));
            else trayCols = Math.min(maxTrayCols, 4);
        } else {
            trayWidthPct = 100;
            // Авто на телефоне раньше всегда давало 2 колонки: целевая
            // ширина ячейки была константой (max(colW*1.4, 48)), а
            // floor(95 / 48) = 1, то есть количество деталей вообще не
            // участвовало в расчёте — в лотке на 36-100 деталей получалось
            // 18-50 рядов прокрутки. Теперь колонок столько, чтобы все
            // детали влезли по высоте лотка (с запасом до 1.6 его высоты),
            // но деталь не мельче 44px; если влезть нельзя — берём максимум
            // колонок, чтобы прокрутки было меньше.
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
                ? Math.max(2, Math.min(Math.floor(trayWidthPct / 8), Math.ceil(Math.sqrt(Math.max(1, trayCount)))))
                : Math.max(2, Math.min(Math.floor(95 / Math.max(6, desiredTrayCellW)), Math.ceil(Math.sqrt(Math.max(1, trayCount)))));
            const ratio = autoCols / trayCols;
            scaleFactor = Math.min(1.3, Math.max(0.6, scaleFactor * Math.sqrt(ratio)));
        }
        game._cachedTrayGrid = { trayCellW, trayCellH, trayCols, scaleFactor, F, isDesktop, trayWidthPct };
        game._trayGridDirty = false;
        return game._cachedTrayGrid;
    }

export function updateDragTargetHighlight(game, pos) {
        if (pos === game.lastDragTarget) return;
        game.clearDragHighlight();
        game.lastDragTarget = pos;
        const targetTile = game._posToTileMap.get(pos);
        if (targetTile && targetTile.id !== game.draggedTileId) {
            const el = game.tileElements.get(targetTile.id);
            if (el) el.classList.add('drag-target');
        }
    }

export function clearDragHighlight(game) {
        game._cachedBoardRect = null;
        game._cachedTrayRect = null;
        if (game.lastDragTarget !== null) {
            const targetTile = game._posToTileMap.get(game.lastDragTarget);
            if (targetTile) { const el = game.tileElements.get(targetTile.id); if (el) el.classList.remove('drag-target'); }
            game.lastDragTarget = null;
        }
    }

export function updatePosToTileMap(game) {
        game._posToTileMap.clear();
        game.tiles.forEach(tile => { game._posToTileMap.set(tile.currentPos, tile); });
    }

export function getPosFromCoords(game, clientX, clientY) {
        let rect = game._cachedBoardRect;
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
        const { trayCellW, trayCols, isDesktop, trayWidthPct } = game.getTrayGrid();
        
        let trayRect = game._cachedTrayRect;
        if (!trayRect && game.trayDiv) {
            trayRect = game.trayDiv.getBoundingClientRect();
            game._cachedTrayRect = trayRect;
        }

        if (isDesktop && clampedX < -4 && clampedX >= -(trayWidthPct + 8)) {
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
                    const total = game.cols * game.rows;
                    const pos = r * trayCols + c;
                    if (pos >= 0 && pos < total) targetPos = total + pos;
                }
            }
        } else if (!isDesktop && game.trayDiv && trayRect && clientY >= trayRect.top - 20) {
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
                const total = game.cols * game.rows;
                const pos = r * trayCols + c;
                if (pos >= 0 && pos < total) targetPos = total + pos;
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

export function handleAutoScroll(game, clientY) {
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

        const threshold = 60; // Увеличенная зона активации (60px) для легкого удержания
        const maxSpeed = 20; // Увеличенная скорость автопрокрутки (было 10)
        let speed = 0;


        // Проверяем, находится ли палец в лотке
        const inTray = trayRect && (clientY >= trayRect.top - 10);

        // Границы всего игрового интерфейса (включая лоток на мобильных)
        let bottomEdge = boardRect.bottom;
        if (trayRect && !isDesktop) {
            bottomEdge = trayRect.bottom;
        }

        if (!inTray) {
            // Активируем скролл вверх у самого верха экрана
            if (clientY >= 0 && clientY <= threshold) {
                if (boardRect.top < 5 && scrollContainer.scrollTop > 2) {
                    const ratio = (threshold - clientY) / threshold;
                    speed = -maxSpeed * Math.pow(Math.max(0, Math.min(1, ratio)), 1.5);
                }
            } 
            // Активируем скролл вниз у самого низа экрана
            else if (clientY >= window.innerHeight - threshold && clientY <= window.innerHeight) {
                if (!game._dragStartedInTray && bottomEdge > window.innerHeight + 5) {
                    const maxScroll = scrollContainer.scrollHeight - scrollContainer.clientHeight;
                    if (scrollContainer.scrollTop < maxScroll - 2) {
                        const ratio = (threshold - (window.innerHeight - clientY)) / threshold;
                        speed = maxSpeed * Math.pow(Math.max(0, Math.min(1, ratio)), 1.5);
                    }
                }
            }
        }

        game._currentScrollSpeed = speed;

        if (Math.abs(speed) > 0.1) {
            if (!game.autoScrollInterval) {
                game.autoScrollInterval = setInterval(() => {
                    const isDesktop = window.innerWidth >= 900;
                    let activeScrollContainer = game.card || game.overlay;
                    if (isDesktop && game.card) {
                         const rightPanel = game.card.querySelector('.puzzle-right-panel');
                         if (rightPanel) activeScrollContainer = rightPanel;
                    }
                    if (activeScrollContainer && game._currentScrollSpeed) {
                        const rect = game.boardContainer ? game.boardContainer.getBoundingClientRect() : (game.board ? game.board.getBoundingClientRect() : null);
                        // Прекращаем скроллить вверх сразу же, как только показалась верхняя часть игрового поля
                        if (game._currentScrollSpeed < 0) {
                            if (rect && rect.top >= 5) {
                                game.stopAutoScroll();
                                return;
                            }
                        }
                        // Прекращаем скроллить вниз сразу же, как только показалась нижняя часть игрового поля/лотка
                        if (game._currentScrollSpeed > 0) {
                            const isDesktop = window.innerWidth >= 900;
                            const trayRect = game.trayDiv ? game.trayDiv.getBoundingClientRect() : null;
                            let bottomEdge = rect ? rect.bottom : 0;
                            if (rect && trayRect && !isDesktop) {
                                bottomEdge = trayRect.bottom;
                            }
                            if (rect && bottomEdge <= window.innerHeight + 5) {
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

export function stopAutoScroll(game) {
        if (game.autoScrollInterval) {
            clearInterval(game.autoScrollInterval);
            game.autoScrollInterval = null;
        }
        game._currentScrollSpeed = 0;
    }

export function clampDragPointToBoard(game, clientX, clientY) {
        let rect = game._cachedBoardRect;
        if (!rect && game.board) {
            rect = game.board.getBoundingClientRect();
            game._cachedBoardRect = rect;
        }
        if (!rect) return { x: clientX, y: clientY };
        return { x: Math.min(Math.max(clientX, rect.left), rect.right), y: Math.min(Math.max(clientY, rect.top), rect.bottom) };
    }

export function clampBoardPercent(value) { return Math.min(110, Math.max(-10, value)); }

export function clampTilePositionToBoard(game, leftPct, topPct, tile) {
        const tileData = game.getTileJigsawShape(tile.correctRow, tile.correctCol);
        const widthPct = tileData.tileW * 100 * 1.8;
        const heightPct = tileData.tileH * 100 * 1.8;
        const padding = 8;
        const maxLeft = Math.max(0, 100 - widthPct + padding);
        const maxTop = Math.max(0, 100 - heightPct + padding);
        return { leftPct: Math.min(Math.max(leftPct, -padding), maxLeft), topPct: Math.min(Math.max(topPct, -padding), maxTop) };
    }

    // ============================================================
    // // ИЗМЕНЕНО: updateTileElementPosition — убраны transition
    // на left/top, FLIP-анимация работает только через transform
    // ============================================================
export function updateTileElementPosition(game, element, tile, skipAnimation = false) {
        const P = 0.40;
        const F = 1.80;
        const total = game.cols * game.rows;
        const isTray = tile.currentPos >= total;
        const boardRect = game._layoutBoardRect || (game.board ? game.board.getBoundingClientRect() : { width: 0, height: 0 });
        if (game.board && !game._layoutBoardRect) game._layoutBoardRect = boardRect;

        const beforeConnected = element.isConnected;
        const canAnimate = !skipAnimation && !game._suppressLayoutReads && !game.lowPowerMode && !game.reducedMotion && !game.puzzlePerfMode;
        let beforeRect = null;
        if (beforeConnected && canAnimate) beforeRect = element.getBoundingClientRect();

        const oldTransition = element.style.transition;
        element.style.transition = 'none';

        if (isTray) {
            if (game.trayDiv && element.parentElement !== game.trayDiv) game.trayDiv.appendChild(element);
            const pos = tile.currentPos - total;
            const grid = game.getTrayGrid();
            const trayCols = grid.trayCols;
            const r = Math.floor(pos / trayCols);
            const c = pos % trayCols;
            let trayWidth, trayHeight;
            if (game._layoutTrayRect) { trayWidth = game._layoutTrayRect.width; trayHeight = game._layoutTrayRect.height; }
            else if (game.trayDiv) { const rect = game.trayDiv.getBoundingClientRect(); trayWidth = rect.width; trayHeight = rect.height; game._layoutTrayRect = rect; }
            else { trayWidth = boardRect.width; trayHeight = boardRect.height; }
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
            element.style.transform = 'scale(1)';
            element.style.transformOrigin = '0 0';
            element.style.zIndex = '1';
        } else {
            if (element.parentElement !== game.board) game.board.appendChild(element);
            const leftPx = (tile.boardX / 100) * (boardRect.width || 1);
            const topPx = (tile.boardY / 100) * (boardRect.height || 1);
            const tileData = game.getTileJigsawShape(tile.correctRow, tile.correctCol);
            const widthPx = (boardRect.width || 1) * tileData.tileW * F;
            const heightPx = (boardRect.height || 1) * tileData.tileH * F;
            element.style.width = `${widthPx.toFixed(1)}px`;
            element.style.height = `${heightPx.toFixed(1)}px`;
            element.style.left = `${leftPx.toFixed(1)}px`;
            element.style.top = `${topPx.toFixed(1)}px`;
            element.style.transform = 'scale(1)';
            element.style.transformOrigin = '0 0';
            element.style.zIndex = tile.currentPos === tile.id ? '2' : '3';
        }

        // // ИЗМЕНЕНО: FLIP-анимация через element.animate() с transform
        if (beforeConnected && canAnimate) {
            const afterRect = element.getBoundingClientRect();
            if (Math.abs(beforeRect.left - afterRect.left) > 1 || Math.abs(beforeRect.top - afterRect.top) > 1 || Math.abs(beforeRect.width - afterRect.width) > 1) {
                const deltaX = beforeRect.left - afterRect.left;
                const deltaY = beforeRect.top - afterRect.top;
                const scaleX = beforeRect.width / (afterRect.width || 1);
                const scaleY = beforeRect.height / (afterRect.height || 1);
                element.animate([
                    { transform: `translate(${deltaX}px, ${deltaY}px) scale(${scaleX}, ${scaleY})` },
                    { transform: 'translate(0px, 0px) scale(1, 1)' }
                ], {
                    duration: 600,
                    // // ИЗМЕНЕНО: Spring easing
                    easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)'
                });
            }
        }

        requestAnimationFrame(() => { element.style.transition = oldTransition || ''; });
    }

export function swapTiles(game, id1, id2, skipStats = false) {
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
        if (!skipStats) { game.moves++; game.updateStats(); game.compactTray(); game.updateBoardSize(); game.checkWin(); game.updateOverlaps(); }
        game.updateGroups();
    }

export function compactTray(game) {
        game._trayGridDirty = true;
        const total = game.cols * game.rows;
        const trayTiles = game.tiles.filter(t => t.currentPos >= total);
        trayTiles.sort((a, b) => a.currentPos - b.currentPos);
        trayTiles.forEach((tile, index) => { tile.currentPos = total + index; });
        game._trayTileCount = trayTiles.length;
    }

export function getTileEdgeInfo(game, tile) {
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

export function updateOverlaps(game) {
        if (!game.board) return;
        if (game._overlapFrame) return;
        game._overlapFrame = requestAnimationFrame(() => { game._overlapFrame = null; game._updateOverlapsNow(); });
    }

export function updateOverlapsNow(game) {
        // Red flash effect removed per user request
    }
