import { getTrayGrid, updateTileElementPosition } from './puzzleDragLayout.js';

export function updateBoardSize(game, skipTiles = false) {
        if (!game.board || !game.boardContainer) return;
        
        const boardRatio = (game.cols && game.rows) ? (game.cols / game.rows) : (game.aspectRatio || 1.0);
        if (game.boardContainer.style.aspectRatio !== `${boardRatio}`) {
            game.boardContainer.style.aspectRatio = `${boardRatio}`;
        }
        
        const isDesktop = window.innerWidth >= 900;
        if (isDesktop) {
            const rightPanel = game.card ? game.card.querySelector('.puzzle-right-panel') : null;
            let rawW = rightPanel && rightPanel.clientWidth > 100 ? rightPanel.clientWidth : (window.innerWidth - 600);
            let rawH = rightPanel && rightPanel.clientHeight > 100 ? rightPanel.clientHeight : (window.innerHeight - 32);

            let availW = Math.max(200, rawW - 10);
            let availH = Math.max(200, rawH - 10);

            // Minimum comfortable board width for tall/long posts so tiles aren't squeezed into thin slivers
            const minBoardWidth = Math.min(availW, 480);

            // Maximum board width that allows the board to fit strictly inside both availW and availH
            let fitW = Math.min(availW, availH * boardRatio);

            const isExtremeLong = boardRatio < 0.5 || boardRatio > 2.0;

            let targetW, targetH;
            if (fitW < minBoardWidth && isExtremeLong) {
                // Extremely long post (falls under filter): enforce minBoardWidth and allow vertical scrolling in rightPanel
                targetW = minBoardWidth;
                targetH = targetW / boardRatio;
            } else if (!isExtremeLong) {
                // Not extremely long on PC: expand to fill available screen width and height (availW and availH) without page scrolling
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
        } else {
            // Телефоны и планшеты: доска больше не «на всю ширину, а высота
            // как получится». У вертикальных фото она вырастала до ~470px,
            // лоток и кнопки уезжали за нижний край, и деталь приходилось
            // тащить через прокрутку страницы — а прокрутка и перетаскивание
            // конфликтуют. Считаем реальный бюджет по высоте: экран минус
            // заголовок, статистика, лоток и кнопки.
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
                card.querySelectorAll('.puzzle-header, .puzzle-stats-row, .puzzle-difficulty-selector, .puzzle-tray-cols-selector, .puzzle-id-selector, .puzzle-allow-long-container, .puzzle-info-warn-box, .puzzle-controls').forEach((el) => {
                    const rect = el.getBoundingClientRect();
                    if (rect.height <= 0) return;
                    // Внешние отступы (у селекторов они 8/2px) — тоже занимают
                    // место в колонке, без них бюджет занижался на ~30px и
                    // кнопки всё равно сползали за нижний край.
                    const cs = getComputedStyle(el);
                    chromeH += rect.height + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
                    visibleItems += 1;
                });
                // Нижняя граница 140px — тот же минимум, что ставится лотку
                // в его inline-стиле: иначе бюджет считал меньше, чем есть.
                const trayMin = 140;
                // Доска и лоток — тоже соседи в этой колонке, поэтому слотов
                // для gap на один больше, чем видимых элементов обвязки.
                const gapsH = (visibleItems + 1) * gap;
                // База — фактическая высота карточки, а не innerHeight: у
                // карточки может быть рамка/свой отступ, и каждый лишний
                // пиксель потом вылезал нижними кнопками за край.
                const boxH = card.clientHeight || vh;
                const availForBoth = boxH - padY - chromeH - gapsH - 8;
                const availW = cardW - padX - 4;
                if (availForBoth - trayMin > 120 && availW > 120) {
                    // Пропорции поля — пропорции картинки: ничего не режем.
                    const fitWByHeight = (availForBoth - trayMin) * boardRatio;
                    // Длинные («супер длинные» и «супер широкие») картинки
                    // НЕ укорачиваем: доска занимает всю ширину и всю свою
                    // длину, даже если она выше экрана — карточка в этом
                    // случае прокручивается.
                    const isLongImage = boardRatio < 0.5 || boardRatio > 2.0;
                    const targetW = Math.min(availW, isLongImage ? availW : fitWByHeight);
                    // Мягкое растяжение по высоте. Высота поля жёстко шла
                    // за пропорцией, и рядом с большим лотком поле выглядело
                    // «плюшкой». Растягиваем до 1.25×: картинка чуть
                    // вытягивается (25% — без сломанных пропорций), зато
                    // поле заметно крупнее, а лотку остаётся остаток.
                    // Больше не даём — начнёт «ломаться» кадр.
                    // ВАЖНО: длинные картинки растяжение не касается — у них
                    // высота без потолка, иначе снова обрежется длина.
                    const targetH = isLongImage
                        ? targetW / boardRatio
                        : Math.min(availForBoth - trayMin, (targetW / boardRatio) * 1.25);
                    game.boardContainer.style.width = `${targetW.toFixed(1)}px`;
                    game.boardContainer.style.height = `${targetH.toFixed(1)}px`;
                    game.boardContainer.style.margin = '0 auto';
                    // Доска выше свободного места — карточка листается.
                    // В этом режиме лоток с кнопками становится «плавающим»
                    // низом (CSS .puzzle-card--tall), иначе они уезжают за
                    // экран вместе с концом длинной доски.
                    game._boardTall = targetH > availForBoth - trayMin + 2;
                    game._mobileTrayH = game._boardTall
                        ? 150
                        : Math.round(Math.max(trayMin, availForBoth - targetH));
                } else if (availW > 120) {
                    // Совсем низкий экран (телефон в ландшафте): вписать всё
                    // нечего и пытаться — держим доску в разумных пределах
                    // по высоте, остальное уходит в прокрутку.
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
        let rect = game._suppressLayoutReads ? game._layoutBoardRect : null;
        if (!rect) {
            rect = game.board.getBoundingClientRect();
            game._layoutBoardRect = rect;
        }
        let trayRect = game._suppressLayoutReads ? game._layoutTrayRect : null;
        if (!trayRect && game.trayDiv) {
            trayRect = game.trayDiv.getBoundingClientRect();
            game._layoutTrayRect = trayRect;
        } else if (!trayRect) {
            trayRect = rect;
            game._layoutTrayRect = rect;
        }
        const w = Math.round(rect.width || game.board.clientWidth || 480);
        const h = Math.round(rect.height || game.board.clientHeight || (w / boardRatio) || 480);
        if (rect.width > 0 && rect.height > 0) {
            game._boardHToW = rect.height / rect.width;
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
            const { trayCellH, trayCols, isDesktop, trayWidthPct } = game._cachedTrayGrid;
            const totalTiles = game.cols * game.rows;
            const trayCount = game._trayTileCount || 0;
            let rows = Math.ceil(trayCount / trayCols);
            if (!game.isPlaying && game.winOverlay && game.winOverlay.classList.contains('visible')) {
                rows = Math.max(rows, isDesktop ? 2 : 3);
            }
            if (isDesktop) {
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
                    const cellWidthPx = trayRect.width / trayCols;
                    const tileWidthPx = Math.max(20, cellWidthPx - gapBetween);
                    const boardHToW = game._boardHToW || 1;
                    const avgTileHToW = boardHToW * (game.cols / game.rows);
                    const trayRowHeightPx = tileWidthPx * avgTileHToW;
                    const totalTrayHeightPx = actualRows * (trayRowHeightPx + gapBetween) + 8;
                    game.trayScrollSpacer.style.height = `${totalTrayHeightPx}px`;
                }
                // Margin is managed based on targetH vs availH above
                const newTransform = `none`;
                if (game.boardContainer.style.transform !== newTransform) {
                    game.boardContainer.style.transform = newTransform;
                }
                game.boardContainer.classList.add('desktop-complex');
            } else {
                // Высоту лотка задаёт бюджет доски (см. updateBoardSize).
                // Прежняя формула «28% высоты доски» не знала, сколько места
                // осталось под кнопки, и у широких фото лоток съедал экран.
                // Лоток растягивается на всю оставшуюся высоту колонки:
                // явная высота оставляла под кнопками пустой зазор.
                if (game.trayDiv) {
                    game.trayDiv.style.position = 'relative';
                    game.trayDiv.style.bottom = '';
                    game.trayDiv.style.zIndex = '';
                    // В «плавающем» режиме (длинная доска) лоток фиксированной
                    // высоты: он прилипает к низу экрана, а не тянется вслед
                    // за листающейся доской.
                    game.trayDiv.style.flex = game._boardTall ? 'none' : '1 1 0%';
                    game.trayDiv.style.minHeight = game._boardTall ? '150px' : '140px';
                    game.trayDiv.style.top = '';
                    game.trayDiv.style.left = '0';
                    game.trayDiv.style.width = '100%';
                    game.trayDiv.style.height = game._boardTall ? '150px' : 'auto';
                    game.trayDiv.style.maxHeight = game._boardTall ? '150px' : 'none';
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
                    const gapBetween = 4;
                    const cellWidthPx = trayRect.width / trayCols;
                    const tileWidthPx = Math.max(20, cellWidthPx - gapBetween);
                    const boardHToW = game._boardHToW || 1;
                    const avgTileHToW = boardHToW * (game.cols / game.rows);
                    const trayRowHeightPx = tileWidthPx * avgTileHToW;
                    const actualRows = Math.max(1, Math.ceil(trayCount / trayCols));
                    const totalTrayHeightPx = actualRows * (trayRowHeightPx + gapBetween) + 8;
                    game.trayScrollSpacer.style.height = `${totalTrayHeightPx}px`;
                }
                const newMargin = `0px`;
                if (game.boardContainer.style.marginBottom !== newMargin) {
                    game.boardContainer.style.marginBottom = newMargin;
                }
                if (game.boardContainer.style.transform !== 'none') {
                    game.boardContainer.style.transform = 'none';
                }
                game.boardContainer.classList.remove('desktop-complex');
            }
            if (!skipTiles && game.tiles && game.tiles.length > 0) {
                game.tiles.forEach(tile => {
                    const el = game.tileElements.get(tile.id);
                    if (el) {
                        game.updateTileElementPosition(el, tile, true);
                    }
                });
            }
        }
}
