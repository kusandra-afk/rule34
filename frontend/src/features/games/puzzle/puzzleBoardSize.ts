import { getTrayFilter, getVisibleTrayTiles } from './puzzleDesktopTools';

export function updateBoardSize(game: any, skipTiles = false): void {
    if (!game.board || !game.boardContainer) return;

    const boardRatio = (game.cols && game.rows) ? (game.cols / game.rows) : (game.aspectRatio || 1.0);
    if (game.boardContainer.style.aspectRatio !== `${boardRatio}`) {
        game.boardContainer.style.aspectRatio = `${boardRatio}`;
    }

    const isDesktop = window.innerWidth >= 900;
    const rightPanel = game.card ? game.card.querySelector('.puzzle-right-panel') : null;
    if (isDesktop) {
        rightPanel?.classList?.remove('puzzle-right-panel--wide');
        const rawW = rightPanel && rightPanel.clientWidth > 100 ? rightPanel.clientWidth : (window.innerWidth - 420);
        const rawH = rightPanel && rightPanel.clientHeight > 100 ? rightPanel.clientHeight : (window.innerHeight - 90);
        const toolbarEl = game._desktopRefs?.toolbar;
        const toolbarReserve = toolbarEl && toolbarEl.offsetHeight ? toolbarEl.offsetHeight + 20 : 68;

        const availW = Math.max(200, rawW - 32);
        const availH = Math.max(200, rawH - toolbarReserve - 20);

        const minBoardWidth = Math.min(availW, 420);
        const fitW = Math.min(availW, availH * boardRatio);
        const isExtremeLong = boardRatio < 0.5 || boardRatio > 2.0;

        let targetW: number;
        let targetH: number;
        if (fitW < minBoardWidth && isExtremeLong) {
            targetW = minBoardWidth;
            targetH = targetW / boardRatio;
        } else {
            targetW = fitW;
            targetH = targetW / boardRatio;
        }

        game.boardContainer.style.width = `${targetW.toFixed(1)}px`;
        game.boardContainer.style.height = `${targetH.toFixed(1)}px`;

        if (targetH > availH) {
            game.boardContainer.style.margin = '20px auto';
        } else {
            game.boardContainer.style.margin = 'auto';
        }

        game._layoutBoardRect = null;
        game._layoutTrayRect = null;
        game._mobileTrayH = null;
        game._boardTall = false;
        if (game.trayDiv) {
            game.trayDiv.style.margin = '';
        }
    } else {
        game._mobileTrayH = null;
        game._boardTall = false;
        rightPanel?.classList?.remove('puzzle-right-panel--wide');
        const card = game.card;
        const vh = Math.round((window.visualViewport && window.visualViewport.height) || window.innerHeight || 0);
        const cardW = card ? card.clientWidth : 0;
        if (card && cardW > 0 && vh > 0) {
            const cardCS = getComputedStyle(card);
            const padX = parseFloat(cardCS.paddingLeft) + parseFloat(cardCS.paddingRight);
            const padY = parseFloat(cardCS.paddingTop) + parseFloat(cardCS.paddingBottom);
            const gap = parseFloat(cardCS.rowGap) || 0;
            let chromeH = 0;
            let visibleItems = 0;
            // Count only persistent chrome so opening transient setup controls scrolls the card instead of shrinking the board
            card.querySelectorAll('.puzzle-header, .puzzle-stats-row, .puzzle-controls').forEach((el: Element) => {
                const rect = el.getBoundingClientRect();
                if (rect.height <= 0) return;
                const cs = getComputedStyle(el);
                chromeH += rect.height + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
                visibleItems += 1;
            });
            const trayMin = 140;
            const gapsH = (visibleItems + 2) * gap;
            const boxH = card.clientHeight || vh;
            const availForBoth = boxH - padY - chromeH - gapsH - 8;
            const availW = Math.max(180, cardW - padX - 4);
            const maxSingleScreenH = Math.max(180, availForBoth - trayMin);
            const fullW = availW;
            const fullH = fullW / boardRatio;
            const minPortraitFillRatio = 0.88;
            const minWideBoardH = Math.min(Math.max(225, maxSingleScreenH * 0.56), 260);

            let targetW: number;
            let targetH: number;
            let isTallBoard = false;

            if (availForBoth - trayMin > 120 && availW > 120) {
                if (boardRatio <= 1.15) {
                    if (fullH <= maxSingleScreenH) {
                        targetW = fullW;
                        targetH = fullH;
                    } else {
                        const fitW = maxSingleScreenH * boardRatio;
                        if (fitW >= availW * minPortraitFillRatio) {
                            targetW = fitW;
                            targetH = maxSingleScreenH;
                        } else {
                            // Keep tall/vertical posts at full screen width with sticky dock instead of shrinking width
                            targetW = fullW;
                            targetH = fullH;
                            isTallBoard = true;
                        }
                    }
                } else if ((fullH < 195 && boardRatio > 1.35) || (fullH < 225 && boardRatio > 1.65)) {
                    // Expand very wide panoramic boards into a horizontally pannable viewport so pieces stay playable
                    const desiredH = Math.max(fullH, minWideBoardH);
                    targetW = Math.min(availW * 2.0, desiredH * boardRatio);
                    targetH = targetW / boardRatio;
                } else {
                    targetW = fullW;
                    targetH = fullH;
                }

                game.boardContainer.style.width = `${targetW.toFixed(1)}px`;
                game.boardContainer.style.height = `${targetH.toFixed(1)}px`;
                game._boardTall = isTallBoard || targetH > availForBoth - trayMin + 2;
                const isWidePan = targetW > availW + 1;
                rightPanel?.classList?.toggle('puzzle-right-panel--wide', isWidePan);
                const isBoardBottom = Boolean(card.classList.contains('puzzle-card--board-bottom') && !game._boardTall);
                game.boardContainer.style.margin = isWidePan
                    ? '0'
                    : ((game._boardTall || !isBoardBottom) ? '0 auto' : 'auto auto 0 auto');
                const maxTrayCap = Math.max(trayMin, Math.round(availForBoth - targetH));
                const dockMode = game._dockMode || 'normal';
                const tallTrayH = game.hasWon
                    ? 220
                    : (dockMode === 'collapsed'
                        ? 0
                        : (dockMode === 'expanded' ? Math.min(280, Math.max(200, Math.round(vh * 0.34))) : 156));
                game._mobileTrayH = game._boardTall
                    ? Math.max(trayMin, tallTrayH)
                    : Math.min(Math.round(Math.max(trayMin, availForBoth - targetH)), maxTrayCap);
            } else if (availW > 120) {
                // Short / landscape phone viewport fallback: keep exact ratio at full width (or pan horizontally if ultra-wide)
                if (fullH < 180 && boardRatio > 1.35) {
                    targetW = Math.min(availW * 2.0, 200 * boardRatio);
                    targetH = targetW / boardRatio;
                } else {
                    targetW = fullW;
                    targetH = fullH;
                }
                game.boardContainer.style.width = `${targetW.toFixed(1)}px`;
                game.boardContainer.style.height = `${targetH.toFixed(1)}px`;
                game._boardTall = true;
                const isWidePan = targetW > availW + 1;
                rightPanel?.classList?.toggle('puzzle-right-panel--wide', isWidePan);
                game.boardContainer.style.margin = isWidePan ? '0' : '0 auto';
                const dockMode = game._dockMode || 'normal';
                game._mobileTrayH = dockMode === 'collapsed'
                    ? 0
                    : Math.round(Math.max(120, Math.min(180, vh * 0.36)));
            } else {
                game.boardContainer.style.width = '';
                game.boardContainer.style.height = '';
                game.boardContainer.style.margin = '';
            }
        } else {
            game.boardContainer.style.width = '';
            game.boardContainer.style.height = '';
            game.boardContainer.style.margin = '';
        }
    }

    game._trayGridDirty = true;
    let rect: DOMRect | null = game._suppressLayoutReads ? game._layoutBoardRect : null;
    if (!rect) {
        rect = game.board.getBoundingClientRect();
        game._layoutBoardRect = rect;
    }
    let trayRect: DOMRect | null = game._suppressLayoutReads ? game._layoutTrayRect : null;
    if (!trayRect && game.trayDiv) {
        trayRect = game.trayDiv.getBoundingClientRect();
        game._layoutTrayRect = trayRect;
    } else if (!trayRect) {
        trayRect = rect;
        game._layoutTrayRect = rect;
    }
    const w = Math.round(rect!.width || game.board.clientWidth || 480);
    const h = Math.round(rect!.height || game.board.clientHeight || (w / boardRatio) || 480);
    if (rect!.width > 0 && rect!.height > 0) {
        game._boardHToW = rect!.height / rect!.width;
    } else if (w > 0 && h > 0) {
        game._boardHToW = h / w;
    }
    if (w > 0 && h > 0) {
        game.board.style.setProperty('--bw', `${w}px`);
        game.board.style.setProperty('--bh', `${h}px`);
        const strokeLightW = Math.max(0.8, Math.min(3.5, (w / game.cols) * 0.038));
        const strokeDarkW = Math.max(0.6, Math.min(3.0, (w / game.cols) * 0.032));
        game.board.style.setProperty('--stroke-light-w', `${strokeLightW.toFixed(1)}px`);
        game.board.style.setProperty('--stroke-dark-w', `${strokeDarkW.toFixed(1)}px`);
        game.getTrayGrid();
        if (game.card) {
            game.card.classList.toggle('puzzle-card--tall', !!game._boardTall);
        }
        const { trayCols, isDesktop: isDesk } = game._cachedTrayGrid;
        const trayCount = game._trayTileCount || 0;
        if (game.dockCountLabel) {
            game.dockCountLabel.textContent = String(trayCount);
        }
        if (isDesk) {
            if (game.trayDiv) {
                game.trayDiv.style.position = 'relative';
                game.trayDiv.style.top = '';
                game.trayDiv.style.left = '';
                game.trayDiv.style.width = '100%';
                game.trayDiv.style.height = '';
                game.trayDiv.style.maxHeight = 'none';
                game.trayDiv.style.flex = '1';
                game.trayDiv.style.minHeight = '0px';
                game.trayDiv.style.overflowY = 'auto';
                game.trayDiv.style.overflowX = 'hidden';
                game.trayDiv.style.pointerEvents = 'auto';
                if (!game.trayScrollSpacer) {
                    game.trayScrollSpacer = document.createElement('div');
                    game.trayScrollSpacer.style.width = '1px';
                    game.trayScrollSpacer.style.pointerEvents = 'none';
                    game.trayDiv.appendChild(game.trayScrollSpacer);
                }
                const visibleTrayCount = Array.isArray(game.tiles) && getTrayFilter(game) !== 'all'
                    ? getVisibleTrayTiles(game).length
                    : trayCount;
                const actualRows = Math.max(1, Math.ceil(visibleTrayCount / trayCols));
                const gapBetween = 4;
                const cellWidthPx = trayRect!.width / trayCols;
                const tileWidthPx = Math.max(20, cellWidthPx - gapBetween);
                const boardHToW = game._boardHToW || 1;
                const avgTileHToW = boardHToW * (game.cols / game.rows);
                const trayRowHeightPx = tileWidthPx * avgTileHToW;
                const totalTrayHeightPx = actualRows * (trayRowHeightPx + gapBetween) + 20;
                game.trayScrollSpacer.style.height = `${totalTrayHeightPx}px`;
            }
            const newTransform = 'none';
            if (game.boardContainer.style.transform !== newTransform) {
                game.boardContainer.style.transform = newTransform;
            }
            game.boardContainer.classList.add('desktop-complex');
        } else {
            if (game.trayDiv) {
                const gapBetween = 4;
                const trayW = trayRect!.width > 0
                    ? trayRect!.width
                    : (game.card ? Math.max(120, game.card.clientWidth - 28) : 360);
                const cellWidthPx = trayW / trayCols;
                const tileWidthPx = Math.max(20, cellWidthPx - gapBetween);
                const boardHToW = game._boardHToW || 1;
                const avgTileHToW = boardHToW * (game.cols / game.rows);
                const trayRowHeightPx = tileWidthPx * avgTileHToW;
                const actualRows = Math.max(1, Math.ceil(trayCount / trayCols));
                const totalTrayHeightPx = actualRows * (trayRowHeightPx + gapBetween) + 8;
                const sizingCount = (game._suppressLayoutReads || game.status !== 'playing')
                    ? (game.tiles?.length || trayCount)
                    : trayCount;
                const sizingRows = Math.max(1, Math.ceil(sizingCount / trayCols));
                const sizingHeightPx = sizingRows * (trayRowHeightPx + gapBetween) + 8;
                const minTrayH = game.hasWon ? 220 : (sizingCount > 0 ? 100 : 170);
                const maxTrayH = game._mobileTrayH || Math.round(window.innerHeight * 0.56);
                const dockMode = game._dockMode || 'normal';
                const tallTrayH = game.hasWon
                    ? 220
                    : (dockMode === 'collapsed'
                        ? 0
                        : (dockMode === 'expanded' ? Math.min(280, Math.max(200, Math.round(window.innerHeight * 0.34))) : 156));
                const targetTrayH = game._boardTall
                    ? tallTrayH
                    : Math.min(maxTrayH, Math.max(minTrayH, Math.ceil(sizingHeightPx)));
                const effectiveMaxH = game._boardTall ? Math.max(tallTrayH, 0) : maxTrayH;
                const effectiveMinH = game._boardTall ? (dockMode === 'collapsed' && !game.hasWon ? 0 : tallTrayH) : minTrayH;

                game.trayDiv.style.position = 'relative';
                game.trayDiv.style.bottom = '';
                game.trayDiv.style.zIndex = '';
                game.trayDiv.style.flex = 'none';
                game.trayDiv.style.minHeight = `${effectiveMinH}px`;
                game.trayDiv.style.top = '';
                game.trayDiv.style.left = '0';
                game.trayDiv.style.width = '100%';
                game.trayDiv.style.height = `${targetTrayH}px`;
                game.trayDiv.style.maxHeight = `${effectiveMaxH}px`;
                if (game.bottomDock) {
                    const collapsedActive = game._boardTall && dockMode === 'collapsed' && !game.hasWon;
                    game.bottomDock.classList.toggle('puzzle-bottom-dock--collapsed', collapsedActive);
                }
                const isBoardBottom = Boolean(game.card && game.card.classList.contains('puzzle-card--board-bottom') && !game._boardTall);
                game.trayDiv.style.margin = game._boardTall
                    ? ''
                    : (isBoardBottom ? '0 auto' : 'auto auto 0 auto');
                game.trayDiv.style.overflowY = 'auto';
                game.trayDiv.style.overflowX = 'hidden';
                if (!game.trayScrollSpacer) {
                    game.trayScrollSpacer = document.createElement('div');
                    game.trayScrollSpacer.style.width = '1px';
                    game.trayScrollSpacer.style.pointerEvents = 'none';
                    game.trayDiv.appendChild(game.trayScrollSpacer);
                }
                game.trayScrollSpacer.style.height = `${totalTrayHeightPx}px`;
            }
            const newMargin = '0px';
            if (game.boardContainer.style.marginBottom !== newMargin) {
                game.boardContainer.style.marginBottom = newMargin;
            }
            if (game.boardContainer.style.transform !== 'none') {
                game.boardContainer.style.transform = 'none';
            }
            game.boardContainer.classList.remove('desktop-complex');
        }
        if (!skipTiles && game.tiles && game.tiles.length > 0) {
            const updates: Array<{ element: HTMLElement; tile: { id: number; currentPos: number; groupId: number; boardX: number; boardY: number; correctRow: number; correctCol: number }; skipAnimation: boolean }> = [];
            game.tiles.forEach((tile: { id: number; currentPos: number; groupId: number; boardX: number; boardY: number; correctRow: number; correctCol: number }) => {
                const el = game.tileElements.get(tile.id);
                if (el) {
                    updates.push({ element: el, tile, skipAnimation: true });
                }
            });
            if (typeof game.batchUpdateTilePositions === 'function') {
                game.batchUpdateTilePositions(updates, true);
            } else {
                updates.forEach(({ element, tile }) => game.updateTileElementPosition(element, tile, true));
            }
        }
        game.updateProgressHUD?.();
    }
}
