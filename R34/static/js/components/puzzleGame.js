import { icon } from '../icons.js';
import { showConfirmModal } from '../modals/confirmModal.js?v=1.0.1';
import { restoreScroll } from '../scrollState.js?v=2.5.6';
import { getActivePuzzleGame, setActivePuzzleGame, setPuzzleGameActive } from '../state/puzzleState.js';
import { stopPuzzleSounds } from '../puzzle/puzzleAudio.js?v=2.5.4';
import { createPuzzleUI } from '../puzzle/puzzleDom.js';
import { clampBoardPercent, clampDragPointToBoard, clampTilePositionToBoard, clearDragHighlight, compactTray, getPosFromCoords, getTileEdgeInfo, getTrayGrid, handleAutoScroll, stopAutoScroll, swapTiles, updateDragTargetHighlight, updateOverlaps, updateOverlapsNow, updatePosToTileMap, updateTileElementPosition } from '../puzzle/puzzleDragLayout.js';
import { calculatePuzzleGrid, clampAspect, isGifPost, isGifUrl, resolvePostImageUrl } from '../puzzle/puzzleGrid.js';
import { applyBoardSnapshot, applyPendingResume, getBoardSnapshot, pauseForSafeScreen, resumeFromSafeScreen, saveResumeSnapshot, startResumeAutosave, startTimer, stopResumeAutosave, stopTimer } from '../puzzle/puzzleSessionState.js';
import { PuzzleStorage } from '../puzzle/puzzleStorage.js?v=2.5.14';
import { injectPuzzleStyles } from '../puzzle/puzzleStyles.js';
import { PuzzleUI } from '../puzzle/puzzleUI.js?v=2.6.0';

import { loadResource, updateAllImages, showLoader, updateLoaderProgress, updateLoaderText, setControlsEnabled, handleBlob, loadPostAndStart, start, closeLibraryModals } from '../puzzle/puzzleLoader.js';
import { updateBoardSize } from '../puzzle/puzzleBoardSize.js';
import { generateJigsawSeams, getJunction, getTileJigsawShape } from '../puzzle/puzzleJigsaw.js';
import { initPuzzle, updatePuzzleStatus, shuffle } from '../puzzle/puzzleInit.js';
import { renderBoard } from '../puzzle/puzzleBoardRender.js';
import { onTileClick, highlightTile, highlightGroup, updateGroups, getCorrectTilePosition, flashGroupTiles, isTileAtAbsoluteCorrectPosition, getConnectionProgress, placeGroupComplex } from '../puzzle/puzzleBoardActions.js';
import { handleRemoteCoopMove, isTileRemoteLocked, handleRemoteCoopDrag, clearRemoteDrag } from '../puzzle/puzzleCoop.js';
import { autoSolve, isPuzzleLayoutSolved, checkWin, onWin } from '../puzzle/puzzleWin.js';

// ============================================================
// Основной класс PuzzleGame
// ============================================================
export class PuzzleGame {
    constructor(post, onClose, onNext, options = {}) {
        this.post = post;
        this.onClose = onClose;
        this.onNext = onNext;
        this.gallery = options.gallery || null;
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
        return loadResource(this, url);
    }

    updateAllImages() {
        return updateAllImages(this);
    }

    showLoader(show) {
        return showLoader(this, show);
    }

    updateLoaderProgress(pct) {
        return updateLoaderProgress(this, pct);
    }

    updateLoaderText(text) {
        return updateLoaderText(this, text);
    }

    setControlsEnabled(enabled) {
        return setControlsEnabled(this, enabled);
    }

    // ============================================================
    // Сохраняем оригинальный blob (анимация GIF остаётся живой)
    // ============================================================
    async handleBlob(blob, loadToken = null) {
        return handleBlob(this, blob, loadToken);
    }

    // ============================================================
    // updateBoardSize (БЕЗ ИЗМЕНЕНИЙ — функция слишком большая,
    // оставляем как есть)
    // ============================================================
    updateBoardSize(skipTiles = false) {
        return updateBoardSize(this, skipTiles);
    }

    // ============================================================
    // loadPostAndStart, start, closeLibraryModals, launchLibraryPuzzle
    // (БЕЗ ИЗМЕНЕНИЙ)
    // ============================================================
    async loadPostAndStart(post, targetPieces, imageUrlOverride = null) {
        return loadPostAndStart(this, post, targetPieces, imageUrlOverride);
    }

    async start() {
        return start(this);
    }

    closeLibraryModals() {
        return closeLibraryModals(this);
    }

    async launchLibraryPuzzle(post, size, imageUrl) {
        const oldOnClose = this.onClose;
        const oldOnNext = this.onNext;
        
        this.closeLibraryModals();
        this.destroy(); // Cleans up the old UI and clears timers
        
        const game = new PuzzleGame(post, oldOnClose, oldOnNext, { gallery: this.gallery });
        setActivePuzzleGame(game);
        setPuzzleGameActive(true);
        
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
        return generateJigsawSeams(this);
    }

    getJunction(r, c) {
        return getJunction(this, r, c);
    }

    getTileById(tileId) { return this.tileById ? this.tileById.get(tileId) || null : null; }
    getGroupTiles(groupId) { return this.groupTiles ? (this.groupTiles.get(groupId) || []) : []; }

    getTileJigsawShape(r, c) {
        return getTileJigsawShape(this, r, c);
    }

    buildTileJigsawPath(r, c) { return this.getTileJigsawShape(r, c).pathStr; }

    // ============================================================
    // // ИЗМЕНЕНО: initPuzzle — ускоренная разбивка (3с вместо 4с),
    // диагональный разлёт вместо построчного, spring easing
    // ============================================================
    initPuzzle() {
        return initPuzzle(this);
    }

    // ============================================================
    // // ИЗМЕНЕНО: updatePuzzleStatus — улучшенные иконки и прогресс
    // ============================================================
    updatePuzzleStatus(status) {
        return updatePuzzleStatus(this, status);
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
        return shuffle(this);
    }

    // ============================================================
    // // ИЗМЕНЕНО: renderBoard — убран mix-blend-mode из shading
    // ============================================================
    renderBoard() {
        return renderBoard(this);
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
        return onTileClick(this, tileId, e);
    }

    highlightTile(tileId, select) {
        return highlightTile(this, tileId, select);
    }

    highlightGroup(tileId, select) {
        return highlightGroup(this, tileId, select);
    }

    updateGroups() {
        return updateGroups(this);
    }

    getCorrectTilePosition(tile) {
        return getCorrectTilePosition(this, tile);
    }

    flashGroupTiles(groupTiles, timeout = 600) {
        return flashGroupTiles(this, groupTiles, timeout);
    }

    isTileAtAbsoluteCorrectPosition(tile) {
        return isTileAtAbsoluteCorrectPosition(this, tile);
    }

    getConnectionProgress() {
        return getConnectionProgress(this);
    }

    placeGroupComplex(srcTileId, targetLeftPct, targetTopPct, isTrayTarget, targetTrayPos) {
        return placeGroupComplex(this, srcTileId, targetLeftPct, targetTopPct, isTrayTarget, targetTrayPos);
    }

    handleRemoteCoopMove(packet) {
        return handleRemoteCoopMove(this, packet);
    }

    isTileRemoteLocked(tileId) {
        return isTileRemoteLocked(this, tileId);
    }

    handleRemoteCoopDrag(packet) {
        return handleRemoteCoopDrag(this, packet);
    }

    clearRemoteDrag(playerId) {
        return clearRemoteDrag(this, playerId);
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
        return autoSolve(this);
    }

    isPuzzleLayoutSolved() {
        return isPuzzleLayoutSolved(this);
    }

    checkWin() {
        return checkWin(this);
    }

    // ============================================================
    // // ИЗМЕНЕНО: onWin — убрана бесконечная пульсация заголовка
    // ============================================================
    onWin() {
        return onWin(this);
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
        if (this.gallery && this.gallery.observer) {
            document.querySelectorAll('.media-container').forEach(container => { this.gallery.observer.observe(container); });
        }
        setPuzzleGameActive(false);
        if (getActivePuzzleGame() === this) {
            setActivePuzzleGame(null);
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
