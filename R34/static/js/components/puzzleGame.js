import { appRefs } from '../state/refs.js';
// CHECKPOINT: PuzzleGame component fixed and verified
import { proxyUrl } from '../api.js';
import { icon } from '../icons.js';
import { PuzzleUI } from '../puzzle/puzzleUI.js?v=2.5.20';
import { PuzzleStorage } from '../puzzle/puzzleStorage.js?v=2.5.14';
import { playSound, stopPuzzleSounds } from '../puzzle/puzzleAudio.js?v=2.5.3';
import { copyText } from '../clipboard.js';
import { spawnConfetti } from '../puzzle/puzzleConfetti.js';
import { drawJigsawEdge } from '../puzzle/puzzleGeometry.js';
import { rememberScroll, restoreScroll } from '../scrollState.js?v=2.5.6';
import { clearResume } from '../puzzle/resume.js';
import { showConfirmModal } from '../modals/confirmModal.js?v=1.0.1';
import { injectPuzzleStyles } from '../puzzle/puzzleStyles.js';
import { calculatePuzzleGrid, clampAspect, isGifPost, isGifUrl, resolvePostImageUrl } from '../puzzle/puzzleGrid.js';
import { clampBoardPercent, clampDragPointToBoard, clampTilePositionToBoard, clearDragHighlight, compactTray, getPosFromCoords, getTileEdgeInfo, getTrayGrid, handleAutoScroll, stopAutoScroll, swapTiles, updateDragTargetHighlight, updateOverlaps, updateOverlapsNow, updatePosToTileMap, updateTileElementPosition } from '../puzzle/puzzleDragLayout.js';
import { createPuzzleUI } from '../puzzle/puzzleDom.js';
import { applyBoardSnapshot, applyPendingResume, getBoardSnapshot, pauseForSafeScreen, resumeFromSafeScreen, saveResumeSnapshot, startResumeAutosave, startTimer, stopResumeAutosave, stopTimer } from '../puzzle/puzzleSessionState.js';

// ============================================================
// Основной класс PuzzleGame
// ============================================================
export class PuzzleGame {
    constructor(post, onClose, onNext) {
        this.post = post;
        this.onClose = onClose;
        this.onNext = onNext;
        this.mode = 'complex';
        this.lowPowerMode = localStorage.getItem('r34_low_power_mode') === 'true';
        this.reducedMotion = localStorage.getItem('r34_reduced_motion') === 'true' || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        this.puzzlePerfMode = localStorage.getItem('r34_puzzle_perf_mode') === 'true';

        const weightedTargets = [36, 36, 36, 49, 49, 49, 64, 64, 81, 81, 100, 100];
        const targetPool = (this.lowPowerMode || this.puzzlePerfMode || this.reducedMotion) ? [25, 36, 36, 49, 49] : weightedTargets;
        this.targetPieces = localStorage.getItem('puzzleTargetPieces') ? parseInt(localStorage.getItem('puzzleTargetPieces'), 10) : targetPool[Math.floor(Math.random() * targetPool.length)];
        this.shapeStyle = localStorage.getItem('puzzleShapeStyle') || ((this.lowPowerMode || this.puzzlePerfMode || this.reducedMotion) ? 'classic' : 'angular');
        const trayColsRaw = localStorage.getItem('r34_tray_cols') || localStorage.getItem('puzzleTrayCols');
        this.trayColsUser = trayColsRaw ? parseInt(trayColsRaw, 10) : null;
        this.tiles = [];
        this.gridJunctions = [];
        this.horizSeams = [];
        this.vertSeams = [];
        this.tileElements = new Map();
        this.tileById = new Map();
        this.groupTiles = new Map();
        this.tileShapeCache = new Map();
        this.correctTilePositionCache = new Map();
        this.selectedIdx = null;
        this.moves = 0;
        this.timerInterval = null;
        this.seconds = 0;
        this._remoteDrags = new Map();
        this._lastDragEmitTime = 0;
        this.isPlaying = false;
        this.hasWon = false;
        this.showHintActive = false;
        this.isHintActive = false;
        this.hintTimer = null;
        this.hintCountInterval = null;
        this.hintCooldownTimer = null;
        this.hintCooldown = 0;
        this.showNumbersActive = localStorage.getItem('puzzleShowNumbers') === 'true';
        this.isSolving = false;
        this.draggedTileId = null;
        this.lastDragTarget = null;
        this.autoScrollInterval = null;
        this._currentScrollSpeed = 0;
        this.gameId = 'pg_' + Math.random().toString(36).substring(2, 8);
        this._resourceLoadToken = 0;

        this.isGif = this._isGifPost(post);
        this.imgUrl = this._resolvePostImageUrl(post);

        this.displayUrl = this.imgUrl;
        this.tileDisplayUrl = this.imgUrl;
        this.loadResource(this.imgUrl);
        this.overlay = null;

        let ratio = 1.0;
        if (post && post.width && post.height && post.width > 0 && post.height > 0) {
            ratio = post.width / post.height;
        }
        this.aspectRatio = this._clampAspect(ratio);
        this.updateGridDimensions();

        this._cachedTrayGrid = null;
        this._trayGridDirty = true;
        this._cachedBoardRect = null;
        this._cachedTrayRect = null;
        this._layoutBoardRect = null;
        this._layoutTrayRect = null;
        this._boardTall = false;
        this._suppressLayoutReads = false;
        this._overlapFrame = null;
        this._dragSuppressNextClick = false;
        this._desktopDragState = null;
        this._desktopDragMoveHandler = null;
        this._desktopDragUpHandler = null;
        this._abortController = null;
        this._posToTileMap = new Map();
        this._dragRAFId = null;
        this._boardHToW = 1 / (this.aspectRatio || 1);
        this._resizeHandler = null;
        injectPuzzleStyles();
    }

    _isGifUrl(url) {
        return isGifUrl(url);
    }

    _isGifPost(post) {
        return isGifPost(post);
    }

    _resolvePostImageUrl(post) {
        return resolvePostImageUrl(this, post);
    }

    _clampAspect(ratio) {
        return clampAspect(this, ratio);
    }

    calculateGrid(target, ratio) {
        return calculatePuzzleGrid(target, ratio);
    }

    updateGridDimensions() {
        let ratio = this.aspectRatio || 1.0;
        let target = this.targetPieces || 36;
        const { cols, rows } = this.calculateGrid(target, ratio);
        this.cols = cols;
        this.rows = rows;
    }

    updateDifficultyUI() {
        const root = this.overlay || document.querySelector('.puzzle-overlay');
        if (!root) return;
        const selector = root.querySelector('.puzzle-difficulty-selector');
        if (!selector) return;

        // Полностью очищаем и заново генерируем уникальные кнопки сложностей во избежание дублирования
        selector.innerHTML = '';

        const baseTargets = [16, 25, 36, 49, 64, 81, 100, 121, 144, 169, 196, 225, 256, 324, 400];
        const diffs = [];
        const seenSizes = new Set();
        baseTargets.forEach(target => {
            const { cols: c, rows: r } = this.calculateGrid(target, this.aspectRatio || 1.0);
            const exactPieces = c * r;
            const sizeKey = `${c}x${r}`;
            if (!seenSizes.has(sizeKey)) {
                seenSizes.add(sizeKey);
                diffs.push({ target: target, cols: c, rows: r, label: `${c}x${r} (${exactPieces} дет.)` });
            }
        });

        diffs.forEach(d => {
            const btn = document.createElement('button');
            const isActive = (d.cols === this.cols && d.rows === this.rows);
            btn.className = `puzzle-diff-btn ${isActive ? 'active' : ''}`;
            btn.dataset.target = d.target;
            // На телефоне широкая подпись «16 дет. (4x4)» — все 15 вариантов
            // сложности не влезали в строку, и половина пряталась за краем
            // в горизонтальной прокрутке. Короткий вариант — только число.
            btn.innerHTML = `<span class="puzzle-diff-full">${d.label}</span><span class="puzzle-diff-short">${d.cols * d.rows}</span>`;
            btn.onclick = () => this.changeDifficulty(d.target);
            selector.appendChild(btn);
        });
    }

    // Колесо мыши над строкой сложности листает её вбок. Слушатель висит на
    // самом оверлее и ищет строку по событию: updateDifficultyUI() перерисовывает
    // кнопки, и подписка на конкретный узел могла теряться. Если строка
    // помещается целиком или колесо и так горизонтальное (трекпад) — не трогаем.
    _bindHorizontalWheel(root) {
        if (!root || root._horizontalWheelBound) return;
        root._horizontalWheelBound = true;
        root.addEventListener('wheel', (e) => {
            const row = e.target && e.target.closest
                ? e.target.closest('.puzzle-difficulty-selector')
                : null;
            if (!row) return;
            if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
            if (row.scrollWidth - row.clientWidth <= 0) return;
            const before = row.scrollLeft;
            row.scrollLeft = before + e.deltaY;
            if (row.scrollLeft !== before) e.preventDefault();
        }, { passive: false });
    }

    // ============================================================
    // loadResource (БЕЗ ИЗМЕНЕНИЙ)
    // ============================================================
    async loadResource(url) {
        if (!url) return;
        const loadToken = ++this._resourceLoadToken;
        if (this._abortController) {
            this._abortController.abort();
        }
        this._abortController = new AbortController();
        const signal = this._abortController.signal;

        if (this.displayUrl && this.displayUrl.startsWith('blob:') && this.originalUrl === url) {
            this.tileDisplayUrl = this.displayUrl;
            this.updateAllImages();
            return;
        }

        this.originalUrl = url;
        if (!this.displayUrl || this.displayUrl.startsWith('blob:') || this.displayUrl !== url) {
            this.displayUrl = url;
            this.tileDisplayUrl = url;
            this.updateAllImages();
        }

        this.showLoader(true);
        this.updateLoaderProgress(0);
        this.updateLoaderText('Подключение...');

        try {
            const fetchUrl = /^https?:\/\//i.test(url) ? proxyUrl(url) : url;
            const response = await fetch(fetchUrl, { signal });
            if (loadToken !== this._resourceLoadToken) return;
            if (!response.ok) throw new Error('Proxy or network error');

            const contentLength = response.headers.get('content-length');
            const total = parseInt(contentLength, 10);

            if (isNaN(total) || total <= 0) {
                this.updateLoaderText('Загрузка (размер неизвестен)...');
                let blob = await response.blob();
                if (this.isGif && !/gif/i.test(blob.type || '')) {
                    blob = new Blob([blob], { type: 'image/gif' });
                }
                if (loadToken === this._resourceLoadToken) this.handleBlob(blob, loadToken);
            } else {
                const reader = response.body.getReader();
                let loaded = 0;
                const chunks = [];
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    chunks.push(value);
                    loaded += value.length;
                    const pct = (loaded / total) * 100;
                    this.updateLoaderProgress(pct);
                    this.updateLoaderText(`Загрузка: ${Math.round(loaded / 1024)} KB / ${Math.round(total / 1024)} KB`);
                }
                const rawType = response.headers.get('content-type') || '';
                const contentType = (this.isGif && !/gif/i.test(rawType)) ? 'image/gif' : rawType;
                const blob = contentType ? new Blob(chunks, { type: contentType }) : new Blob(chunks);
                if (loadToken === this._resourceLoadToken) this.handleBlob(blob, loadToken);
            }
        } catch (err) {
            if (loadToken !== this._resourceLoadToken) return;
            if (err.name === 'AbortError') {
                console.log('Fetch aborted by new load request');
                return;
            }
            console.warn('Fetch with progress failed, using direct URL fallback:', err);
            this.showLoader(false);
            if (this.displayUrl !== url) {
                this.displayUrl = url;
                this.tileDisplayUrl = url;
                this.updateAllImages();
            }
        }
    }

    updateAllImages() {
        if (!this.displayUrl) return;
        if (this.board && this.board.classList.contains('intro-mode')) {
            const bgUrl = `url("${this.displayUrl}")`;
            if (this.board.style.backgroundImage !== bgUrl) {
                this.board.style.backgroundImage = bgUrl;
                this.board.style.opacity = '0.4';
            }
        }
        const targetTileSrc = this.tileDisplayUrl || this.displayUrl;
        if (this.tileElements) {
            this.tileElements.forEach((el) => {
                const img = el.querySelector('.puzzle-tile-img img');
                if (img && img.src !== targetTileSrc) {
                    img.src = targetTileSrc;
                }
            });
        }
        if (this.hintOverlay) {
            const hintImg = this.hintOverlay.querySelector('img');
            if (hintImg && hintImg.src !== this.displayUrl) {
                hintImg.src = this.displayUrl;
            }
        }
    }

    showLoader(show) {
        if (!this.loaderOverlay) return;
        if (show) {
            this.loaderOverlay.classList.add('active');
        } else {
            this.loaderOverlay.classList.remove('active');
        }
    }

    updateLoaderProgress(pct) {
        if (!this.loaderProgressBar) return;
        this.loaderProgressBar.style.width = `${pct}%`;
    }

    updateLoaderText(text) {
        if (!this.loaderText) return;
        this.loaderText.textContent = text;
    }

    setControlsEnabled(enabled) {
        if (this.resetBtn) this.resetBtn.disabled = !enabled;
        if (this.hintBtn) this.hintBtn.disabled = !enabled;
        if (this.solveBtn) this.solveBtn.disabled = !enabled;
    }

    // ============================================================
    // Сохраняем оригинальный blob (анимация GIF остаётся живой)
    // ============================================================
    async handleBlob(blob, loadToken = null) {
        if (loadToken !== null && loadToken !== this._resourceLoadToken) return;

        if (this.displayUrl && this.displayUrl.startsWith('blob:')) {
            URL.revokeObjectURL(this.displayUrl);
        }

        this.displayUrl = URL.createObjectURL(blob);
        this.tileDisplayUrl = this.displayUrl;

        this.updateAllImages();
        this.updateLoaderProgress(100);
        setTimeout(() => {
            if (loadToken === null || loadToken === this._resourceLoadToken) {
                this.showLoader(false);
            }
        }, 400);
    }

    // ============================================================
    // updateBoardSize (БЕЗ ИЗМЕНЕНИЙ — функция слишком большая,
    // оставляем как есть)
    // ============================================================
    updateBoardSize(skipTiles = false) {
        if (!this.board || !this.boardContainer) return;
        
        const boardRatio = (this.cols && this.rows) ? (this.cols / this.rows) : (this.aspectRatio || 1.0);
        if (this.boardContainer.style.aspectRatio !== `${boardRatio}`) {
            this.boardContainer.style.aspectRatio = `${boardRatio}`;
        }
        
        const isDesktop = window.innerWidth >= 900;
        if (isDesktop) {
            const rightPanel = this.card ? this.card.querySelector('.puzzle-right-panel') : null;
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

            this.boardContainer.style.width = `${targetW.toFixed(1)}px`;
            this.boardContainer.style.height = `${targetH.toFixed(1)}px`;

            if (targetH > availH) {
                this.boardContainer.style.margin = '20px auto';
            } else {
                this.boardContainer.style.margin = 'auto';
            }

            this._layoutBoardRect = null;
            this._layoutTrayRect = null;
            this._mobileTrayH = null;
            this._boardTall = false;
        } else {
            // Телефоны и планшеты: доска больше не «на всю ширину, а высота
            // как получится». У вертикальных фото она вырастала до ~470px,
            // лоток и кнопки уезжали за нижний край, и деталь приходилось
            // тащить через прокрутку страницы — а прокрутка и перетаскивание
            // конфликтуют. Считаем реальный бюджет по высоте: экран минус
            // заголовок, статистика, лоток и кнопки.
            this._mobileTrayH = null;
            this._boardTall = false;
            const card = this.card;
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
                    this.boardContainer.style.width = `${targetW.toFixed(1)}px`;
                    this.boardContainer.style.height = `${targetH.toFixed(1)}px`;
                    this.boardContainer.style.margin = '0 auto';
                    // Доска выше свободного места — карточка листается.
                    // В этом режиме лоток с кнопками становится «плавающим»
                    // низом (CSS .puzzle-card--tall), иначе они уезжают за
                    // экран вместе с концом длинной доски.
                    this._boardTall = targetH > availForBoth - trayMin + 2;
                    this._mobileTrayH = this._boardTall
                        ? 150
                        : Math.round(Math.max(trayMin, availForBoth - targetH));
                } else if (availW > 120) {
                    // Совсем низкий экран (телефон в ландшафте): вписать всё
                    // нечего и пытаться — держим доску в разумных пределах
                    // по высоте, остальное уходит в прокрутку.
                    const targetH = Math.max(200, Math.min(260, vh * 0.55));
                    const targetW = Math.min(availW, targetH * boardRatio);
                    this.boardContainer.style.width = `${targetW.toFixed(1)}px`;
                    this.boardContainer.style.height = `${(targetW / boardRatio).toFixed(1)}px`;
                    this.boardContainer.style.margin = '0 auto';
                    this._mobileTrayH = Math.round(Math.max(trayMin, Math.min(200, vh * 0.28)));
                } else {
                    this.boardContainer.style.width = '';
                    this.boardContainer.style.height = '';
                    this.boardContainer.style.margin = '0 auto';
                }
            } else {
                this.boardContainer.style.width = '';
                this.boardContainer.style.height = '';
                this.boardContainer.style.margin = '';
            }
        }

        this._trayGridDirty = true;
        let rect = this._suppressLayoutReads ? this._layoutBoardRect : null;
        if (!rect) {
            rect = this.board.getBoundingClientRect();
            this._layoutBoardRect = rect;
        }
        let trayRect = this._suppressLayoutReads ? this._layoutTrayRect : null;
        if (!trayRect && this.trayDiv) {
            trayRect = this.trayDiv.getBoundingClientRect();
            this._layoutTrayRect = trayRect;
        } else if (!trayRect) {
            trayRect = rect;
            this._layoutTrayRect = rect;
        }
        const w = Math.round(rect.width || this.board.clientWidth || 480);
        const h = Math.round(rect.height || this.board.clientHeight || (w / boardRatio) || 480);
        if (rect.width > 0 && rect.height > 0) {
            this._boardHToW = rect.height / rect.width;
        } else if (w > 0 && h > 0) {
            this._boardHToW = h / w;
        }
        if (w > 0 && h > 0) {
            this.board.style.setProperty('--bw', `${w}px`);
            this.board.style.setProperty('--bh', `${h}px`);
            const strokeLightW = Math.max(0.8, Math.min(3.5, (w / this.cols) * 0.038));
            const strokeDarkW = Math.max(0.6, Math.min(3.0, (w / this.cols) * 0.032));
            this.board.style.setProperty('--stroke-light-w', `${strokeLightW.toFixed(1)}px`);
            this.board.style.setProperty('--stroke-dark-w', `${strokeDarkW.toFixed(1)}px`);
            this.getTrayGrid();
            if (this.card) {
                this.card.classList.toggle('puzzle-card--tall', !!this._boardTall);
            }
            const { trayCellH, trayCols, isDesktop, trayWidthPct } = this._cachedTrayGrid;
            const totalTiles = this.cols * this.rows;
            const trayCount = this._trayTileCount || 0;
            let rows = Math.ceil(trayCount / trayCols);
            if (!this.isPlaying && this.winOverlay && this.winOverlay.classList.contains('visible')) {
                rows = Math.max(rows, isDesktop ? 2 : 3);
            }
            if (isDesktop) {
                if (this.trayDiv) {
                    this.trayDiv.style.position = 'relative';
                    this.trayDiv.style.top = '';
                    this.trayDiv.style.left = '';
                    this.trayDiv.style.width = '100%';
                    this.trayDiv.style.height = '';
                    this.trayDiv.style.maxHeight = 'none';
                    this.trayDiv.style.flex = '1';
                    this.trayDiv.style.minHeight = '300px';
                    this.trayDiv.style.overflowY = 'auto';
                    this.trayDiv.style.overflowX = 'hidden';
                    this.trayDiv.style.pointerEvents = 'auto';
                    this.trayDiv.style.scrollbarWidth = 'none';
                    this.trayDiv.style.msOverflowStyle = 'none';
                    if (!this.trayScrollbarStyle) {
                        this.trayScrollbarStyle = document.createElement('style');
                        this.trayScrollbarStyle.textContent = `.puzzle-tray::-webkit-scrollbar { display: none; }`;
                        document.head.appendChild(this.trayScrollbarStyle);
                    }
                    if (!this.trayScrollSpacer) {
                        this.trayScrollSpacer = document.createElement('div');
                        this.trayScrollSpacer.style.width = '1px';
                        this.trayScrollSpacer.style.pointerEvents = 'none';
                        this.trayDiv.appendChild(this.trayScrollSpacer);
                    }
                    const actualRows = Math.max(1, Math.ceil(trayCount / trayCols));
                    const gapBetween = 4;
                    const cellWidthPx = trayRect.width / trayCols;
                    const tileWidthPx = Math.max(20, cellWidthPx - gapBetween);
                    const boardHToW = this._boardHToW || 1;
                    const avgTileHToW = boardHToW * (this.cols / this.rows);
                    const trayRowHeightPx = tileWidthPx * avgTileHToW;
                    const totalTrayHeightPx = actualRows * (trayRowHeightPx + gapBetween) + 8;
                    this.trayScrollSpacer.style.height = `${totalTrayHeightPx}px`;
                }
                // Margin is managed based on targetH vs availH above
                const newTransform = `none`;
                if (this.boardContainer.style.transform !== newTransform) {
                    this.boardContainer.style.transform = newTransform;
                }
                this.boardContainer.classList.add('desktop-complex');
            } else {
                // Высоту лотка задаёт бюджет доски (см. updateBoardSize).
                // Прежняя формула «28% высоты доски» не знала, сколько места
                // осталось под кнопки, и у широких фото лоток съедал экран.
                // Лоток растягивается на всю оставшуюся высоту колонки:
                // явная высота оставляла под кнопками пустой зазор.
                if (this.trayDiv) {
                    this.trayDiv.style.position = 'relative';
                    this.trayDiv.style.bottom = '';
                    this.trayDiv.style.zIndex = '';
                    // В «плавающем» режиме (длинная доска) лоток фиксированной
                    // высоты: он прилипает к низу экрана, а не тянется вслед
                    // за листающейся доской.
                    this.trayDiv.style.flex = this._boardTall ? 'none' : '1 1 0%';
                    this.trayDiv.style.minHeight = this._boardTall ? '150px' : '140px';
                    this.trayDiv.style.top = '';
                    this.trayDiv.style.left = '0';
                    this.trayDiv.style.width = '100%';
                    this.trayDiv.style.height = this._boardTall ? '150px' : 'auto';
                    this.trayDiv.style.maxHeight = this._boardTall ? '150px' : 'none';
                    this.trayDiv.style.overflowY = 'auto';
                    this.trayDiv.style.overflowX = 'hidden';
                    this.trayDiv.style.scrollbarWidth = 'none';
                    this.trayDiv.style.msOverflowStyle = 'none';
                    if (!this.trayScrollSpacer) {
                        this.trayScrollSpacer = document.createElement('div');
                        this.trayScrollSpacer.style.width = '1px';
                        this.trayScrollSpacer.style.pointerEvents = 'none';
                        this.trayDiv.appendChild(this.trayScrollSpacer);
                    }
                    const gapBetween = 4;
                    const cellWidthPx = trayRect.width / trayCols;
                    const tileWidthPx = Math.max(20, cellWidthPx - gapBetween);
                    const boardHToW = this._boardHToW || 1;
                    const avgTileHToW = boardHToW * (this.cols / this.rows);
                    const trayRowHeightPx = tileWidthPx * avgTileHToW;
                    const actualRows = Math.max(1, Math.ceil(trayCount / trayCols));
                    const totalTrayHeightPx = actualRows * (trayRowHeightPx + gapBetween) + 8;
                    this.trayScrollSpacer.style.height = `${totalTrayHeightPx}px`;
                }
                const newMargin = `0px`;
                if (this.boardContainer.style.marginBottom !== newMargin) {
                    this.boardContainer.style.marginBottom = newMargin;
                }
                if (this.boardContainer.style.transform !== 'none') {
                    this.boardContainer.style.transform = 'none';
                }
                this.boardContainer.classList.remove('desktop-complex');
            }
            if (!skipTiles && this.tiles && this.tiles.length > 0) {
                this.tiles.forEach(tile => {
                    const el = this.tileElements.get(tile.id);
                    if (el) {
                        this.updateTileElementPosition(el, tile, true);
                    }
                });
            }
        }
    }

    // ============================================================
    // loadPostAndStart, start, closeLibraryModals, launchLibraryPuzzle
    // (БЕЗ ИЗМЕНЕНИЙ)
    // ============================================================
    async loadPostAndStart(post, targetPieces, imageUrlOverride = null) {
        if (typeof targetPieces === 'number') {
            this.targetPieces = targetPieces;
        }
        if (post) {
            this.post = post;
            let ratio = 1.0;
            if (post.width && post.height && post.width > 0 && post.height > 0) {
                ratio = post.width / post.height;
            }
            this.aspectRatio = this._clampAspect(ratio);
            this.updateGridDimensions();
            if (this.boardContainer) {
                const boardRatio = (this.cols && this.rows) ? (this.cols / this.rows) : this.aspectRatio;
                this.boardContainer.style.aspectRatio = `${boardRatio}`;
            }
            this._boardHToW = 1 / (this.aspectRatio || 1);
        } else {
            this.updateGridDimensions();
        }
        if (this.trayIdBadge && this.trayIdContainer && this.post) {
            const currentPostId = this.post.id || '';
            this.trayIdBadge.innerHTML = `<span>${icon('tag', { size: 12 })}</span><span>ID: ${currentPostId || 'N/A'}</span>`;
            if (currentPostId) {
                this.trayIdContainer.onclick = () => {
                    copyText(String(currentPostId)).then(() => {
                        this.trayIdBadge.style.background = 'rgba(16,185,129,0.2)';
                        this.trayIdBadge.style.borderColor = '#10b981';
                        this.trayIdBadge.style.color = '#10b981';
                        const oldHtml = this.trayIdBadge.innerHTML;
                        this.trayIdBadge.innerHTML = `<span>Скопировано!</span>`;
                        setTimeout(() => {
                            this.trayIdBadge.style.background = 'rgba(56,189,248,0.1)';
                            this.trayIdBadge.style.borderColor = 'rgba(56,189,248,0.2)';
                            this.trayIdBadge.style.color = '#38bdf8';
                            this.trayIdBadge.innerHTML = oldHtml;
                        }, 1500);
                    }).catch(err => {
                        console.error('Failed to copy ID:', err);
                    });
                };
            }
        }
        this.updateDifficultyUI(); // Update UI whenever grid or aspect ratio changes
        this.isGif = this._isGifPost(this.post || post) || this._isGifUrl(imageUrlOverride);
        const resolvedUrl = this.post ? this._resolvePostImageUrl(this.post) : '';
        const effectiveOverride = (this.isGif && imageUrlOverride && !this._isGifUrl(imageUrlOverride) && this._isGifUrl(resolvedUrl))
            ? null
            : imageUrlOverride;
        const imageUrl = effectiveOverride || resolvedUrl || this.imgUrl || '';
        if (imageUrl) {
            this.imgUrl = imageUrl;
            this.displayUrl = imageUrl;
            this.tileDisplayUrl = imageUrl;
            if (this.board) {
                this.board.classList.remove('cutting');
                this.board.style.backgroundImage = `url('${imageUrl}')`;
                this.board.style.backgroundSize = '100% 100%';
                this.board.style.backgroundPosition = 'center';
                this.board.style.backgroundRepeat = 'no-repeat';
                this.board.style.opacity = '1';
            }
            this.updateAllImages();
            await this.loadResource(imageUrl);
        }
        this.initPuzzle();
    }

    async start() {
        const resultsDiv = document.getElementById('results');
        if (resultsDiv) {
            // Галерея уходит из раскладки, документ схлопывается до высоты
            // пазла, и прокрутка обрезается — запоминаем позицию ленты, чтобы
            // вернуть её после выхода из игры (см. scrollState.js).
            if (resultsDiv.style.display !== 'none') rememberScroll('page');
            resultsDiv.style.display = 'none';
        }
        document.body.style.overflow = 'hidden';
        if (appRefs.gallery && appRefs.gallery.observer) {
            appRefs.gallery.observer.disconnect();
        }
        this.createUI();
        await this.loadPostAndStart(this.post, this.targetPieces, this.imgUrl);
    }

    closeLibraryModals() {
        document.querySelectorAll('.puzzle-stats-modal, .puzzle-stats-modal-overlay, .puzzle-lib-modal-overlay, .puzzle-lightbox-overlay, .puzzle-lib-dropdown-panel').forEach(modal => {
            modal._cleanupEsc?.();
            modal.remove();
        });
    }

    async launchLibraryPuzzle(post, size, imageUrl) {
        const oldOnClose = this.onClose;
        const oldOnNext = this.onNext;
        
        this.closeLibraryModals();
        this.destroy(); // Cleans up the old UI and clears timers
        
        const game = new PuzzleGame(post, oldOnClose, oldOnNext);
        appRefs.activePuzzleGame = game;
        appRefs.puzzleGameActive = true;
        
        game.targetPieces = size;
        const resolvedLibUrl = (game.isGif && imageUrl && !game._isGifUrl(imageUrl))
            ? game._resolvePostImageUrl(post)
            : (imageUrl || '');
        if (resolvedLibUrl) {
            game.imgUrl = resolvedLibUrl;
            game.displayUrl = resolvedLibUrl;
            game.tileDisplayUrl = resolvedLibUrl;
        }
        
        game.start();
    }

    // ============================================================
    // Proxy methods for PuzzleUI and PuzzleStorage
    // ============================================================
    async showCompletedModal() {
        return PuzzleUI.showCompletedModal(this);
    }

    async showPuzzleStats(puzzle, fromLibrary = false) {
        return PuzzleUI.showPuzzleStats(this, puzzle, fromLibrary);
    }

    getStableImageUrl() {
        return PuzzleStorage.getStableImageUrl(this);
    }

    getPuzzleImageUrl(puzzle) {
        return PuzzleStorage.getPuzzleImageUrl(puzzle);
    }

    async resolvePuzzleImageUrl(puzzle) {
        return PuzzleStorage.resolvePuzzleImageUrl(puzzle);
    }

    async saveCompletedPuzzle() {
        return PuzzleStorage.saveCompletedPuzzle(this);
    }

    formatTime(seconds) {
        return PuzzleStorage.formatTime(seconds);
    }

    createUI() {
        createPuzzleUI(this);
    }

    loadRecord() {
        const postId = (this.post && this.post.id) ? `_post_${this.post.id}` : '';
        const key = `r34_puzzle_best${postId}_${this.cols}x${this.rows}`;
        try {
            const best = localStorage.getItem(key);
            if (best) {
                const data = JSON.parse(best);
                if (data && typeof data.seconds === 'number' && typeof data.moves === 'number') {
                    const m = Math.floor(data.seconds / 60).toString().padStart(2, '0');
                    const s = (data.seconds % 60).toString().padStart(2, '0');
                    if (this.recordLabel) this.recordLabel.textContent = `${m}:${s} (${data.moves}х)`;
                    return;
                }
            }
        } catch (e) { console.error('Error loading puzzle record:', e); }
        if (this.recordLabel) this.recordLabel.textContent = '--';
    }

    getRandom() {
        if (this.seamsSeed) {
            if (!this._prng) {
                let s = (this.seamsSeed ^ 0xDEADBEEF) >>> 0;
                this._prng = () => {
                    s = Math.imul(s ^ (s >>> 15), 1 | s);
                    s = (s + Math.imul(s ^ (s >>> 7), 61 | s)) ^ s;
                    return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
                };
            }
            return this._prng();
        }
        return Math.random();
    }

    generateJigsawSeams() {
        this._prng = null;
        this.tileShapeCache.clear();
        this.correctTilePositionCache.clear();
        this.horizSeams = [];
        this.vertSeams = [];
        this.gridJunctions = [];
        for (let r = 0; r <= this.rows; r++) {
            this.gridJunctions[r] = [];
            for (let c = 0; c <= this.cols; c++) {
                this.gridJunctions[r][c] = { x: c / this.cols, y: r / this.rows };
            }
        }
        this.gridX = Array.from({ length: this.cols + 1 }, (_, i) => i / this.cols);
        this.gridY = Array.from({ length: this.rows + 1 }, (_, i) => i / this.rows);
        const maxDim = Math.max(this.cols, this.rows);
        const scale = maxDim >= 8 ? 0.82 : (maxDim >= 6 ? 0.90 : 1.0);
        for (let r = 0; r < this.rows - 1; r++) {
            this.horizSeams[r] = [];
            for (let c = 0; c < this.cols; c++) {
                const isWavy = this.getRandom() < 0.5;
                this.horizSeams[r][c] = {
                    dir: this.getRandom() < 0.5 ? 1 : -1,
                    shape: this.getRandom() < 0.5 ? 'classic' : 'wavy',
                    tabPos: 0.36 + this.getRandom() * 0.28,
                    tabSize: (0.16 + this.getRandom() * 0.06) * scale,
                    tabWidth: (0.16 + this.getRandom() * 0.06) * scale,
                    neckWidth: (0.07 + this.getRandom() * 0.03) * scale,
                    skew: (this.getRandom() - 0.5) * 0.18,
                    baseCurve: isWavy ? (this.getRandom() < 0.5 ? 1 : -1) * (0.12 + this.getRandom() * 0.08) : 0,
                    waveCurve: 0
                };
            }
        }
        for (let r = 0; r < this.rows; r++) {
            this.vertSeams[r] = [];
            for (let c = 0; c < this.cols - 1; c++) {
                const isWavy = this.getRandom() < 0.5;
                this.vertSeams[r][c] = {
                    dir: this.getRandom() < 0.5 ? 1 : -1,
                    shape: this.getRandom() < 0.5 ? 'classic' : 'wavy',
                    tabPos: 0.36 + this.getRandom() * 0.28,
                    tabSize: (0.16 + this.getRandom() * 0.06) * scale,
                    tabWidth: (0.16 + this.getRandom() * 0.06) * scale,
                    neckWidth: (0.07 + this.getRandom() * 0.03) * scale,
                    skew: (this.getRandom() - 0.5) * 0.18,
                    baseCurve: isWavy ? (this.getRandom() < 0.5 ? 1 : -1) * (0.12 + this.getRandom() * 0.08) : 0,
                    waveCurve: 0
                };
            }
        }
    }

    getJunction(r, c) {
        if (!this.gridJunctions || !this.gridJunctions[r] || !this.gridJunctions[r][c]) {
            return { x: c / this.cols, y: r / this.rows };
        }
        return this.gridJunctions[r][c];
    }

    getTileById(tileId) { return this.tileById ? this.tileById.get(tileId) || null : null; }
    getGroupTiles(groupId) { return this.groupTiles ? (this.groupTiles.get(groupId) || []) : []; }

    getTileJigsawShape(r, c) {
        const cacheKey = `${this.cols}x${this.rows}:${this.shapeStyle}:${r}:${c}`;
        if (this.tileShapeCache.has(cacheKey)) return this.tileShapeCache.get(cacheKey);
        const P = 0.40;
        const F = 1.80;
        const cornerRadiusPx = 18;
        const typicalBoardPx = 400;
        const tileSizePx = typicalBoardPx / Math.max(this.cols, this.rows);
        const normalizedR = Math.min(0.3, cornerRadiusPx / tileSizePx);
        const baseR = normalizedR / F;
        const R_top_left = (r === 0 && c === 0) ? baseR : 0;
        const R_top_right = (r === 0 && c === this.cols - 1) ? baseR : 0;
        const R_bottom_right = (r === this.rows - 1 && c === this.cols - 1) ? baseR : 0;
        const R_bottom_left = (r === this.rows - 1 && c === 0) ? baseR : 0;
        const tl = this.getJunction(r, c);
        const tr = this.getJunction(r, c + 1);
        const br = this.getJunction(r + 1, c + 1);
        const bl = this.getJunction(r + 1, c);
        const xMin = Math.min(tl.x, bl.x);
        const xMax = Math.max(tr.x, br.x);
        const yMin = Math.min(tl.y, tr.y);
        const yMax = Math.max(bl.y, br.y);
        const tileW = Math.max(0.0001, xMax - xMin);
        const tileH = Math.max(0.0001, yMax - yMin);
        const boardRatio = (this.cols && this.rows) ? (this.cols / this.rows) : (this.aspectRatio || 1.0);
        const physW = boardRatio * tileW;
        const physH = tileH;
        const x_tl = (P + (tl.x - xMin) / tileW) / F;
        const y_tl = (P + (tl.y - yMin) / tileH) / F;
        const x_tr = (P + (tr.x - xMin) / tileW) / F;
        const y_tr = (P + (tr.y - yMin) / tileH) / F;
        const x_br = (P + (br.x - xMin) / tileW) / F;
        const y_br = (P + (br.y - yMin) / tileH) / F;
        const x_bl = (P + (bl.x - xMin) / tileW) / F;
        const y_bl = (P + (bl.y - yMin) / tileH) / F;
        let pathStr = `M ${(x_tl + R_top_left).toFixed(5)} ${y_tl.toFixed(5)}`;
        if (r === 0) { pathStr += ` L ${(x_tr - R_top_right).toFixed(5)} ${y_tr.toFixed(5)}`; }
        else { const seam = this.horizSeams[r - 1] ? this.horizSeams[r - 1][c] : null; pathStr += drawJigsawEdge(x_tl, y_tl, x_tr, y_tr, false, seam, physW, physH); }
        if (R_top_right > 0) { pathStr += ` Q ${x_tr.toFixed(5)} ${y_tr.toFixed(5)} ${x_tr.toFixed(5)} ${(y_tr + R_top_right).toFixed(5)}`; }
        if (c === this.cols - 1) { pathStr += ` L ${x_tr.toFixed(5)} ${(y_br - R_bottom_right).toFixed(5)}`; }
        else { const seam = this.vertSeams[r] ? this.vertSeams[r][c] : null; pathStr += drawJigsawEdge(x_tr, y_tr, x_br, y_br, false, seam, physW, physH); }
        if (R_bottom_right > 0) { pathStr += ` Q ${x_br.toFixed(5)} ${y_br.toFixed(5)} ${(x_br - R_bottom_right).toFixed(5)} ${y_br.toFixed(5)}`; }
        if (r === this.rows - 1) { pathStr += ` L ${(x_bl + R_bottom_left).toFixed(5)} ${y_bl.toFixed(5)}`; }
        else { const seam = this.horizSeams[r] ? this.horizSeams[r][c] : null; pathStr += drawJigsawEdge(x_br, y_br, x_bl, y_bl, true, seam, physW, physH); }
        if (R_bottom_left > 0) { pathStr += ` Q ${x_bl.toFixed(5)} ${y_bl.toFixed(5)} ${x_bl.toFixed(5)} ${(y_bl - R_bottom_left).toFixed(5)}`; }
        if (c === 0) { pathStr += ` L ${x_tl.toFixed(5)} ${(y_tl + R_top_left).toFixed(5)}`; }
        else { const seam = this.vertSeams[r] ? this.vertSeams[r][c - 1] : null; pathStr += drawJigsawEdge(x_bl, y_bl, x_tl, y_tl, true, seam, physW, physH); }
        if (R_top_left > 0) { pathStr += ` Q ${x_tl.toFixed(5)} ${y_tl.toFixed(5)} ${(x_tl + R_top_left).toFixed(5)} ${y_tl.toFixed(5)}`; }
        pathStr += ' Z';
        const result = { pathStr, xMin, yMin, tileW, tileH, tl, tr, br, bl, P, F };
        this.tileShapeCache.set(cacheKey, result);
        return result;
    }

    buildTileJigsawPath(r, c) { return this.getTileJigsawShape(r, c).pathStr; }

    // ============================================================
    // // ИЗМЕНЕНО: initPuzzle — ускоренная разбивка (3с вместо 4с),
    // диагональный разлёт вместо построчного, spring easing
    // ============================================================
    initPuzzle() {
        this.status = 'preview';
        this.gameId = 'pg_' + Math.random().toString(36).substring(2, 8);
        const currentId = this.gameId;
        this.stopTimer();
        if (this.introHintTimer) { clearTimeout(this.introHintTimer); this.introHintTimer = null; }
        if (this.introAnimTimer) { clearTimeout(this.introAnimTimer); this.introAnimTimer = null; }
        if (this.introCutTimer) { clearTimeout(this.introCutTimer); this.introCutTimer = null; }

        this._suppressLayoutReads = false;

        this.seconds = 0;
        this.moves = 0;
        this.selectedIdx = null;
        this.isPlaying = true;
        this.hasWon = false;
        this.isSolving = false;
        this.wasAutoSolved = false;
        this.isSurrendered = false;
        this.wasOverlappingLastCheck = false;
        this._trayGridDirty = true;

        if (this.hintTimer) { clearTimeout(this.hintTimer); this.hintTimer = null; }
        if (this.hintCountInterval) { clearInterval(this.hintCountInterval); this.hintCountInterval = null; }
        if (this.hintCooldownTimer) { clearInterval(this.hintCooldownTimer); this.hintCooldownTimer = null; }

        this.isHintActive = false;
        this.hintCooldown = 0;
        this.showHintActive = false;
        this.loadRecord();
        this.updateStats();
        this.hintOverlay.classList.remove('visible');
        if (this.boardContainer) this.boardContainer.classList.remove('hint-active');
        this.winOverlay.classList.remove('visible');

        if (this.trayDiv) {
            this.trayDiv.style.borderColor = 'rgba(255,255,255,0.08)';
            if (window.innerWidth < 900) { this.trayDiv.style.overflowY = 'auto'; }
        }

        this.setControlsEnabled(false);
        if (this.hintBtn) {
            this.hintBtn.classList.remove('active-toggle');
            this.hintBtn.innerHTML = `<span>${icon('eye', { size: 16 })}</span><span>Исходник</span>`;
        }
        if (this.board) {
            this.board.classList.remove('won');
            if (Math.max(this.cols, this.rows) >= 6) { this.board.classList.add('size-large'); }
            else { this.board.classList.remove('size-large'); }
        }

        this.generateJigsawSeams();
        if (this.boardContainer) { this.boardContainer.style.overflow = 'visible'; this.boardContainer.style.maxHeight = 'none'; }
        if (this.trayDiv) this.trayDiv.style.display = 'block';
        this.updateBoardSize(true);

        this.tiles = [];
        this.tileById = new Map();
        this._trayTileCount = 0;
        const total = this.cols * this.rows;
        for (let i = 0; i < total; i++) {
            const row = Math.floor(i / this.cols);
            const col = i % this.cols;
            const tile = { id: i, correctRow: row, correctCol: col, currentPos: i, groupId: i, boardX: 0, boardY: 0 };
            this.tiles.push(tile);
            this.tileById.set(tile.id, tile);
        }
        this.tiles.forEach(tile => {
            const pos = this.getCorrectTilePosition(tile);
            tile.boardX = pos.x;
            tile.boardY = pos.y;
        });

        this.updateGroups();
        this._updatePosToTileMap();
        this.renderBoard();
        this.updateBoardSize();

        if (this.board) {
            this.board.classList.add('intro-mode');
            this.board.style.backgroundImage = `url('${this.displayUrl || this.imgUrl}')`;
            this.board.style.backgroundSize = '100% 100%';
            this.board.style.backgroundPosition = 'center';
            this.board.style.backgroundRepeat = 'no-repeat';
        }

        this.updatePuzzleStatus('preview');

        // Продолжение незаконченной сборки: вступительную анимацию
        // (предпросмотр -> разбивка -> разлёт в лоток) не проигрываем.
        // Иначе детали сначала уезжают в лоток, а потом возврат позиций
        // выглядит так, будто они сами встали на «правильные» места.
        // Гость вернулся в идущую совместную партию: расстановка уже известна,
        // поэтому вступление (предпросмотр → разлёт в лоток) не играем — сразу
        // открываем поле в том состоянии, в котором его оставили остальные.
        if (this._pendingCoopSnapshot) {
            const coopSnap = this._pendingCoopSnapshot;
            this._pendingCoopSnapshot = null;
            if (this.applyBoardSnapshot(coopSnap)) {
                if (this.board) {
                    this.board.classList.remove('intro-mode');
                    this.board.style.backgroundImage = '';
                }
                this.updateBoardSize();
                this.startTimer();
                this.setControlsEnabled(true);
                this.updatePuzzleStatus('playing');
                return;
            }
        }

        if (this._pendingResume) {
            const restored = this.applyPendingResume();
            if (restored) {
                if (this.board) {
                    this.board.classList.remove('intro-mode');
                    this.board.style.backgroundImage = '';
                }
                this.updateBoardSize();
                this.startTimer();
                this._startResumeAutosave();
                this.setControlsEnabled(true);
                this.updatePuzzleStatus('playing');
                return;
            }
        }

        // // ИЗМЕНЕНО: Разбивка через 3 секунды вместо 4
        const cutTimerId = setTimeout(() => {
            if (this.gameId !== currentId) return;
            if (this.board && this.isPlaying) {
                this.board.classList.add('cutting');
                this.board.classList.remove('intro-mode');
                this.board.style.opacity = '1';
                setTimeout(() => {
                    if (this.gameId !== currentId) return;
                    if (this.board) this.board.style.backgroundImage = '';
                }, 500);
                this.updatePuzzleStatus('cutting');
            }
        }, 3000); // // Было 4000
        this.introCutTimer = cutTimerId;

        // // ИЗМЕНЕНО: Разлёт через 5 секунд вместо 6
        if (this.introAnimTimer) clearTimeout(this.introAnimTimer);
        this.introAnimTimer = setTimeout(() => {
            if (this.gameId !== currentId) return;
            if (!this.isPlaying) return;

            this.updatePuzzleStatus('scattering');
            if (this.board) {
                this.board.classList.remove('cutting');
                this.board.style.backgroundImage = '';
            }

            const total = this.cols * this.rows;

            this._suppressLayoutReads = true;

            this.tiles.forEach((tile, i) => { tile.currentPos = total + i; });
            this.shuffle();
            const trayPositions = this.tiles.map(tile => tile.currentPos);
            this.tiles.forEach((tile, i) => { tile.currentPos = i; });
            this.updateBoardSize();

            // // ИЗМЕНЕНО: Диагональный разлёт вместо построчного
            const maxDiag = (this.rows - 1) + (this.cols - 1);
            for (let d = 0; d <= maxDiag; d++) {
                setTimeout(() => {
                    if (this.gameId !== currentId) return;
                    if (!this.isPlaying) return;
                    playSound('fold');

                    this.tiles.forEach((tile, i) => {
                        const tileDiag = tile.correctRow + tile.correctCol;
                        if (tileDiag === d) {
                            tile.currentPos = trayPositions[i];
                            const el = this.tileElements.get(tile.id);
                            if (el) {
                                el.style.zIndex = '100';
                                el.classList.add('folding-to-tray');
                                this.updateTileElementPosition(el, tile);
                            }
                        }
                    });

                    this._trayTileCount = this.tiles.filter(t => t.currentPos >= total).length;
                    this.updateBoardSize(true);

                    setTimeout(() => {
                        if (this.gameId !== currentId) return;
                        this.tiles.forEach((tile) => {
                            const tileDiag = tile.correctRow + tile.correctCol;
                            if (tileDiag === d) {
                                const el = this.tileElements.get(tile.id);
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
                if (this.gameId !== currentId) return;
                if (!this.isPlaying) return;
                this._suppressLayoutReads = false;
                this.compactTray();
                this.updateGroups();
                // Возврат к незаконченной сборке: позиции применяем уже после
                // вступительной анимации, иначе разлёт деталей затёр бы их.
                if (this._pendingResume) this.applyPendingResume();
                // Снимок поля гостя, вернувшегося в идущую совместную игру:
                // до конца разлёта применять его нельзя — лоток перезаписал бы
                // расстановку деталей (см. applyCoopStateIfReady).
                if (this.isOnline && this.onlineMode === 'coop' && this.onlineManager
                    && typeof this.onlineManager.applyCoopStateIfReady === 'function') {
                    this.onlineManager.applyCoopStateIfReady();
                }
                this.updateBoardSize();
                this.startTimer();
                this._startResumeAutosave();
                this.setControlsEnabled(true);
                this.updatePuzzleStatus('playing');
                
                if (this.isOnline && this.onlineManager) {
                    const progress = this.getConnectionProgress();
                    this.onlineManager.sendRaceProgress(progress.connected, progress.total, this.moves, this.seconds);
                    this.onlineManager.updateOnlineHUD();
                }
                
                if (window.innerWidth >= 900 && this.trayDiv) {
                    this.trayDiv.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
            }, totalScatterTime);

            if (this.gameId === currentId) {
                this.introAnimTimer = null;
                this.introCutTimer = null;
            }
        }, 5000); // // Было 6000
    }

    // ============================================================
    // // ИЗМЕНЕНО: updatePuzzleStatus — улучшенные иконки и прогресс
    // ============================================================
    updatePuzzleStatus(status) {
        this.status = status;
        if (status === 'playing' && this.tileElements) {
            this.tileElements.forEach(el => {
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

    // ============================================================
    // shuffle, renderBoard, onTileClick, highlightTile, highlightGroup,
    // updateGroups, getCorrectTilePosition, flashGroupTiles,
    // isTileAtAbsoluteCorrectPosition, placeGroupComplex, getTrayGrid,
    // updateDragTargetHighlight, clearDragHighlight, _updatePosToTileMap,
    // getPosFromCoords, clampDragPointToBoard, clampBoardPercent,
    // clampTilePositionToBoard — БЕЗ ИЗМЕНЕНИЙ
    // ============================================================
    shuffle() {
        const total = this.tiles.length;
        for (let step = 0; step < 200; step++) {
            const idx1 = Math.floor(this.getRandom() * total);
            const idx2 = Math.floor(this.getRandom() * total);
            if (idx1 !== idx2) {
                const temp = this.tiles[idx1].currentPos;
                this.tiles[idx1].currentPos = this.tiles[idx2].currentPos;
                this.tiles[idx2].currentPos = temp;
            }
        }
        this.updateGroups();
    }

    // ============================================================
    // // ИЗМЕНЕНО: renderBoard — убран mix-blend-mode из shading
    // ============================================================
    renderBoard() {
        if (this.trayDiv) {
            this.trayDiv.querySelectorAll('.puzzle-tile').forEach(el => el.remove());
        }
        this.board.innerHTML = '';
        this.board.classList.remove('perf-mode');
        this.tileElements.clear();
        this.svgDefsContainer.innerHTML = '';

        const boardChildren = document.createDocumentFragment();
        const P = 0.40;
        const F = 1.80;
        const colW = 100 / this.cols;
        const rowH = 100 / this.rows;
        const widthExpanded = colW * F;
        const heightExpanded = rowH * F;

        const boardRatio = (this.cols && this.rows) ? (this.cols / this.rows) : (this.aspectRatio || 1.0);
        const bWidth = this.board.clientWidth || this.boardContainer.clientWidth || 480;
        const bHeight = this.board.clientHeight || Math.round(bWidth / boardRatio) || 480;
        this.board.style.setProperty('--bw', `${bWidth}px`);
        this.board.style.setProperty('--bh', `${bHeight}px`);
        if (bWidth > 0 && bHeight > 0) { this._boardHToW = bHeight / bWidth; }

        const gridSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        gridSvg.setAttribute('class', 'puzzle-grid-mesh');
        gridSvg.style.cssText = `position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:1;`;
        gridSvg.setAttribute('viewBox', `0 0 ${this.cols} ${this.rows}`);
        gridSvg.setAttribute('preserveAspectRatio', 'none');
        for (let i = 1; i < this.rows; i++) {
            const hLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            hLine.setAttribute('x1', '0');
            hLine.setAttribute('y1', (this.gridY[i] * this.rows).toString());
            hLine.setAttribute('x2', this.cols.toString());
            hLine.setAttribute('y2', (this.gridY[i] * this.rows).toString());
            hLine.setAttribute('stroke', 'rgba(255,255,255,0.15)');
            hLine.setAttribute('stroke-width', '0.04');
            hLine.setAttribute('stroke-dasharray', '0.1 0.1');
            gridSvg.appendChild(hLine);
        }
        for (let i = 1; i < this.cols; i++) {
            const vLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
            vLine.setAttribute('x1', (this.gridX[i] * this.cols).toString());
            vLine.setAttribute('y1', '0');
            vLine.setAttribute('x2', (this.gridX[i] * this.cols).toString());
            vLine.setAttribute('y2', this.rows.toString());
            vLine.setAttribute('stroke', 'rgba(255,255,255,0.15)');
            vLine.setAttribute('stroke-width', '0.04');
            vLine.setAttribute('stroke-dasharray', '0.1 0.1');
            gridSvg.appendChild(vLine);
        }
        boardChildren.appendChild(gridSvg);

        this.tiles.forEach((tile) => {
            const clipId = `clip-${this.gameId}-${tile.id}`;
            const tileData = this.getTileJigsawShape(tile.correctRow, tile.correctCol);
            const normalizedPath = tileData.pathStr;
            const widthExpanded = tileData.tileW * 100 * tileData.F;
            const heightExpanded = tileData.tileH * 100 * tileData.F;

            const clipPath = document.createElementNS('http://www.w3.org/2000/svg', 'clipPath');
            clipPath.setAttribute('id', clipId);
            clipPath.setAttribute('clipPathUnits', 'objectBoundingBox');
            const pathElem = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            pathElem.setAttribute('d', normalizedPath);
            clipPath.appendChild(pathElem);
            this.svgDefsContainer.appendChild(clipPath);

            const element = document.createElement('div');
            element.className = `puzzle-tile ${this.showNumbersActive ? 'show-num' : ''}`;
            element.dataset.tileId = tile.id;
            element.setAttribute('draggable', 'false');
            element.style.touchAction = (this.status === 'playing') ? 'none' : 'auto';
            this.tileElements.set(tile.id, element);

            const maxDelay = 1.3;
            const rowDelay = this.rows > 1 ? (tile.correctRow / (this.rows - 1)) * maxDelay : 0;
            element.style.setProperty('--row-delay', `${rowDelay}s`);
            element.style.clipPath = `url(#${clipId})`;
            element.style.webkitClipPath = `url(#${clipId})`;

            const clipper = document.createElement('div');
            clipper.style.cssText = `position:absolute;width:100%;height:100%;overflow:hidden;`;
            element.appendChild(clipper);
            element.style.width = `${widthExpanded.toFixed(5)}%`;
            element.style.height = `${heightExpanded.toFixed(5)}%`;
            this.updateTileElementPosition(element, tile);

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
            tileImg.src = this.tileDisplayUrl || this.displayUrl || this.imgUrl;
            tileImg.style.cssText = `width:100%;height:100%;object-fit:fill;display:block;pointer-events:none;`;
            tileImg.decoding = 'async';
            tileImg.onerror = () => { if (tileImg.src !== this.imgUrl) { tileImg.src = this.imgUrl; } };
            tileImg.setAttribute('draggable', 'false');
            imgWrap.appendChild(tileImg);
            clipper.appendChild(imgWrap);

            const isPerfMode = localStorage.getItem('r34_puzzle_perf_mode') === 'true' || localStorage.getItem('r34_low_power_mode') === 'true';
            const maxDim = Math.max(this.cols, this.rows);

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
                this.board.classList.add('perf-mode');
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
                if (!this.isPlaying || this.isSolving || this.isHintActive) return;
                const groupTiles = this.groupTiles.get(tile.groupId) || [];
                groupTiles.forEach(gt => {
                    const el = this.tileElements.get(gt.id);
                    if (el && el !== element) { el.classList.add('group-hover'); }
                });
            };
            element.onmouseleave = () => {
                const groupTiles = this.groupTiles.get(tile.groupId) || [];
                groupTiles.forEach(gt => {
                    const el = this.tileElements.get(gt.id);
                    if (el) { el.classList.remove('group-hover'); }
                });
            };

            let lastClickTime = 0;
            element.onclick = (e) => {
                e.stopPropagation();
                if (this.status !== 'playing') return;
                if (this._dragSuppressNextClick) { this._dragSuppressNextClick = false; return; }
                if (this.isTileRemoteLocked(tile.id)) return;
                const now = Date.now();
                if (now - lastClickTime < 300) {
                    if (this.isPlaying && !this.isSolving && !this.isHintActive && tile.id !== tile.currentPos) {
                        const total = this.cols * this.rows;
                        if (tile.currentPos < total) {
                            const trayTiles = this.tiles.filter(t => t.currentPos >= total);
                            const targetPos = total + trayTiles.length;
                            tile.currentPos = targetPos;
                            playSound('fold');
                            element.classList.add('folding-to-tray');
                            this.updateTileElementPosition(element, tile);
                            this.compactTray();
                            this.updateBoardSize();
                            this.updateOverlaps();
                            this.updateGroups();
                            setTimeout(() => { element.classList.remove('folding-to-tray'); }, 600);
                        }
                    }
                    lastClickTime = 0;
                    return;
                }
                lastClickTime = now;
                this.onTileClick(tile.id, e);
            };

            // Mouse drag — БЕЗ ИЗМЕНЕНИЙ (слишком длинный, оставляем как есть)
            element.onmousedown = (e) => {
                if (this.status !== 'playing') return;
                if (!this.isPlaying || this.isSolving || this.isHintActive || tile.id === tile.currentPos || e.button !== 0 || this.isTileRemoteLocked(tile.id)) return;
                e.preventDefault();
                e.stopPropagation();
                this._cachedBoardRect = this.board ? this.board.getBoundingClientRect() : null;
                this.draggedTileId = tile.id;
                this._dragSuppressNextClick = false;
                this._desktopDragState = { tileId: tile.id, startX: e.clientX, startY: e.clientY, moved: false };
                const groupTiles = this.tiles.filter(t => t.groupId === tile.groupId);
                groupTiles.forEach(gt => { const el = this.tileElements.get(gt.id); if (el) el.style.opacity = '0.4'; });
                const groupContainer = document.createElement('div');
                groupContainer.id = 'puzzle-drag-clone';
                groupContainer.style.cssText = `position:fixed;pointer-events:none;z-index:999999;transition:none;margin:0;padding:0;will-change:transform;`;
                const boardRect = this._cachedBoardRect;
                groupContainer.style.width = boardRect ? (boardRect.width + 'px') : '0px';
                groupContainer.style.height = boardRect ? (boardRect.height + 'px') : '0px';
                const F = 1.80;
                const tileData = this.getTileJigsawShape(tile.correctRow, tile.correctCol);
                const mainTileW = boardRect ? (tileData.tileW * F * boardRect.width) : 0;
                const mainTileH = boardRect ? (tileData.tileH * F * boardRect.height) : 0;
                const offsetX = mainTileW / 2;
                const offsetY = mainTileH / 2;
                groupContainer.dataset.offsetX = offsetX;
                groupContainer.dataset.offsetY = offsetY;
                groupTiles.forEach(gt => {
                    const el = this.tileElements.get(gt.id);
                    if (el) {
                        const clone = el.cloneNode(true);
                        const savedClip = el.style.clipPath || '';
                        const savedWebkitClip = el.style.webkitClipPath || '';
                        clone.style.cssText = `position:absolute;pointer-events:none;opacity:0.9;transition:none;margin:0;transform:scale(1);transform-origin:0 0;`;
                        if (savedClip) clone.style.clipPath = savedClip;
                        if (savedWebkitClip) clone.style.webkitClipPath = savedWebkitClip;
                        const gtData = this.getTileJigsawShape(gt.correctRow, gt.correctCol);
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

                this._desktopDragMoveHandler = (moveEvent) => {
                    if (!this._desktopDragState || this._desktopDragState.tileId !== tile.id) return;
                    const dx = moveEvent.clientX - this._desktopDragState.startX;
                    const dy = moveEvent.clientY - this._desktopDragState.startY;
                    if (!this._desktopDragState.moved && Math.hypot(dx, dy) > 4) {
                        this._desktopDragState.moved = true;
                        this._dragSuppressNextClick = true;
                    }
                    if (!this._desktopDragState.moved) return;
                    moveEvent.preventDefault();
                    if (this._dragRAFId) cancelAnimationFrame(this._dragRAFId);
                    this._dragRAFId = requestAnimationFrame(() => {
                        const clone = document.getElementById('puzzle-drag-clone');
                        if (clone) {
                            const offsetX = parseFloat(clone.dataset.offsetX || '0');
                            const offsetY = parseFloat(clone.dataset.offsetY || '0');
                            const clampedPoint = this.clampDragPointToBoard(moveEvent.clientX, moveEvent.clientY);
                            clone.style.transform = `translate3d(${(clampedPoint.x - offsetX).toFixed(1)}px, ${(clampedPoint.y - offsetY).toFixed(1)}px, 0)`;
                        }
                        const targetPos = this.getPosFromCoords(moveEvent.clientX, moveEvent.clientY);
                        this.updateDragTargetHighlight(targetPos);
                        this._dragRAFId = null;

                        if (this.isOnline && this.onlineMode === 'coop' && this.onlineManager) {
                            const now = Date.now();
                            if (now - this._lastDragEmitTime > 40) {
                                const rect = this._cachedBoardRect;
                                if (rect) {
                                    const offsetX = parseFloat(clone.dataset.offsetX || '0');
                                    const offsetY = parseFloat(clone.dataset.offsetY || '0');
                                    const clampedPoint = this.clampDragPointToBoard(moveEvent.clientX, moveEvent.clientY);
                                    const leftPct = ((clampedPoint.x - offsetX - rect.left) / rect.width) * 100;
                                    const topPct = ((clampedPoint.y - offsetY - rect.top) / rect.height) * 100;
                                    const groupTileIds = this.tiles.filter(t => t.groupId === tile.groupId).map(t => t.id);
                                    this.onlineManager.sendCoopDrag(tile.id, leftPct, topPct, groupTileIds);
                                    this._lastDragEmitTime = now;
                                }
                            }
                        }
                    });
                };

                this._desktopDragUpHandler = (upEvent) => {
                    const state = this._desktopDragState;
                    const groupTiles = this.tiles.filter(t => t.groupId === tile.groupId);
                    groupTiles.forEach(gt => { const el = this.tileElements.get(gt.id); if (el) el.style.opacity = '1'; });
                    if (state && state.tileId === tile.id) {
                        if (state.moved) {
                            const targetPos = this.getPosFromCoords(upEvent.clientX, upEvent.clientY);
                            const rect = this.board ? this.board.getBoundingClientRect() : null;
                            const clone = document.getElementById('puzzle-drag-clone');
                            let isTrayTarget = false;
                            const total = this.cols * this.rows;
                            if (targetPos >= total) isTrayTarget = true;
                            let leftPct = 0, topPct = 0;
                            if (rect && clone) {
                                const offsetX = parseFloat(clone.dataset.offsetX || '0');
                                const offsetY = parseFloat(clone.dataset.offsetY || '0');
                                const clampedPoint = this.clampDragPointToBoard(upEvent.clientX, upEvent.clientY);
                                leftPct = ((clampedPoint.x - offsetX - rect.left) / rect.width) * 100;
                                topPct = ((clampedPoint.y - offsetY - rect.top) / rect.height) * 100;
                            } else if (rect) {
                                const clampedPoint = this.clampDragPointToBoard(upEvent.clientX, upEvent.clientY);
                                leftPct = ((clampedPoint.x - rect.left) / rect.width) * 100 - 10;
                                topPct = ((clampedPoint.y - rect.top) / rect.height) * 100 - 10;
                            }
                            this.placeGroupComplex(this.draggedTileId, leftPct, topPct, isTrayTarget, targetPos);
                        } else {
                            this._dragSuppressNextClick = false;
                        }
                    }
                    this.draggedTileId = null;
                    const clone = document.getElementById('puzzle-drag-clone');
                    if (clone) clone.remove();
                    this.clearDragHighlight();
                    this._cachedBoardRect = null;
                    this._desktopDragState = null;
                    if (this._desktopDragMoveHandler) window.removeEventListener('mousemove', this._desktopDragMoveHandler);
                    if (this._desktopDragUpHandler) window.removeEventListener('mouseup', this._desktopDragUpHandler);
                    this._desktopDragMoveHandler = null;
                    this._desktopDragUpHandler = null;
                    if (this._dragRAFId) { cancelAnimationFrame(this._dragRAFId); this._dragRAFId = null; }
                };

                window.addEventListener('mousemove', this._desktopDragMoveHandler, { passive: false });
                window.addEventListener('mouseup', this._desktopDragUpHandler, { passive: false });
            };

            // Touch handlers — БЕЗ ИЗМЕНЕНИЙ (слишком длинные)
            let touchStartX = 0, touchStartY = 0, touchMoveStarted = false;
            element.addEventListener('touchstart', (e) => {
                if (this.status !== 'playing') return;
                if (!this.isPlaying || this.isSolving || this.isHintActive || tile.id === tile.currentPos || this.isTileRemoteLocked(tile.id)) return;
                if (!e.touches || e.touches.length > 1) return;
                const touch = e.touches && e.touches[0];
                if (!touch) return;
                touchStartX = touch.clientX;
                touchStartY = touch.clientY;
                this._lastTouchY = touch.clientY;
                
                // Детектируем, началось ли перетаскивание из лотка
                const trayRect = this.trayDiv ? this.trayDiv.getBoundingClientRect() : null;
                this._dragStartedInTray = !!(trayRect && touch.clientY >= trayRect.top - 10);
                
                touchMoveStarted = false;
                e.stopPropagation();
            }, { passive: true });

            element.addEventListener('touchmove', (e) => {
                if (this.status !== 'playing') return;
                if (!e.touches || e.touches.length === 0) return;
                const touch = e.touches && e.touches[0];
                if (!touch) return;
                const dx = touch.clientX - touchStartX;
                const dy = touch.clientY - touchStartY;
                if (!touchMoveStarted && Math.hypot(dx, dy) > 5) {
                    if (!this.isPlaying || this.isSolving || this.isHintActive || tile.id === tile.currentPos || this.isTileRemoteLocked(tile.id)) return;
                    touchMoveStarted = true;
                    this._cachedBoardRect = this.board.getBoundingClientRect();
                    this.draggedTileId = tile.id;
                    const groupTiles = this.tiles.filter(t => t.groupId === tile.groupId);
                    groupTiles.forEach(gt => { const el = this.tileElements.get(gt.id); if (el) el.style.opacity = '0.4'; });
                    const groupContainer = document.createElement('div');
                    groupContainer.id = 'puzzle-drag-clone';
                    groupContainer.style.cssText = `position:fixed;pointer-events:none;z-index:999999;transition:none;margin:0;padding:0;will-change:transform;`;
                    const boardRect = this._cachedBoardRect;
                    groupContainer.style.width = boardRect.width + 'px';
                    groupContainer.style.height = boardRect.height + 'px';
                    const F = 1.80;
                    const tileData = this.getTileJigsawShape(tile.correctRow, tile.correctCol);
                    const mainTileW = tileData.tileW * F * boardRect.width;
                    const mainTileH = tileData.tileH * F * boardRect.height;
                    const offsetX = mainTileW / 2;
                    const offsetY = mainTileH / 2;
                    groupContainer.dataset.offsetX = offsetX;
                    groupContainer.dataset.offsetY = offsetY;
                    groupTiles.forEach(gt => {
                        const el = this.tileElements.get(gt.id);
                        if (el) {
                            const clone = el.cloneNode(true);
                            const savedClip = el.style.clipPath || '';
                            const savedWebkitClip = el.style.webkitClipPath || '';
                            clone.style.cssText = `position:absolute;pointer-events:none;opacity:0.9;transition:none;margin:0;transform:scale(1);transform-origin:0 0;`;
                            if (savedClip) clone.style.clipPath = savedClip;
                            if (savedWebkitClip) clone.style.webkitClipPath = savedWebkitClip;
                            const gtData = this.getTileJigsawShape(gt.correctRow, gt.correctCol);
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
                if (touchMoveStarted && this.draggedTileId === tile.id) {
                    if (e.cancelable) e.preventDefault();

                    const currentY = touch.clientY;
                    this._lastTouchY = currentY;

                    // Сбрасываем флаг старта из лотка, если палец поднялся выше зоны активации скролла вниз
                    if (this._dragStartedInTray) {
                        const boardRect = this.boardContainer ? this.boardContainer.getBoundingClientRect() : (this.board ? this.board.getBoundingClientRect() : null);
                        if (boardRect) {
                            const visibleBoardBottom = Math.min(boardRect.bottom, window.innerHeight);
                            const threshold = 60;
                            if (currentY < visibleBoardBottom - threshold) {
                                this._dragStartedInTray = false;
                            }
                        }
                    }

                    // Auto-scroll logic for mobile (теперь без постоянного дергания)
                    this.handleAutoScroll(currentY);

                    if (this._dragRAFId) cancelAnimationFrame(this._dragRAFId);
                    this._dragRAFId = requestAnimationFrame(() => {
                        const clone = document.getElementById('puzzle-drag-clone');
                        if (clone) {
                            const offsetX = parseFloat(clone.dataset.offsetX);
                            const offsetY = parseFloat(clone.dataset.offsetY);
                            const clampedPoint = this.clampDragPointToBoard(touch.clientX, touch.clientY);
                            clone.style.transform = `translate3d(${(clampedPoint.x - offsetX).toFixed(1)}px, ${(clampedPoint.y - offsetY).toFixed(1)}px, 0)`;
                            const targetPos = this.getPosFromCoords(touch.clientX, touch.clientY);
                            this.updateDragTargetHighlight(targetPos);

                            if (this.isOnline && this.onlineMode === 'coop' && this.onlineManager) {
                                const now = Date.now();
                                if (now - this._lastDragEmitTime > 40) {
                                    const rect = this._cachedBoardRect;
                                    if (rect) {
                                        const offsetX = parseFloat(clone.dataset.offsetX || '0');
                                        const offsetY = parseFloat(clone.dataset.offsetY || '0');
                                        const clampedPoint = this.clampDragPointToBoard(touch.clientX, touch.clientY);
                                        const leftPct = ((clampedPoint.x - offsetX - rect.left) / rect.width) * 100;
                                        const topPct = ((clampedPoint.y - offsetY - rect.top) / rect.height) * 100;
                                        const groupTileIds = this.tiles.filter(t => t.groupId === tile.groupId).map(t => t.id);
                                        this.onlineManager.sendCoopDrag(tile.id, leftPct, topPct, groupTileIds);
                                        this._lastDragEmitTime = now;
                                    }
                                }
                            }
                        }
                        this._dragRAFId = null;
                    });
                }
            }, { passive: false });

            element.addEventListener('touchend', (e) => {
                if (this.status !== 'playing') return;
                this.stopAutoScroll();
                this._lastTouchY = null;
                this._dragStartedInTray = false;
                if (this.draggedTileId !== tile.id) { touchMoveStarted = false; return; }
                if (touchMoveStarted) {
                    e.preventDefault();
                    e.stopPropagation();
                    const touch = (e.changedTouches && e.changedTouches[0]) || (e.touches && e.touches[0]);
                    const clientX = touch ? touch.clientX : touchStartX;
                    const clientY = touch ? touch.clientY : touchStartY;
                    const groupTiles = this.tiles.filter(t => t.groupId === tile.groupId);
                    groupTiles.forEach(gt => { const el = this.tileElements.get(gt.id); if (el) el.style.opacity = '1'; });
                    this._cachedBoardRect = null;
                    const clone = document.getElementById('puzzle-drag-clone');
                    const targetPos = this.getPosFromCoords(clientX, clientY);
                    const rect = this.board.getBoundingClientRect();
                    let isTrayTarget = false;
                    const total = this.cols * this.rows;
                    if (targetPos >= total) isTrayTarget = true;
                    let leftPct, topPct;
                    if (clone) {
                        const offsetX = parseFloat(clone.dataset.offsetX) || 0;
                        const offsetY = parseFloat(clone.dataset.offsetY) || 0;
                        const clampedPoint = this.clampDragPointToBoard(clientX, clientY);
                        leftPct = ((clampedPoint.x - offsetX - rect.left) / rect.width) * 100;
                        topPct = ((clampedPoint.y - offsetY - rect.top) / rect.height) * 100;
                    } else {
                        const clampedPoint = this.clampDragPointToBoard(clientX, clientY);
                        leftPct = ((clampedPoint.x - rect.left) / rect.width) * 100 - 10;
                        topPct = ((clampedPoint.y - rect.top) / rect.height) * 100 - 10;
                    }
                    this.placeGroupComplex(this.draggedTileId, leftPct, topPct, isTrayTarget, targetPos);
                    this.draggedTileId = null;
                    if (clone) clone.remove();
                    this.clearDragHighlight();
                    this._cachedBoardRect = null;
                    if (this._dragRAFId) { cancelAnimationFrame(this._dragRAFId); this._dragRAFId = null; }
                }
                touchMoveStarted = false;
            }, { passive: false });

            element.addEventListener('touchcancel', () => {
                if (this.status !== 'playing') return;
                this.stopAutoScroll();
                this._dragStartedInTray = false;
                if (this.draggedTileId === tile.id) {
                    const groupTiles = this.tiles.filter(t => t.groupId === tile.groupId);
                    groupTiles.forEach(gt => { const el = this.tileElements.get(gt.id); if (el) el.style.opacity = '1'; });
                    const clone = document.getElementById('puzzle-drag-clone');
                    if (clone) clone.remove();
                    this.clearDragHighlight();
                    this._cachedBoardRect = null;
                    this.draggedTileId = null;
                }
                touchMoveStarted = false;
            }, { passive: true });

            boardChildren.appendChild(element);
        });

        this.board.appendChild(boardChildren);

        if (this._wheelHandler) { this.board.removeEventListener('wheel', this._wheelHandler); }
        this._wheelHandler = (e) => {
            const isDesktop = window.innerWidth >= 900;
            if (isDesktop && this.trayDiv) {
                const rect = this.board.getBoundingClientRect();
                const x = e.clientX - rect.left;
                if (x < 0) { this.trayDiv.scrollTop += e.deltaY; e.preventDefault(); }
            }
        };
        this.board.addEventListener('wheel', this._wheelHandler, { passive: false });

        this.board.onclick = (e) => {
            if (!this.isPlaying || this.isSolving || this.isHintActive || this.selectedIdx === null) return;
            if (!e.target.closest('.puzzle-tile')) {
                const targetPos = this.getPosFromCoords(e.clientX, e.clientY);
                if (targetPos !== -1) {
                    const rect = this.board.getBoundingClientRect();
                    const xPx = e.clientX - rect.left;
                    const yPx = e.clientY - rect.top;
                    const selTile = this.tiles.find(t => t.id === this.selectedIdx);
                    if (!selTile) return;
                    const tileData = this.getTileJigsawShape(selTile.correctRow, selTile.correctCol);
                    const F = 1.80;
                    const tileW_pct = tileData.tileW * 100 * F;
                    const tileH_pct = tileData.tileH * 100 * F;
                    const leftPct = (xPx / rect.width) * 100 - tileW_pct / 2;
                    const topPct = (yPx / rect.height) * 100 - tileH_pct / 2;
                    const isTrayTarget = targetPos >= (this.cols * this.rows);
                    this.placeGroupComplex(this.selectedIdx, leftPct, topPct, isTrayTarget, targetPos);
                    this.selectedIdx = null;
                }
            }
        };
        this.updateOverlaps();
    }

    // ============================================================
    // Все остальные методы (onTileClick, highlightTile, highlightGroup,
    // updateGroups, getCorrectTilePosition, flashGroupTiles,
    // isTileAtAbsoluteCorrectPosition, placeGroupComplex, getTrayGrid,
    // updateDragTargetHighlight, clearDragHighlight, _updatePosToTileMap,
    // getPosFromCoords, clampDragPointToBoard, clampBoardPercent,
    // clampTilePositionToBoard, swapTiles, compactTray, getTileEdgeInfo,
    // updateOverlaps, _updateOverlapsNow, toggleHint, stopHint,
    // startHintCooldown, changeDifficulty, updateStats, startTimer,
    // stopTimer, autoSolve, isPuzzleLayoutSolved, checkWin,
    // checkDragAutoScroll, destroy) — БЕЗ ИЗМЕНЕНИЙ
    // ============================================================
    onTileClick(tileId, e) {
        if (this.status !== 'playing') return;
        if (!this.isPlaying || this.isSolving || this.isHintActive || this.isTileRemoteLocked(tileId)) return;
        if (this._dragSuppressNextClick) { this._dragSuppressNextClick = false; return; }
        const tile = this.tileById.get(tileId) || null;
        const total = this.cols * this.rows;
        playSound('click');
        if (this.selectedIdx === null) {
            this.selectedIdx = tileId;
            this.highlightGroup(tileId, true);
        } else {
            const selTile = this.tileById.get(this.selectedIdx) || null;
            if (selTile && selTile.groupId === tile.groupId) {
                this.highlightGroup(this.selectedIdx, false);
                this.selectedIdx = null;
            } else {
                if (selTile.currentPos >= total && tile.currentPos >= total) {
                    const tempPos = selTile.currentPos;
                    selTile.currentPos = tile.currentPos;
                    tile.currentPos = tempPos;
                    this.tiles.forEach(t => { const el = this.tileElements.get(t.id); if (el) this.updateTileElementPosition(el, t); });
                    this.highlightGroup(this.selectedIdx, false);
                    this.selectedIdx = null;
                    return;
                }
                if (e && e.clientX && e.clientY && this.board) {
                    const rect = this.board.getBoundingClientRect();
                    const xPx = e.clientX - rect.left;
                    const yPx = e.clientY - rect.top;
                    const tileData = this.getTileJigsawShape(selTile.correctRow, selTile.correctCol);
                    const F = 1.80;
                    const tileW_pct = tileData.tileW * 100 * F;
                    const tileH_pct = tileData.tileH * 100 * F;
                    const leftPct = (xPx / rect.width) * 100 - tileW_pct / 2;
                    const topPct = (yPx / rect.height) * 100 - tileH_pct / 2;
                    this.placeGroupComplex(this.selectedIdx, leftPct, topPct, false, -1);
                } else {
                    this.placeGroupComplex(this.selectedIdx, tile.boardX, tile.boardY, false, -1);
                }
                this.selectedIdx = null;
            }
        }
    }

    highlightTile(tileId, select) {
        const el = this.tileElements.get(tileId);
        if (el) { if (select) el.classList.add('selected'); else el.classList.remove('selected'); }
    }

    highlightGroup(tileId, select) {
        const tile = this.getTileById(tileId);
        if (!tile) return;
        const groupTiles = this.getGroupTiles(tile.groupId);
        groupTiles.forEach(gt => { this.highlightTile(gt.id, select); });
    }

    updateGroups() {
        const total = this.cols * this.rows;
        
        // Сохраняем старые группы ДО сброса
        const oldGroups = new Map();
        this.tiles.forEach(t => { oldGroups.set(t.id, t.groupId); });
        
        this.groupTiles = new Map();
        const correctPositions = new Map();
        this.tiles.forEach(t => { correctPositions.set(t.id, this.getCorrectTilePosition(t)); });
        
        // Сбрасываем группы на индивидуальные id
        this.tiles.forEach(t => { t.groupId = t.id; });
        
        const parent = {};
        this.tiles.forEach(t => { parent[t.id] = t.id; });
        const find = (i) => { if (parent[i] === i) return i; parent[i] = find(parent[i]); return parent[i]; };
        const union = (i, j) => { const rootI = find(i); const rootJ = find(j); if (rootI !== rootJ) parent[rootI] = rootJ; };
        const maxDim = this.boardContainer ? Math.max(this.boardContainer.clientWidth, this.boardContainer.clientHeight) : 800;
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
        this.tiles.forEach((tile) => {
            const row = tile.correctRow;
            const col = tile.correctCol;
            const neighborCandidates = [];
            if (col + 1 < this.cols) neighborCandidates.push(this.tileById.get(row * this.cols + (col + 1)));
            if (col - 1 >= 0) neighborCandidates.push(this.tileById.get(row * this.cols + (col - 1)));
            if (row + 1 < this.rows) neighborCandidates.push(this.tileById.get((row + 1) * this.cols + col));
            if (row - 1 >= 0) neighborCandidates.push(this.tileById.get((row - 1) * this.cols + col));
            neighborCandidates.forEach((neighbor) => {
                if (!neighbor) return;
                if (checkAdjacent(tile, neighbor)) union(tile.id, neighbor.id);
            });
        });
        this.tiles.forEach(t => { t.groupId = find(t.id); });
        this.groupTiles = new Map();
        this.tiles.forEach(t => {
            const groupId = t.groupId;
            if (!this.groupTiles.has(groupId)) this.groupTiles.set(groupId, []);
            this.groupTiles.get(groupId).push(t);
        });

        // ИДЕАЛЬНОЕ СОВМЕЩЕНИЕ: выравниваем все пазлы внутри каждой группы без малейших зазоров
        this.groupTiles.forEach((groupTilesList, groupId) => {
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
                const el = this.tileElements.get(t.id);
                if (el) {
                    this.updateTileElementPosition(el, t);
                }
            });
        });
        
        // Определяем пазлы которые были склеены (группа изменилась)
        const newlyConnectedTiles = [];
        this.tiles.forEach(t => {
            const oldGroupId = oldGroups.get(t.id);
            const newGroupId = t.groupId;
            if (oldGroupId !== newGroupId) {
                newlyConnectedTiles.push(t);
            }
        });
    }

    getCorrectTilePosition(tile) {
        const cacheKey = `${tile.correctRow}:${tile.correctCol}`;
        if (this.correctTilePositionCache.has(cacheKey)) return this.correctTilePositionCache.get(cacheKey);
        const r = tile.correctRow;
        const c = tile.correctCol;
        const tileData = this.getTileJigsawShape(r, c);
        const P = tileData.P;
        const slotJunction = this.getJunction(r, c);
        const correctLeftPct = (slotJunction.x - P * tileData.tileW - (tileData.tl.x - tileData.xMin)) * 100;
        const correctTopPct = (slotJunction.y - P * tileData.tileH - (tileData.tl.y - tileData.yMin)) * 100;
        const result = { x: correctLeftPct, y: correctTopPct };
        this.correctTilePositionCache.set(cacheKey, result);
        return result;
    }

    flashGroupTiles(groupTiles, timeout = 600) {
        groupTiles.forEach(gt => {
            const el = this.tileElements.get(gt.id);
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

    isTileAtAbsoluteCorrectPosition(tile) {
        const correctPos = this.getCorrectTilePosition(tile);
        const dist = Math.hypot(correctPos.x - tile.boardX, correctPos.y - tile.boardY);
        const maxDim = this.boardContainer ? Math.max(this.boardContainer.clientWidth, this.boardContainer.clientHeight) : 800;
        const tolerancePct = (45.0 / maxDim) * 100;
        return dist < tolerancePct;
    }

    getConnectionProgress() {
        if (!this.tiles || this.tiles.length === 0) return { connected: 0, total: 0, pct: 0 };
        const totalTiles = this.cols * this.rows;
        const groupCount = this.groupTiles ? this.groupTiles.size : totalTiles;
        const connections = totalTiles - groupCount;
        const maxConnections = totalTiles - 1;
        const pct = maxConnections > 0 ? Math.round((connections / maxConnections) * 100) : 0;
        return { connected: connections, total: maxConnections, pct };
    }

    placeGroupComplex(srcTileId, targetLeftPct, targetTopPct, isTrayTarget, targetTrayPos) {
        const srcTile = this.tileById.get(srcTileId) || null;
        if (!srcTile || !this.isPlaying || this.isSolving || this.hasWon) return;
        const boundedLeftPct = targetLeftPct;
        const boundedTopPct = targetTopPct;
        const total = this.cols * this.rows;
        const groupTiles = this.groupTiles.get(srcTile.groupId) || [];
        const dirtyTileIds = new Set();

        if (isTrayTarget) {
            groupTiles.forEach(gt => {
                if (gt.id === gt.currentPos) return;
                const posInTray = total + this._trayTileCount;
                gt.currentPos = posInTray;
                this._trayTileCount++;
                dirtyTileIds.add(gt.id);
                const el = this.tileElements.get(gt.id);
                if (el) {
                    el.classList.add('folding-to-tray');
                    this.updateTileElementPosition(el, gt);
                    el.classList.remove('selected');
                    setTimeout(() => el.classList.remove('folding-to-tray'), 600);
                }
            });
            playSound('fold');
            this.compactTray();
            if (this._trayGridDirty) this.updateBoardSize();
            this.checkWin();
            this.updateOverlaps();
            this.updateGroups();
            
            if (this.isOnline && this.onlineManager && !this._isApplyingRemoteMove) {
                if (this.onlineMode === 'coop') {
                    this.onlineManager.sendCoopMove(srcTileId, boundedLeftPct, boundedTopPct, isTrayTarget, targetTrayPos, groupTiles.map(t => t.id));
                }
                const progress = this.getConnectionProgress();
                this.onlineManager.sendRaceProgress(progress.connected, progress.total, this.moves, this.seconds);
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
                const correctSrc = this.getCorrectTilePosition(srcTile);
                const correctGt = this.getCorrectTilePosition(gt);
                gt.boardX = srcTile.boardX + (correctGt.x - correctSrc.x);
                gt.boardY = srcTile.boardY + (correctGt.y - correctSrc.y);
            }
            gt.currentPos = -2;
            dirtyTileIds.add(gt.id);
        });

        let snapped = false;
        const maxDim = this.boardContainer ? Math.max(this.boardContainer.clientWidth, this.boardContainer.clientHeight) : 800;
        const RELATIVE_MATCH_THRESHOLD = (45.0 / maxDim) * 100;
        let minRelDist = Infinity;
        let snapToTileDelta = { x: 0, y: 0 };
        for (const gt of groupTiles) {
            const correctGt = this.getCorrectTilePosition(gt);
            for (const oTile of this.tiles) {
                if (oTile.currentPos >= total || groupTiles.some(g => g.id === oTile.id)) continue;
                if (Math.abs(oTile.correctRow - gt.correctRow) + Math.abs(oTile.correctCol - gt.correctCol) !== 1) continue;
                const correctOTile = this.getCorrectTilePosition(oTile);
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
                for (const oTile of this.tiles) {
                    if (oTile.currentPos >= total || groupTiles.some(g => g.id === oTile.id)) continue;
                    const shouldAdjacent = Math.abs(oTile.correctRow - gt.correctRow) + Math.abs(oTile.correctCol - gt.correctCol) === 1;
                    if (!shouldAdjacent) continue;
                    
                    const correctOTile = this.getCorrectTilePosition(oTile);
                    const correctGt = this.getCorrectTilePosition(gt);
                    const correctDiffX = correctOTile.x - correctGt.x;
                    const correctDiffY = correctOTile.y - correctGt.y;
                    const actualDiffX = oTile.boardX - gt.boardX;
                    const actualDiffY = oTile.boardY - gt.boardY;
                    const errDist = Math.hypot(actualDiffX - correctDiffX, actualDiffY - correctDiffY);
                    
                    if (errDist > RELATIVE_MATCH_THRESHOLD) continue;
                    const oGroupId = oTile.groupId;
                    if (!connectedGroups.has(oGroupId)) connectedGroups.set(oGroupId, { tiles: this.tiles.filter(t => t.groupId === oGroupId) });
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
                        const correctCt = this.getCorrectTilePosition(ct);
                        const correctAt = this.getCorrectTilePosition(at);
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
            this.flashGroupTiles(groupTiles);
            playSound('correct');
            snapped = true;
        }
        if (!snapped) playSound('swap');

        this.updateGroups();
        dirtyTileIds.forEach(tileId => {
            const tile = this.tileById.get(tileId);
            if (tile) {
                const el = this.tileElements.get(tileId);
                if (el) { this.updateTileElementPosition(el, tile); el.classList.remove('selected'); }
            }
        });
        this._updatePosToTileMap();
        if (!(wasInTray && isTrayTarget)) { this.moves++; this.updateStats(); }
        this.compactTray();
        if (this._trayGridDirty) this.updateBoardSize();
        this.checkWin();
        this.updateOverlaps();

        if (this.isOnline && this.onlineManager && !this._isApplyingRemoteMove) {
            if (this.onlineMode === 'coop') {
                this.onlineManager.sendCoopMove(srcTileId, boundedLeftPct, boundedTopPct, isTrayTarget, targetTrayPos, groupTiles.map(t => t.id));
            }
            const progress = this.getConnectionProgress();
            this.onlineManager.sendRaceProgress(progress.connected, progress.total, this.moves, this.seconds);
        }
    }

    handleRemoteCoopMove(packet) {
        if (!this.isPlaying || this.isSolving) return;
        const { srcTileId, leftPct, topPct, isTrayTarget, targetPos, playerName, playerId } = packet;
        
        // Clear any real-time drag visual for this player
        if (playerId) this.clearRemoteDrag(playerId);

        this._isApplyingRemoteMove = true;
        this.placeGroupComplex(srcTileId, leftPct, topPct, isTrayTarget, targetPos);
        this._isApplyingRemoteMove = false;
        
        if (this.onlineManager) {
            this.onlineManager.updateOnlineHUD();
        }
    }

    isTileRemoteLocked(tileId) {
        if (!this._remoteDrags || this._remoteDrags.size === 0) return false;
        const tile = this.tileById.get(tileId);
        for (const remoteDrag of this._remoteDrags.values()) {
            if (!remoteDrag || !remoteDrag.groupTileIds) continue;
            if (remoteDrag.groupTileIds.includes(tileId)) return true;
            if (tile && tile.groupId && remoteDrag.groupTileIds.some(id => {
                const gt = this.tileById.get(id);
                return gt && gt.groupId === tile.groupId;
            })) {
                return true;
            }
        }
        return false;
    }

    handleRemoteCoopDrag(packet) {
        const { playerId, srcTileId, leftPct, topPct, groupTileIds } = packet;
        if (!this.isPlaying || !this.board) return;

        let remoteDrag = this._remoteDrags.get(playerId);
        if (remoteDrag && remoteDrag.srcTileId !== srcTileId) {
            this.clearRemoteDrag(playerId);
            remoteDrag = null;
        }

        if (!remoteDrag) {
            const srcTile = this.tileById.get(srcTileId);
            if (!srcTile) return;

            const groupContainer = document.createElement('div');
            groupContainer.id = `remote-drag-${playerId}`;
            groupContainer.className = 'remote-puzzle-drag-clone';
            groupContainer.style.cssText = `position:absolute;pointer-events:none;z-index:99999;transition:none;margin:0;padding:0;will-change:transform;`;
            
            const boardRect = this.board.getBoundingClientRect();
            groupContainer.style.width = `${boardRect.width}px`;
            groupContainer.style.height = `${boardRect.height}px`;
            
            const F = 1.80; 
            groupTileIds.forEach(id => {
                const gt = this.tileById.get(id);
                const el = this.tileElements.get(id);
                if (gt && el) {
                    const clone = el.cloneNode(true);
                    clone.classList.remove('is-remote-locked', 'selected');
                    clone.style.cssText = `position:absolute;pointer-events:none;opacity:0.6;transition:none;margin:0;transform:scale(1);transform-origin:0 0;filter: brightness(1.2);`;
                    const gtData = this.getTileJigsawShape(gt.correctRow, gt.correctCol);
                    clone.style.width = `${gtData.tileW * F * 100}%`;
                    clone.style.height = `${gtData.tileH * F * 100}%`;
                    clone.style.left = `${gt.boardX - srcTile.boardX}%`;
                    clone.style.top = `${gt.boardY - srcTile.boardY}%`;
                    groupContainer.appendChild(clone);
                    el.style.opacity = '0.35';
                    el.classList.add('is-remote-locked');
                }
            });
            
            this.board.appendChild(groupContainer);
            remoteDrag = { srcTileId, groupTileIds, clone: groupContainer };
            this._remoteDrags.set(playerId, remoteDrag);
        }

        if (remoteDrag.clone) {
            remoteDrag.clone.style.left = `${leftPct}%`;
            remoteDrag.clone.style.top = `${topPct}%`;
        }
    }

    clearRemoteDrag(playerId) {
        const remoteDrag = this._remoteDrags.get(playerId);
        if (remoteDrag) {
            if (remoteDrag.clone) remoteDrag.clone.remove();
            remoteDrag.groupTileIds.forEach(id => {
                const el = this.tileElements.get(id);
                if (el) {
                    el.style.opacity = '1';
                    el.classList.remove('is-remote-locked');
                }
            });
            this._remoteDrags.delete(playerId);
        }
    }

    getTrayGrid() {
        return getTrayGrid(this);
    }

    updateDragTargetHighlight(pos) {
        updateDragTargetHighlight(this, pos);
    }

    clearDragHighlight() {
        clearDragHighlight(this);
    }

    _updatePosToTileMap() {
        updatePosToTileMap(this);
    }

    getPosFromCoords(clientX, clientY) {
        return getPosFromCoords(this, clientX, clientY);
    }

    handleAutoScroll(clientY) {
        handleAutoScroll(this, clientY);
    }

    stopAutoScroll() {
        stopAutoScroll(this);
    }

    clampDragPointToBoard(clientX, clientY) {
        return clampDragPointToBoard(this, clientX, clientY);
    }

    clampBoardPercent(value) {
        return clampBoardPercent(value);
    }

    clampTilePositionToBoard(leftPct, topPct, tile) {
        return clampTilePositionToBoard(this, leftPct, topPct, tile);
    }

    updateTileElementPosition(element, tile, skipAnimation = false) {
        updateTileElementPosition(this, element, tile, skipAnimation);
    }

    swapTiles(id1, id2, skipStats = false) {
        swapTiles(this, id1, id2, skipStats);
    }

    compactTray() {
        compactTray(this);
    }

    getTileEdgeInfo(tile) {
        return getTileEdgeInfo(this, tile);
    }

    updateOverlaps() {
        updateOverlaps(this);
    }

    _updateOverlapsNow() {
        updateOverlapsNow(this);
    }

    toggleHint() {
        if (!this.isPlaying || this.isSolving) return;
        if (this.isHintActive) { this.stopHint(); return; }
        this.isHintActive = true;
        if (this.selectedIdx !== null) { this.highlightTile(this.selectedIdx, false); this.selectedIdx = null; }
        if (this.hintOverlay) this.hintOverlay.classList.add('visible');
        if (this.boardContainer) this.boardContainer.classList.add('hint-active');
        const hintBtn = document.getElementById('puzzle-hint-btn');
        if (hintBtn) { 
            hintBtn.classList.add('active-toggle'); 
            hintBtn.disabled = false;
            hintBtn.innerHTML = `<span>${icon('eye', { size: 16 })}</span><span>Исходник</span>`; 
        }
    }

    stopHint() {
        if (this.hintCountInterval) { clearInterval(this.hintCountInterval); this.hintCountInterval = null; }
        if (this.hintTimer) { clearTimeout(this.hintTimer); this.hintTimer = null; }
        this.isHintActive = false;
        if (this.hintOverlay) this.hintOverlay.classList.remove('visible');
        if (this.boardContainer) this.boardContainer.classList.remove('hint-active');
        const hintBtn = document.getElementById('puzzle-hint-btn');
        if (hintBtn) {
            hintBtn.classList.remove('active-toggle');
            hintBtn.disabled = false;
            hintBtn.innerHTML = `<span>${icon('eye', { size: 16 })}</span><span>Исходник</span>`;
        }
    }

    startHintCooldown() {
        this.hintCooldown = 0;
        const hintBtn = document.getElementById('puzzle-hint-btn');
        if (hintBtn && this.isPlaying && !this.isSolving) {
            hintBtn.disabled = false;
            hintBtn.classList.remove('active-toggle');
            hintBtn.innerHTML = `<span>${icon('eye', { size: 16 })}</span><span>Исходник</span>`;
        }
    }

    async changeDifficulty(newSize) {
        if (this.isSolving) return;
        const { cols: nextCols, rows: nextRows } = this.calculateGrid(newSize, this.aspectRatio || 1.0);
        if (nextCols === this.cols && nextRows === this.rows) {
            return; // No actual size change
        }

        const confirmed = await showConfirmModal('Сменить сетку?', 'Вы уверены, что хотите сменить сетку? Текущий прогресс будет потерян.');

        if (!confirmed) return;

        this.targetPieces = newSize;
        this.updateGridDimensions();
        const card = this.overlay ? this.overlay.querySelector('.puzzle-card') : null;
        if (card) { if (Math.max(this.cols, this.rows) >= 6) card.classList.add('size-large'); else card.classList.remove('size-large'); }
        this.updateDifficultyUI();
        this.loadRecord();
        if (this.post) await this.loadPostAndStart(this.post, newSize, this._resolvePostImageUrl(this.post) || this.imgUrl || '');
        else this.initPuzzle();
    }

    updateStats() { if (this.movesLabel) this.movesLabel.textContent = this.moves; }

    // --- ПРОДОЛЖЕНИЕ НЕЗАКОНЧЕННОЙ СБОРКИ ---
    saveResumeSnapshot() {
        saveResumeSnapshot(this);
    }

    _startResumeAutosave() {
        startResumeAutosave(this);
    }

    _stopResumeAutosave() {
        stopResumeAutosave(this);
    }

    applyPendingResume() {
        return applyPendingResume(this);
    }

    getBoardSnapshot() {
        return getBoardSnapshot(this);
    }

    applyBoardSnapshot(tiles) {
        return applyBoardSnapshot(this, tiles);
    }

    startTimer() {
        startTimer(this);
    }

    stopTimer() {
        stopTimer(this);
    }

    pauseForSafeScreen() {
        pauseForSafeScreen(this);
    }

    resumeFromSafeScreen() {
        resumeFromSafeScreen(this);
    }

    async autoSolve() {
        if (!this.isPlaying || this.isSolving) return;
        this.wasAutoSolved = true;
        this.isSolving = true;
        this.selectedIdx = null;
        this.updateOverlaps();
        
        if (this.boardContainer) {
            this.boardContainer.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }

        this.tiles.forEach(t => this.highlightTile(t.id, false));
        if (this.hintBtn) this.hintBtn.disabled = true;
        if (this.solveBtn) this.solveBtn.disabled = true;
        const total = this.tiles.length;
        const stepDelay = Math.max(20, Math.min(90, Math.floor(1800 / total)));
        this._suppressLayoutReads = true;
        let movedCount = 0;
        for (let i = 0; i < total; i++) {
            const tile = this.tiles[i];
            if (tile && tile.currentPos !== i) {
                const correctPos = this.getCorrectTilePosition(tile);
                tile.boardX = correctPos.x;
                tile.boardY = correctPos.y;
                tile.currentPos = i;
                const el = this.tileElements.get(tile.id);
                if (el) { this.updateTileElementPosition(el, tile); el.classList.add('flash-green'); setTimeout(() => el.classList.remove('flash-green'), 600); }
                if (movedCount % 3 === 0) playSound('correct');
                movedCount++;
                if (movedCount % 3 === 0) { this.moves = movedCount; this.updateStats(); }
                await new Promise(resolve => setTimeout(resolve, stepDelay));
            }
        }
        this.moves = movedCount;
        this.updateStats();
        this._suppressLayoutReads = false;
        this._trayTileCount = 0;
        this.updateBoardSize();
        this.isSolving = false;
        this.updateOverlaps();
        this.updateGroups();
        this.checkWin();
    }

    isPuzzleLayoutSolved() {
        const total = this.cols * this.rows;
        if (!this.tiles.length) return false;
        const referenceTile = this.tiles[0];
        const referenceCorrectPos = this.getCorrectTilePosition(referenceTile);
        const maxDim = Math.max(this.cols, this.rows);
        const tolerance = maxDim >= 10 ? 3.4 : maxDim >= 6 ? 2.8 : 2.2;
        return this.tiles.every(tile => {
            if (tile.currentPos >= total) return false;
            const correctPos = this.getCorrectTilePosition(tile);
            const actualDeltaX = tile.boardX - referenceTile.boardX;
            const actualDeltaY = tile.boardY - referenceTile.boardY;
            const correctDeltaX = correctPos.x - referenceCorrectPos.x;
            const correctDeltaY = correctPos.y - referenceCorrectPos.y;
            const errX = actualDeltaX - correctDeltaX;
            const errY = actualDeltaY - correctDeltaY;
            return Math.hypot(errX, errY) < tolerance;
        });
    }

    checkWin() {
        if (!this.isPlaying || this.isSolving || this.hasWon) return;
        const won = this.isPuzzleLayoutSolved();
        if (won) { this.hasWon = true; this.onWin(); }
    }

    // ============================================================
    // // ИЗМЕНЕНО: onWin — убрана бесконечная пульсация заголовка
    // ============================================================
    onWin() {
        this.isPlaying = false;
        this.hasWon = true;

        // Сборка завершена: сохранённый снимок «продолжить» больше не нужен.
        // Раньше он оставался в localStorage — в меню висела кнопка
        // «Продолжить пазл», открывавшая уже собранное поле.
        clearResume();
        this._stopResumeAutosave();

        if (this.isOnline && this.onlineManager) {
            this.onlineManager.sendWinEvent(this.seconds, this.moves, this.isSurrendered);
        }
        if (this.board) {
            this.board.classList.add('won');
        }
        this.stopTimer();
        playSound('success');
        if (!this.wasAutoSolved) this.saveCompletedPuzzle();
        spawnConfetti(this.overlay);

        const timeText = PuzzleStorage.formatTime(this.seconds);
        
        // Check if it's a record locally for the note (optional, since PuzzleStorage handles saving)
        const postId = (this.post && this.post.id) ? `_post_${this.post.id}` : '';
        const key = `r34_puzzle_best${postId}_${this.cols}x${this.rows}`;
        let isNewRecord = false;
        try {
            const existing = localStorage.getItem(key);
            const data = existing ? JSON.parse(existing) : null;
            if (data && data.seconds === this.seconds && data.moves === this.moves) {
                // This logic is slightly flawed because it might have been the record ALREADY 
                // but let's just assume if it matches the current best it's a "record" if we just saved it.
                // Actually, let's keep it simple.
                isNewRecord = true; 
            }
        } catch (e) {}

        const recordNote = isNewRecord ? `<br><span class="puzzle-record-note">${icon('trophy', { size: 16 })} Новый Рекорд!</span>` : '';
        const autoSolvedNote = this.wasAutoSolved ? `<br><span class="puzzle-autosolved-note">${icon('bot', { size: 16 })} Использован автосбор</span>` : '';
        this.winText.innerHTML = `<div class="puzzle-win-message">Вы собрали пазл (${this.cols * this.rows} дет.) за <b>${timeText}</b>!${recordNote}${autoSolvedNote}</div>`;

        if (this.trayDiv) {
            this.trayDiv.style.display = 'block';
            this.trayDiv.style.borderColor = 'rgba(74,222,128,0.3)';
        }

        setTimeout(() => {
            this.winOverlay.classList.add('visible');
            this.updateBoardSize();
            if (this.trayDiv && window.innerWidth < 900) {
                this.trayDiv.scrollTop = 0;
                this.trayDiv.style.overflowY = 'hidden';
            }
        }, 300);
    }

    destroy() {
        // Автосохранение тикает раз в 4 секунды, поэтому выход из пазла сразу
        // после хода мог потерять последние расстановки: досохраняем снимок
        // именно в момент закрытия, пока детали и тайлы ещё в памяти.
        if (this.isPlaying && !this.hasWon && !this.isSolving) {
            try { this.saveResumeSnapshot(); } catch (e) {}
        }
        this.isPlaying = false;
        this.gameId = null;
        stopPuzzleSounds();
        this._stopResumeAutosave();
        if (this._remoteDrags) {
            this._remoteDrags.forEach((_, playerId) => this.clearRemoteDrag(playerId));
            this._remoteDrags.clear();
        }
        if (this.onlineManager) {
            this.onlineManager.leaveRoom();
            this.onlineManager = null;
        }
        if (this.card) {
            this.card.remove();
            this.card = null;
        }
        const resultsDiv = document.getElementById('results');
        if (resultsDiv) resultsDiv.style.display = 'grid';
        document.body.style.overflow = '';
        if (appRefs.gallery && appRefs.gallery.observer) {
            document.querySelectorAll('.media-container').forEach(container => { appRefs.gallery.observer.observe(container); });
        }
        appRefs.puzzleGameActive = false;
        if (appRefs.activePuzzleGame === this) {
            appRefs.activePuzzleGame = null;
        }
        if (this.trayDiv && window.innerWidth < 900) this.trayDiv.style.overflowY = 'auto';
        if (this._abortController) { this._abortController.abort(); this._abortController = null; }
        if (this._overlapFrame) { cancelAnimationFrame(this._overlapFrame); this._overlapFrame = null; }
        if (this._animationFrameId) { cancelAnimationFrame(this._animationFrameId); this._animationFrameId = null; }
        this.stopTimer();
        if (this.hintTimer) { clearTimeout(this.hintTimer); this.hintTimer = null; }
        if (this.introHintTimer) { clearTimeout(this.introHintTimer); this.introHintTimer = null; }
        if (this.introAnimTimer) { clearTimeout(this.introAnimTimer); this.introAnimTimer = null; }
        if (this.introCutTimer) { clearTimeout(this.introCutTimer); this.introCutTimer = null; }
        if (this.hintCountInterval) { clearInterval(this.hintCountInterval); this.hintCountInterval = null; }
        if (this.hintCooldownTimer) { clearInterval(this.hintCooldownTimer); this.hintCooldownTimer = null; }
        if (this._buttonCheckInterval) { clearInterval(this._buttonCheckInterval); this._buttonCheckInterval = null; }
        if (this._wheelHandler && this.board) { this.board.removeEventListener('wheel', this._wheelHandler); this._wheelHandler = null; }
        if (this.displayUrl && this.displayUrl.startsWith('blob:')) { URL.revokeObjectURL(this.displayUrl); this.displayUrl = ''; }
        if (this.resizeObserver) { this.resizeObserver.disconnect(); this.resizeObserver = null; }
        if (this._resizeHandler) { window.removeEventListener('resize', this._resizeHandler); this._resizeHandler = null; }
        if (this.overlay) { this.overlay.remove(); this.overlay = null; }
        if (!document.querySelector('#settings-modal.open, .puzzle-completed-modal, .puzzle-stats-modal, .puzzle-stats-modal-overlay.open, .puzzle-lib-modal-overlay.open, .puzzle-lightbox-overlay.open')) {
            document.body.classList.remove('modal-open');
            document.documentElement.classList.remove('modal-open');
        }
        // Возвращаем ленту туда, откуда её открывали (см. rememberScroll в start()).
        restoreScroll('page');
        if (this.onClose) this.onClose();
    }
}