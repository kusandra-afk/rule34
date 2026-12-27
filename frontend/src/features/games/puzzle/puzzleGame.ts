import { icon } from '../../../shared/utils/icons';
import { showConfirmModal } from '../../../modals/confirmModal';
import { restoreScroll } from '../../../shared/utils/scrollState';
import { getActivePuzzleGame, setActivePuzzleGame, setPuzzleGameActive } from '../../../shared/state/puzzleState';
import { stopPuzzleSounds } from './puzzleAudio';
import { clearConfetti } from './puzzleConfetti';
import { createPuzzleUI } from './puzzleDom';
import {
    batchUpdateTilePositions,
    clampBoardPercent,
    clampDragPointToBoard,
    clampTilePositionToBoard,
    clearDragHighlight,
    compactTray,
    getPosFromCoords,
    getTileEdgeInfo,
    getTrayGrid,
    handleAutoScroll,
    stopAutoScroll,
    swapTiles,
    type TilePositionUpdate,
    updateDragTargetHighlight,
    updateOverlaps,
    updateOverlapsNow,
    updatePosToTileMap,
    updateTileElementPosition,
} from './puzzleDragLayout';
import { disposePuzzleSpriteCache } from './puzzleSpriteCache';
import { calculatePuzzleGrid, clampAspect, isGifPost, isGifUrl, resolvePostImageUrl } from './puzzleGrid';
import {
    applyBoardSnapshot,
    applyPendingResume,
    getBoardSnapshot,
    markResumeDirty,
    pauseForSafeScreen,
    resumeFromSafeScreen,
    saveResumeSnapshot,
    startResumeAutosave,
    startTimer,
    stopResumeAutosave,
    stopTimer,
} from './puzzleSessionState';
import { PuzzleStorage } from './puzzleStorage';
import '../../../styles/features/puzzle/board/base.css';
import '../../../styles/features/puzzle/board/desktop-layout.css';
import '../../../styles/features/puzzle/board/tiles.css';
import '../../../styles/features/puzzle/board/controls-overlays.css';
import '../../../styles/features/puzzle/board/mobile.css';
import '../../../styles/features/puzzle/board/mobile-polish.css';
import '../../../styles/features/puzzle/board/compact.css';
import { PuzzleUI } from './puzzleUI';
import {
    loadResource,
    updateAllImages,
    showLoader,
    updateLoaderProgress,
    updateLoaderText,
    setControlsEnabled,
    handleBlob,
    loadPostAndStart,
    start,
    closeLibraryModals,
    restoreGalleryAfterPuzzle,
} from './puzzleLoader';
import { updateBoardSize } from './puzzleBoardSize';
import { generateJigsawSeams, getJunction, getTileJigsawShape } from './puzzleJigsaw';
import { advanceFromPreview, initPuzzle, skipIntro, updatePuzzleStatus, shuffle } from './puzzleInit';
import { refreshBoardTileSprites, renderBoard } from './puzzleBoardRender';
import {
    onTileClick,
    highlightTile,
    highlightGroup,
    updateGroups,
    getCorrectTilePosition,
    flashGroupTiles,
    isTileAtAbsoluteCorrectPosition,
    getConnectionProgress,
    placeGroupComplex,
} from './puzzleBoardActions';
import { handleRemoteCoopMove, isTileRemoteLocked, handleRemoteCoopDrag, clearRemoteDrag } from './puzzleCoop';
import { autoSolve, isPuzzleLayoutSolved, checkWin, onWin } from './puzzleWin';
import {
    closeDesktopPopovers,
    resetBoardView,
    setTrayFilter,
    shuffleTrayTiles,
    syncTrayTileFilterVisibility,
    updateProgressHUD,
    type DesktopPopoverName,
    type DesktopToolsRefs,
    type TrayFilterMode,
} from './puzzleDesktopTools';

export interface PuzzleGameOptions {
    gallery?: any;
}

// ============================================================
// Основной класс PuzzleGame
// ============================================================
export class PuzzleGame {
    post: any;
    onClose: (() => void) | null;
    onNext: (() => void | Promise<void>) | null;
    gallery: any;
    mode: string;
    lowPowerMode: boolean;
    reducedMotion: boolean;
    puzzlePerfMode: boolean;
    targetPieces: number;
    shapeStyle: string;
    trayColsUser: number | null;
    tiles: any[];
    gridJunctions: any[];
    horizSeams: any[];
    vertSeams: any[];
    tileElements: Map<any, HTMLElement>;
    tileSprites: Map<number, HTMLCanvasElement>;
    _spriteSourceUrl: string;
    _spriteBuildToken: number;
    _spriteBitmap: ImageBitmap | null;
    tileById: Map<any, any>;
    groupTiles: Map<any, any[]>;
    tileShapeCache: Map<string, any>;
    correctTilePositionCache: Map<any, any>;
    selectedIdx: number | null;
    moves: number;
    timerInterval: ReturnType<typeof setInterval> | null;
    seconds: number;
    _remoteDrags: Map<string, any>;
    _lastDragEmitTime: number;
    isPlaying: boolean;
    hasWon: boolean;
    showHintActive: boolean;
    isHintActive: boolean;
    hintTimer: ReturnType<typeof setTimeout> | null;
    hintCountInterval: ReturnType<typeof setInterval> | null;
    hintCooldownTimer: ReturnType<typeof setInterval> | null;
    hintCooldown: number;
    showNumbersActive: boolean;
    isSolving: boolean;
    draggedTileId: number | null;
    lastDragTarget: any;
    autoScrollInterval: ReturnType<typeof setInterval> | null;
    _currentScrollSpeed: number;
    gameId: string | null;
    _resourceLoadToken: number;
    isGif: boolean;
    imgUrl: string;
    displayUrl: string;
    tileDisplayUrl: string;
    overlay: (HTMLDivElement & { _horizontalWheelBound?: boolean }) | null;
    aspectRatio: number;
    cols: number;
    rows: number;
    _cachedTrayGrid: any;
    _trayGridDirty: boolean;
    _cachedBoardRect: DOMRect | null;
    _cachedTrayRect: DOMRect | null;
    _layoutBoardRect: DOMRect | null;
    _layoutTrayRect: DOMRect | null;
    _boardTall: boolean;
    _dockMode: 'collapsed' | 'normal' | 'expanded';
    dockCountLabel: HTMLElement | null;
    _suppressLayoutReads: boolean;
    _overlapFrame: number | null;
    _dragSuppressNextClick: boolean;
    _desktopDragState: any;
    _desktopDragMoveHandler: ((e: MouseEvent) => void) | null;
    _desktopDragUpHandler: ((e: MouseEvent) => void) | null;
    _abortController: AbortController | null;
    _uiAbortController: AbortController | null = null;
    _posToTileMap: Map<number, any>;
    _dragRAFId: number | null;
    _boardHToW: number;
    _resizeHandler: (() => void) | null;
    _animationFrameId: number | null = null;
    _libraryOpen = false;
    _pendingResume: any = null;
    _pendingCoopSnapshot: any = null;
    _prng: (() => number) | null = null;
    seamsSeed?: number;
    status?: string;
    isOnline?: boolean;
    onlineManager?: any;
    onlineMode?: string;
    card: HTMLElement | null = null;
    board: HTMLElement | null = null;
    boardContainer: HTMLElement | null = null;
    trayDiv: HTMLElement | null = null;
    hintOverlay: HTMLElement | null = null;
    movesLabel: HTMLElement | null = null;
    recordLabel: HTMLElement | null = null;
    timerLabel: HTMLElement | null = null;
    introHintTimer: ReturnType<typeof setTimeout> | null = null;
    introAnimTimer: ReturnType<typeof setTimeout> | null = null;
    introCutTimer: ReturnType<typeof setTimeout> | null = null;
    _introTimers: ReturnType<typeof setTimeout>[] = [];
    updateLibraryButtonState: (() => void) | null = null;
    _resumeDirty: boolean = false;
    _resumeDebounceTimer: ReturnType<typeof setTimeout> | null = null;
    _resumeFlushBound: (() => void) | null = null;
    _resumeVisibilityBound: (() => void) | null = null;
    _wheelHandler: ((e: WheelEvent) => void) | null = null;
    resizeObserver: ResizeObserver | null = null;
    _trayFilter: TrayFilterMode = 'all';
    _snapStreak = 0;
    _lastSnapTime = 0;
    _boardZoom: number = 1;
    _boardPanX: number = 0;
    _boardPanY: number = 0;
    _spacePanActive: boolean = false;
    _spacePanUsed: boolean = false;
    _openPopover: DesktopPopoverName = null;
    _desktopRefs?: DesktopToolsRefs;

    constructor(
        post: any,
        onClose: (() => void) | null,
        onNext: (() => void | Promise<void>) | null,
        options: PuzzleGameOptions = {}
    ) {
        this.post = post;
        this.onClose = onClose;
        this.onNext = onNext;
        this.gallery = options.gallery || null;
        this.mode = 'complex';
        this.lowPowerMode = localStorage.getItem('r34_low_power_mode') === 'true';
        this.reducedMotion =
            localStorage.getItem('r34_reduced_motion') === 'true' ||
            Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        this.puzzlePerfMode = localStorage.getItem('r34_puzzle_perf_mode') === 'true';

        const weightedTargets = [36, 36, 36, 49, 49, 49, 64, 64, 81, 81, 100, 100];
        const targetPool =
            this.lowPowerMode || this.puzzlePerfMode || this.reducedMotion
                ? [25, 36, 36, 49, 49]
                : weightedTargets;
        this.targetPieces = localStorage.getItem('puzzleTargetPieces')
            ? parseInt(localStorage.getItem('puzzleTargetPieces')!, 10)
            : targetPool[Math.floor(Math.random() * targetPool.length)];
        this.shapeStyle =
            localStorage.getItem('puzzleShapeStyle') ||
            (this.lowPowerMode || this.puzzlePerfMode || this.reducedMotion ? 'classic' : 'angular');
        const trayColsRaw = localStorage.getItem('r34_tray_cols') || localStorage.getItem('puzzleTrayCols');
        this.trayColsUser = trayColsRaw ? parseInt(trayColsRaw, 10) : null;
        this.tiles = [];
        this.gridJunctions = [];
        this.horizSeams = [];
        this.vertSeams = [];
        this.tileElements = new Map();
        this.tileSprites = new Map();
        this._spriteSourceUrl = '';
        this._spriteBuildToken = 0;
        this._spriteBitmap = null;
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
        this.cols = 6;
        this.rows = 6;
        this.updateGridDimensions();

        this._cachedTrayGrid = null;
        this._trayGridDirty = true;
        this._cachedBoardRect = null;
        this._cachedTrayRect = null;
        this._layoutBoardRect = null;
        this._layoutTrayRect = null;
        this._boardTall = false;
        this._dockMode = 'normal';
        this.dockCountLabel = null;
        this._suppressLayoutReads = false;
        this._overlapFrame = null;
        this._dragSuppressNextClick = false;
        this._desktopDragState = null;
        this._desktopDragMoveHandler = null;
        this._desktopDragUpHandler = null;
        this._abortController = null;
        this._uiAbortController = new AbortController();
        this._posToTileMap = new Map();
        this._dragRAFId = null;
        this._boardHToW = 1 / (this.aspectRatio || 1);
        this._resizeHandler = null;
    }

    _isGifUrl(url: string) {
        return isGifUrl(url);
    }

    _isGifPost(post: any) {
        return isGifPost(post);
    }

    _resolvePostImageUrl(post: any) {
        return resolvePostImageUrl(this, post);
    }

    _clampAspect(ratio: number) {
        return clampAspect(this, ratio);
    }

    calculateGrid(target: number, ratio: number) {
        return calculatePuzzleGrid(target, ratio);
    }

    updateGridDimensions() {
        const ratio = this.aspectRatio || 1.0;
        const target = this.targetPieces || 36;
        const { cols, rows } = this.calculateGrid(target, ratio);
        this.cols = cols;
        this.rows = rows;
    }

    updateDifficultyUI() {
        const root = this.overlay || document.querySelector('.puzzle-overlay');
        if (!root) return;
        const selector = root.querySelector('.puzzle-difficulty-selector');
        if (!selector) return;

        selector.innerHTML = '';

        const baseTargets = [16, 25, 36, 49, 64, 81, 100, 121, 144, 169, 196, 225, 256, 324, 400];
        const diffs: Array<{ target: number; cols: number; rows: number; label: string }> = [];
        const seenSizes = new Set<string>();
        baseTargets.forEach((target) => {
            const { cols: c, rows: r } = this.calculateGrid(target, this.aspectRatio || 1.0);
            const exactPieces = c * r;
            const sizeKey = `${c}x${r}`;
            if (!seenSizes.has(sizeKey)) {
                seenSizes.add(sizeKey);
                diffs.push({ target, cols: c, rows: r, label: `${c}x${r} (${exactPieces} дет.)` });
            }
        });

        diffs.forEach((d) => {
            const btn = document.createElement('button');
            const isActive = d.cols === this.cols && d.rows === this.rows;
            btn.className = `puzzle-diff-btn ${isActive ? 'active' : ''}`;
            btn.dataset.target = String(d.target);
            btn.innerHTML = `<span class="puzzle-diff-full">${d.label}</span><span class="puzzle-diff-short">${d.cols * d.rows}</span>`;
            btn.onclick = () => this.changeDifficulty(d.target);
            selector.appendChild(btn);
        });
        this.scrollActiveDifficultyIntoView();
        this.updateProgressHUD();
    }

    scrollActiveDifficultyIntoView() {
        const root = this.overlay || document.querySelector('.puzzle-overlay');
        if (!root) return;
        const selector = root.querySelector('.puzzle-difficulty-selector') as HTMLElement | null;
        const activeBtn = selector?.querySelector('.puzzle-diff-btn.active') as HTMLElement | null;
        if (!selector || !activeBtn) return;
        requestAnimationFrame(() => {
            if (!this.overlay) return;
            const maxScroll = Math.max(0, selector.scrollWidth - selector.clientWidth);
            if (maxScroll <= 0) return;
            const centered = activeBtn.offsetLeft - (selector.clientWidth - activeBtn.offsetWidth) / 2;
            selector.scrollLeft = Math.max(0, Math.min(maxScroll, centered));
        });
    }

    _bindHorizontalWheel(root: (HTMLElement & { _horizontalWheelBound?: boolean }) | null) {
        if (!root || root._horizontalWheelBound) return;
        root._horizontalWheelBound = true;
        const signal = this._uiAbortController?.signal;
        root.addEventListener(
            'wheel',
            (e: WheelEvent) => {
                const target = e.target as HTMLElement | null;
                const row = target && target.closest ? (target.closest('.puzzle-difficulty-selector') as HTMLElement | null) : null;
                if (!row) return;
                if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
                if (row.scrollWidth - row.clientWidth <= 0) return;
                const before = row.scrollLeft;
                row.scrollLeft = before + e.deltaY;
                if (row.scrollLeft !== before) e.preventDefault();
            },
            signal ? { passive: false, signal } : { passive: false }
        );
    }

    async loadResource(url: string) {
        return loadResource(this, url);
    }

    updateAllImages() {
        return updateAllImages(this);
    }

    showLoader(show: boolean) {
        return showLoader(this, show);
    }

    updateLoaderProgress(pct: number) {
        return updateLoaderProgress(this, pct);
    }

    updateLoaderText(text: string) {
        return updateLoaderText(this, text);
    }

    setControlsEnabled(enabled: boolean) {
        return setControlsEnabled(this, enabled);
    }

    async handleBlob(blob: Blob, loadToken: number | null = null) {
        return handleBlob(this, blob, loadToken);
    }

    updateBoardSize(skipTiles = false) {
        return updateBoardSize(this, skipTiles);
    }

    async loadPostAndStart(post: any, targetPieces: number, imageUrlOverride: string | null = null) {
        return loadPostAndStart(this, post, targetPieces, imageUrlOverride);
    }

    async start() {
        return start(this);
    }

    closeLibraryModals() {
        return closeLibraryModals(this);
    }

    async launchLibraryPuzzle(post: any, size: number, imageUrl: string) {
        const oldOnClose = this.onClose;
        const oldOnNext = this.onNext;

        this.closeLibraryModals();
        this.destroy();

        const game = new PuzzleGame(post, oldOnClose, oldOnNext, { gallery: this.gallery });
        setActivePuzzleGame(game);
        setPuzzleGameActive(true);

        game.targetPieces = size;
        const resolvedLibUrl =
            game.isGif && imageUrl && !game._isGifUrl(imageUrl)
                ? game._resolvePostImageUrl(post)
                : imageUrl || '';
        if (resolvedLibUrl) {
            game.imgUrl = resolvedLibUrl;
            game.displayUrl = resolvedLibUrl;
            game.tileDisplayUrl = resolvedLibUrl;
        }

        game.start();
    }

    async showCompletedModal() {
        return PuzzleUI.showCompletedModal(this);
    }

    async showPuzzleStats(puzzle: any, fromLibrary = false) {
        return PuzzleUI.showPuzzleStats(this, puzzle, fromLibrary);
    }

    getStableImageUrl() {
        return PuzzleStorage.getStableImageUrl(this);
    }

    getPuzzleImageUrl(puzzle: any) {
        return PuzzleStorage.getPuzzleImageUrl(puzzle);
    }

    async resolvePuzzleImageUrl(puzzle: any) {
        return PuzzleStorage.resolvePuzzleImageUrl(puzzle);
    }

    async saveCompletedPuzzle() {
        return PuzzleStorage.saveCompletedPuzzle(this);
    }

    formatTime(seconds: number) {
        return PuzzleStorage.formatTime(seconds);
    }

    createUI() {
        createPuzzleUI(this);
    }

    loadRecord() {
        const postId = this.post && this.post.id ? `_post_${this.post.id}` : '';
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
        } catch (e) {
            console.error('Error loading puzzle record:', e);
        }
        if (this.recordLabel) this.recordLabel.textContent = '--';
    }

    getRandom() {
        if (this.seamsSeed) {
            if (!this._prng) {
                let s = (this.seamsSeed ^ 0xdeadbeef) >>> 0;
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

    getJunction(r: number, c: number) {
        return getJunction(this, r, c);
    }

    getTileById(tileId: any) {
        return this.tileById ? this.tileById.get(tileId) || null : null;
    }

    getGroupTiles(groupId: any) {
        return this.groupTiles ? this.groupTiles.get(groupId) || [] : [];
    }

    getTileJigsawShape(r: number, c: number) {
        return getTileJigsawShape(this, r, c);
    }

    buildTileJigsawPath(r: number, c: number) {
        return this.getTileJigsawShape(r, c).pathStr;
    }

    initPuzzle() {
        return initPuzzle(this);
    }

    advanceFromPreview() {
        return advanceFromPreview(this);
    }

    skipIntro() {
        return skipIntro(this);
    }

    updatePuzzleStatus(status: string, phaseMs?: number) {
        return updatePuzzleStatus(this, status, phaseMs);
    }

    shuffle() {
        return shuffle(this);
    }

    renderBoard() {
        return renderBoard(this);
    }

    _refreshTileSprites() {
        return refreshBoardTileSprites(this);
    }

    onTileClick(tileId: any, e?: MouseEvent) {
        return onTileClick(this, tileId, e);
    }

    highlightTile(tileId: any, select: boolean) {
        return highlightTile(this, tileId, select);
    }

    highlightGroup(tileId: any, select: boolean) {
        return highlightGroup(this, tileId, select);
    }

    updateGroups() {
        return updateGroups(this);
    }

    getCorrectTilePosition(tile: any) {
        return getCorrectTilePosition(this, tile);
    }

    flashGroupTiles(groupTiles: any[], timeout = 600) {
        return flashGroupTiles(this, groupTiles, timeout);
    }

    isTileAtAbsoluteCorrectPosition(tile: any) {
        return isTileAtAbsoluteCorrectPosition(this, tile);
    }

    getConnectionProgress() {
        return getConnectionProgress(this);
    }

    placeGroupComplex(
        srcTileId: any,
        targetLeftPct: number,
        targetTopPct: number,
        isTrayTarget: boolean,
        targetTrayPos: any
    ) {
        return placeGroupComplex(this, srcTileId, targetLeftPct, targetTopPct, isTrayTarget, targetTrayPos);
    }

    handleRemoteCoopMove(packet: any) {
        return handleRemoteCoopMove(this, packet);
    }

    isTileRemoteLocked(tileId: any) {
        return isTileRemoteLocked(this, tileId);
    }

    handleRemoteCoopDrag(packet: any) {
        return handleRemoteCoopDrag(this, packet);
    }

    clearRemoteDrag(playerId: string) {
        return clearRemoteDrag(this, playerId);
    }

    getTrayGrid() {
        return getTrayGrid(this);
    }

    updateDragTargetHighlight(pos: any) {
        updateDragTargetHighlight(this, pos);
    }

    clearDragHighlight() {
        clearDragHighlight(this);
    }

    _updatePosToTileMap() {
        updatePosToTileMap(this);
    }

    getPosFromCoords(clientX: number, clientY: number) {
        return getPosFromCoords(this, clientX, clientY);
    }

    handleAutoScroll(clientY: number) {
        handleAutoScroll(this, clientY);
    }

    stopAutoScroll() {
        stopAutoScroll(this);
    }

    clampDragPointToBoard(clientX: number, clientY: number) {
        return clampDragPointToBoard(this, clientX, clientY);
    }

    clampBoardPercent(value: number) {
        return clampBoardPercent(value);
    }

    clampTilePositionToBoard(leftPct: number, topPct: number, tile: any) {
        return clampTilePositionToBoard(this, leftPct, topPct, tile);
    }

    batchUpdateTilePositions(updates: TilePositionUpdate[], skipAnimation = false) {
        batchUpdateTilePositions(this, updates, skipAnimation);
    }

    updateTileElementPosition(element: HTMLElement, tile: any, skipAnimation = false) {
        updateTileElementPosition(this, element, tile, skipAnimation);
    }

    swapTiles(id1: any, id2: any, skipStats = false) {
        swapTiles(this, id1, id2, skipStats);
    }

    compactTray() {
        compactTray(this);
    }

    getTileEdgeInfo(tile: any) {
        return getTileEdgeInfo(this, tile);
    }

    updateOverlaps() {
        updateOverlaps(this);
    }

    _updateOverlapsNow() {
        updateOverlapsNow(this);
    }

    updateProgressHUD() {
        updateProgressHUD(this);
    }

    shuffleTray() {
        shuffleTrayTiles(this);
    }

    setTrayFilter(mode: TrayFilterMode) {
        setTrayFilter(this, mode);
    }

    syncTrayFilterVisibility() {
        syncTrayTileFilterVisibility(this);
    }

    resetBoardView() {
        resetBoardView(this);
    }

    closeDesktopPopovers() {
        closeDesktopPopovers(this);
    }

    toggleHint() {
        if (!this.isPlaying || this.isSolving) return;
        if (this.isHintActive) {
            this.stopHint();
            return;
        }
        this.isHintActive = true;
        if (this.selectedIdx !== null) {
            this.highlightTile(this.selectedIdx, false);
            this.selectedIdx = null;
        }
        if (this.hintOverlay) this.hintOverlay.classList.add('visible');
        if (this.boardContainer) this.boardContainer.classList.add('hint-active');
        const hintBtn = document.getElementById('puzzle-hint-btn') as HTMLButtonElement | null;
        if (hintBtn) {
            hintBtn.classList.add('active-toggle');
            hintBtn.disabled = false;
            hintBtn.innerHTML = `<span>${icon('eye', { size: 16 })}</span><span>Исходник</span>`;
        }
        this.updateProgressHUD();
    }

    stopHint() {
        if (this.hintCountInterval) {
            clearInterval(this.hintCountInterval);
            this.hintCountInterval = null;
        }
        if (this.hintTimer) {
            clearTimeout(this.hintTimer);
            this.hintTimer = null;
        }
        this.isHintActive = false;
        if (this.hintOverlay) this.hintOverlay.classList.remove('visible');
        if (this.boardContainer) this.boardContainer.classList.remove('hint-active');
        const hintBtn = document.getElementById('puzzle-hint-btn') as HTMLButtonElement | null;
        if (hintBtn) {
            hintBtn.classList.remove('active-toggle');
            hintBtn.disabled = false;
            hintBtn.innerHTML = `<span>${icon('eye', { size: 16 })}</span><span>Исходник</span>`;
        }
        this.updateProgressHUD();
    }

    startHintCooldown() {
        this.hintCooldown = 0;
        const hintBtn = document.getElementById('puzzle-hint-btn') as HTMLButtonElement | null;
        if (hintBtn && this.isPlaying && !this.isSolving) {
            hintBtn.disabled = false;
            hintBtn.classList.remove('active-toggle');
            hintBtn.innerHTML = `<span>${icon('eye', { size: 16 })}</span><span>Исходник</span>`;
        }
        this.updateProgressHUD();
    }

    async changeDifficulty(newSize: number) {
        if (this.isSolving) return;
        const { cols: nextCols, rows: nextRows } = this.calculateGrid(newSize, this.aspectRatio || 1.0);
        if (nextCols === this.cols && nextRows === this.rows) {
            return;
        }

        const confirmed = await showConfirmModal(
            'Сменить сетку?',
            'Вы уверены, что хотите сменить сетку? Текущий прогресс будет потерян.'
        );

        if (!confirmed) return;

        this.targetPieces = newSize;
        this.updateGridDimensions();
        const card = this.overlay ? this.overlay.querySelector('.puzzle-card') : null;
        if (card) {
            if (Math.max(this.cols, this.rows) >= 6) card.classList.add('size-large');
            else card.classList.remove('size-large');
        }
        this.updateDifficultyUI();
        this.loadRecord();
        if (this.post) {
            await this.loadPostAndStart(this.post, newSize, this._resolvePostImageUrl(this.post) || this.imgUrl || '');
        } else {
            this.initPuzzle();
        }
    }

    updateStats() {
        if (this.movesLabel) this.movesLabel.textContent = String(this.moves);
        this.updateProgressHUD();
    }

    saveResumeSnapshot() {
        saveResumeSnapshot(this);
    }

    markResumeDirty() {
        markResumeDirty(this);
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

    applyBoardSnapshot(tiles: any[]) {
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

    onWin() {
        return onWin(this);
    }

    destroy() {
        if (this.isPlaying && !this.hasWon && !this.isSolving) {
            try {
                this.saveResumeSnapshot();
            } catch {
                // ignore
            }
        }
        this.isPlaying = false;
        this.gameId = null;
        this._spriteBuildToken++;
        disposePuzzleSpriteCache(this);
        clearConfetti(this.overlay);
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
        restoreGalleryAfterPuzzle(this.gallery);
        setPuzzleGameActive(false);
        if (getActivePuzzleGame() === this) {
            setActivePuzzleGame(null);
        }
        if (this.trayDiv && window.innerWidth < 900) this.trayDiv.style.overflowY = 'auto';
        if (this._abortController) {
            this._abortController.abort();
            this._abortController = null;
        }
        if (this._uiAbortController) {
            this._uiAbortController.abort();
            this._uiAbortController = null;
        }
        if (this._desktopDragMoveHandler) {
            window.removeEventListener('mousemove', this._desktopDragMoveHandler);
            this._desktopDragMoveHandler = null;
        }
        if (this._desktopDragUpHandler) {
            window.removeEventListener('mouseup', this._desktopDragUpHandler);
            this._desktopDragUpHandler = null;
        }
        const staleDragClone = document.getElementById('puzzle-drag-clone');
        if (staleDragClone) staleDragClone.remove();
        this._desktopDragState = null;
        if (this._overlapFrame) {
            cancelAnimationFrame(this._overlapFrame);
            this._overlapFrame = null;
        }
        if (this._animationFrameId) {
            cancelAnimationFrame(this._animationFrameId);
            this._animationFrameId = null;
        }
        this.stopTimer();
        if (this.hintTimer) {
            clearTimeout(this.hintTimer);
            this.hintTimer = null;
        }
        if (this.introHintTimer) {
            clearTimeout(this.introHintTimer);
            this.introHintTimer = null;
        }
        if (this.introAnimTimer) {
            clearTimeout(this.introAnimTimer);
            this.introAnimTimer = null;
        }
        if (this.introCutTimer) {
            clearTimeout(this.introCutTimer);
            this.introCutTimer = null;
        }
        if (Array.isArray(this._introTimers)) {
            this._introTimers.forEach((id) => clearTimeout(id));
            this._introTimers.length = 0;
        }
        if (this.hintCountInterval) {
            clearInterval(this.hintCountInterval);
            this.hintCountInterval = null;
        }
        if (this.hintCooldownTimer) {
            clearInterval(this.hintCooldownTimer);
            this.hintCooldownTimer = null;
        }
        this.updateLibraryButtonState = null;
        if (this._wheelHandler && this.board) {
            this.board.removeEventListener('wheel', this._wheelHandler);
            this._wheelHandler = null;
        }
        if (this.displayUrl && this.displayUrl.startsWith('blob:')) {
            URL.revokeObjectURL(this.displayUrl);
            this.displayUrl = '';
        }
        if (this.resizeObserver) {
            this.resizeObserver.disconnect();
            this.resizeObserver = null;
        }
        if (this._resizeHandler) {
            window.removeEventListener('resize', this._resizeHandler);
            this._resizeHandler = null;
        }
        if (this.overlay) {
            this.overlay.remove();
            this.overlay = null;
        }
        if (
            !document.querySelector(
                '#settings-modal.open, .puzzle-completed-modal, .puzzle-stats-modal, .puzzle-stats-modal-overlay.open, .puzzle-lib-modal-overlay.open, .puzzle-lightbox-overlay.open'
            )
        ) {
            document.body.classList.remove('modal-open');
            document.documentElement.classList.remove('modal-open');
        }
        restoreScroll('page');
        if (this.onClose) this.onClose();
    }
}
