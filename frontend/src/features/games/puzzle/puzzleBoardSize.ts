export function updateBoardSize(game: any, skipTiles = false): void {
    if (!game.board || !game.boardContainer) return;

    const boardRatio = (game.cols && game.rows) ? (game.cols / game.rows) : (game.aspectRatio || 1.0);
    if (game.boardContainer.style.aspectRatio !== `${boardRatio}`) {
        game.boardContainer.style.aspectRatio = `${boardRatio}`;
    }

    const isDesktop = window.innerWidth >= 900;
    if (isDesktop) {
        const rightPanel = game.card ? game.card.querySelector('.puzzle-right-panel') : null;
        const rawW = rightPanel && rightPanel.clientWidth > 100 ? rightPanel.clientWidth : (window.innerWidth - 600);
        const rawH = rightPanel && rightPanel.clientHeight > 100 ? rightPanel.clientHeight : (window.innerHeight - 32);

        const availW = Math.max(200, rawW - 10);
        const availH = Math.max(200, rawH - 10);

        const minBoardWidth = Math.min(availW, 480);
        const fitW = Math.min(availW, availH * boardRatio);
        const isExtremeLong = boardRatio < 0.5 || boardRatio > 2.0;

        let targetW: number;
        let targetH: number;
        if (fitW < minBoardWidth && isExtremeLong) {
            targetW = minBoardWidth;
            targetH = targetW / boardRatio;
        } else if (!isExtremeLong) {
            targetW = availW;
            targetH = availH;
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
            card.querySelectorAll('.puzzle-header, .puzzle-stats-row, .puzzle-difficulty-selector, .puzzle-tray-cols-selector, .puzzle-id-selector, .puzzle-allow-long-container, .puzzle-info-warn-box, .puzzle-controls').forEach((el: Element) => {
                const rect = el.getBoundingClientRect();
                if (rect.height <= 0) return;
                const cs = getComputedStyle(el);
                chromeH += rect.height + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
                visibleItems += 1;
            });
            const trayMin = 140;
            const gapsH = (visibleItems + 1) * gap;
            const boxH = card.clientHeight || vh;
            const availForBoth = boxH - padY - chromeH - gapsH - 8;
            const availW = cardW - padX - 4;
            if (availForBoth - trayMin > 120 && availW > 120) {
                const fitWByHeight = (availForBoth - trayMin) * boardRatio;
                const isLongImage = boardRatio < 0.5 || boardRatio > 2.0;
                const targetW = Math.min(availW, isLongImage ? availW : fitWByHeight);
                const targetH = isLongImage
                    ? targetW / boardRatio
                    : Math.min(availForBoth - trayMin, targetW / boardRatio);
                game.boardContainer.style.width = `${targetW.toFixed(1)}px`;
                game.boardContainer.style.height = `${targetH.toFixed(1)}px`;
                game._boardTall = targetH > availForBoth - trayMin + 2;
                const isBoardBottom = Boolean(card.classList.contains('puzzle-card--board-bottom') && !game._boardTall);
                game.boardContainer.style.margin = game._boardTall
                    ? '0 auto'
                    : (isBoardBottom ? '0 auto 0 auto' : 'auto auto 0 auto');
                const maxTrayCap = Math.max(trayMin, Math.round(availForBoth * 0.56));
                const dockMode = game._dockMode || 'normal';
                const tallTrayH = game.hasWon
                    ? 220
                    : (dockMode === 'collapsed'
                        ? 0
                        : (dockMode === 'expanded' ? Math.min(280, Math.max(200, Math.round(vh * 0.34))) : 156));
                game._mobileTrayH = game._boardTall
                    ? Math.max(140, tallTrayH)
                    : Math.min(Math.round(Math.max(trayMin, availForBoth - targetH)), maxTrayCap);
            } else if (availW > 120) {
                const targetH = Math.max(200, Math.min(260, vh * 0.55));
                const targetW = Math.min(availW, targetH * boardRatio);
                game.boardContainer.style.width = `${targetW.toFixed(1)}px`;
                game.boardContainer.style.height = `${(targetW / boardRatio).toFixed(1)}px`;
                game.boardContainer.style.margin = '0 auto';
                game._mobileTrayH = Math.round(Math.max(trayMin, Math.min(200, vh * 0.28)));
            } else {
                game.boardContainer.style.width = '';
                game.boardContainer.style.height = '';
                game.boardContainer.style.margin = '0 auto';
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
                game.trayDiv.style.minHeight = '300px';
                game.trayDiv.style.overflowY = 'auto';
                game.trayDiv.style.overflowX = 'hidden';
                game.trayDiv.style.pointerEvents = 'auto';
                game.trayDiv.style.scrollbarWidth = 'none';
                game.trayDiv.style.msOverflowStyle = 'none';
                if (!game.trayScrollbarStyle) {
                    game.trayScrollbarStyle = document.createElement('style');
                    game.trayScrollbarStyle.textContent = `.puzzle-tray::-webkit-scrollbar { display: none; }`;
                    document.head.appendChild(game.trayScrollbarStyle);
                }
                if (!game.trayScrollSpacer) {
                    game.trayScrollSpacer = document.createElement('div');
                    game.trayScrollSpacer.style.width = '1px';
                    game.trayScrollSpacer.style.pointerEvents = 'none';
                    game.trayDiv.appendChild(game.trayScrollSpacer);
                }
                const actualRows = Math.max(1, Math.ceil(trayCount / trayCols));
                const gapBetween = 4;
                const cellWidthPx = trayRect!.width / trayCols;
                const tileWidthPx = Math.max(20, cellWidthPx - gapBetween);
                const boardHToW = game._boardHToW || 1;
                const avgTileHToW = boardHToW * (game.cols / game.rows);
                const trayRowHeightPx = tileWidthPx * avgTileHToW;
                const totalTrayHeightPx = actualRows * (trayRowHeightPx + gapBetween) + 8;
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
                    : (isBoardBottom ? 'auto auto 0 auto' : '0 auto auto auto');
                game.trayDiv.style.overflowY = 'auto';
                game.trayDiv.style.overflowX = 'hidden';
                game.trayDiv.style.scrollbarWidth = 'none';
                game.trayDiv.style.msOverflowStyle = 'none';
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
            game.tiles.forEach((tile: any) => {
                const el = game.tileElements.get(tile.id);
                if (el) {
                    game.updateTileElementPosition(el, tile, true);
                }
            });
        }
    }
}
