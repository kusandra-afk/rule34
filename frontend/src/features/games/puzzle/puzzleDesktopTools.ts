import { icon } from '../../../shared/utils/icons';
import { playSound } from './puzzleAudio';

export type TrayFilterMode = 'all' | 'edge' | 'center';
export type DesktopPopoverName = 'settings' | 'hotkeys' | null;

export interface PuzzleTileState {
    id: number;
    correctRow: number;
    correctCol: number;
    currentPos: number;
    groupId: number;
    boardX: number;
    boardY: number;
}

export interface DesktopToolsRefs {
    sizeChip?: HTMLElement | null;
    progressBar?: HTMLElement | null;
    progressFill?: HTMLElement | null;
    progressText?: HTMLElement | null;
    trayCountEl?: HTMLElement | null;
    trayFilterBtns?: HTMLButtonElement[];
    trayShuffleBtn?: HTMLButtonElement | null;
    trayScrollFade?: HTMLElement | null;
    hintToolbarBtn?: HTMLButtonElement | null;
    zoomLabelBtn?: HTMLButtonElement | null;
    zoomInBtn?: HTMLButtonElement | null;
    zoomOutBtn?: HTMLButtonElement | null;
    solveToolbarBtn?: HTMLButtonElement | null;
    skipToolbarBtn?: HTMLButtonElement | null;
    restartHudBtn?: HTMLButtonElement | null;
    settingsBtn?: HTMLButtonElement | null;
    setupDrawer?: HTMLElement | null;
    hotkeysBtn?: HTMLButtonElement | null;
    hotkeysPopover?: HTMLElement | null;
    boardStage?: HTMLElement | null;
    rightPanel?: HTMLElement | null;
    toolbar?: HTMLElement | null;
}

export interface DesktopPuzzleHost {
    cols: number;
    rows: number;
    moves: number;
    status?: string;
    isPlaying: boolean;
    hasWon: boolean;
    isSolving: boolean;
    isHintActive: boolean;
    isOnline?: boolean;
    selectedIdx: number | null;
    tiles: PuzzleTileState[];
    tileElements: Map<number, HTMLElement>;
    card: HTMLElement | null;
    board: HTMLElement | null;
    boardContainer: HTMLElement | null;
    trayDiv: HTMLElement | null;
    overlay: HTMLElement | null;
    displayUrl: string;
    imgUrl: string;
    _trayFilter?: TrayFilterMode;
    _trayTileCount?: number;
    _trayGridDirty?: boolean;
    _cachedBoardRect?: DOMRect | null;
    _cachedTrayRect?: DOMRect | null;
    _layoutBoardRect?: DOMRect | null;
    _layoutTrayRect?: DOMRect | null;
    _boardZoom?: number;
    _boardPanX?: number;
    _boardPanY?: number;
    _spacePanActive?: boolean;
    _spacePanUsed?: boolean;
    _openPopover?: DesktopPopoverName;
    _desktopRefs?: DesktopToolsRefs;
    _uiAbortController?: AbortController | null;
    getRandom: () => number;
    getConnectionProgress: () => { connected: number; total: number; pct: number };
    updateBoardSize: (skipTiles?: boolean) => void;
    updateGroups: () => void;
    updateStats: () => void;
    updateOverlaps: () => void;
    _updatePosToTileMap: () => void;
    compactTray: () => void;
    batchUpdateTilePositions?: (
        updates: Array<{ element: HTMLElement; tile: PuzzleTileState; skipAnimation?: boolean }>,
        skipAnimation?: boolean
    ) => void;
    updateTileElementPosition: (element: HTMLElement, tile: PuzzleTileState, skipAnimation?: boolean) => void;
    toggleHint: () => void;
    stopHint: () => void;
    highlightGroup: (tileId: number, select: boolean) => void;
    advanceFromPreview?: () => void;
    skipIntro?: () => void;
    markResumeDirty?: () => void;
    scrollActiveDifficultyIntoView?: () => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.25;

function isEdgeTile(tile: PuzzleTileState, cols: number, rows: number): boolean {
    return (
        tile.correctRow === 0 ||
        tile.correctCol === 0 ||
        tile.correctRow === rows - 1 ||
        tile.correctCol === cols - 1
    );
}

function matchesTrayFilter(
    tile: PuzzleTileState,
    cols: number,
    rows: number,
    filter: TrayFilterMode
): boolean {
    if (filter === 'all') return true;
    const edge = isEdgeTile(tile, cols, rows);
    return filter === 'edge' ? edge : !edge;
}

export interface TrayFilterHost {
    cols: number;
    rows: number;
    tiles?: PuzzleTileState[];
    _trayFilter?: TrayFilterMode;
}

export function getTrayFilter(game: TrayFilterHost): TrayFilterMode {
    const mode = game._trayFilter;
    return mode === 'edge' || mode === 'center' ? mode : 'all';
}

export function getVisibleTrayTiles(game: TrayFilterHost): PuzzleTileState[] {
    const total = game.cols * game.rows;
    const filter = getTrayFilter(game);
    const trayTiles = (game.tiles || []).filter((t) => t.currentPos >= total);
    trayTiles.sort((a, b) => a.currentPos - b.currentPos);
    if (filter === 'all') return trayTiles;
    return trayTiles.filter((t) => matchesTrayFilter(t, game.cols, game.rows, filter));
}

export function buildVisualTrayPositionMap(game: TrayFilterHost): Map<number, number> {
    const total = game.cols * game.rows;
    const visible = getVisibleTrayTiles(game);
    const map = new Map<number, number>();
    visible.forEach((tile, idx) => {
        map.set(tile.id, total + idx);
    });
    return map;
}

export function setTrayFilter(game: DesktopPuzzleHost, nextFilter: TrayFilterMode): void {
    const filter: TrayFilterMode = nextFilter === 'edge' || nextFilter === 'center' ? nextFilter : 'all';
    game._trayFilter = filter;
    game._trayGridDirty = true;
    game._layoutTrayRect = null;
    game._cachedTrayRect = null;
    if (game.trayDiv) game.trayDiv.scrollTop = 0;

    const refs = game._desktopRefs;
    if (refs?.trayFilterBtns) {
        refs.trayFilterBtns.forEach((btn) => {
            const active = btn.dataset.trayFilter === filter;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', String(active));
        });
    }

    syncTrayTileFilterVisibility(game);
    game.updateBoardSize(false);
    updateTrayCounterAndFade(game);
}

export function syncTrayTileFilterVisibility(game: DesktopPuzzleHost): void {
    if (!game.tiles || !game.tileElements) return;
    const total = game.cols * game.rows;
    const filter = getTrayFilter(game);
    game.tiles.forEach((tile) => {
        const el = game.tileElements.get(tile.id);
        if (!el) return;
        const hiddenByFilter =
            tile.currentPos >= total &&
            filter !== 'all' &&
            !matchesTrayFilter(tile, game.cols, game.rows, filter);
        el.classList.toggle('puzzle-tile--filtered-out', hiddenByFilter);
    });
}

export function shuffleTrayTiles(game: DesktopPuzzleHost): void {
    if (!game.isPlaying || game.hasWon || game.isSolving || game.status !== 'playing') return;
    const total = game.cols * game.rows;
    const trayTiles = (game.tiles || []).filter((t) => t.currentPos >= total);
    if (trayTiles.length <= 1) return;

    const positions = trayTiles.map((t) => t.currentPos);
    for (let i = positions.length - 1; i > 0; i--) {
        const j = Math.floor(game.getRandom() * (i + 1));
        if (i !== j) {
            const tmp = positions[i];
            positions[i] = positions[j];
            positions[j] = tmp;
        }
    }
    trayTiles.forEach((tile, idx) => {
        tile.currentPos = positions[idx];
    });
    game._trayGridDirty = true;
    game._updatePosToTileMap();
    if (game.trayDiv) game.trayDiv.scrollTop = 0;

    const updates: Array<{ element: HTMLElement; tile: PuzzleTileState }> = [];
    trayTiles.forEach((tile) => {
        const el = game.tileElements.get(tile.id);
        if (el) updates.push({ element: el, tile });
    });
    if (typeof game.batchUpdateTilePositions === 'function') {
        game.batchUpdateTilePositions(updates, false);
    } else {
        updates.forEach(({ element, tile }) => game.updateTileElementPosition(element, tile, false));
    }
    playSound('fold');
    game.markResumeDirty?.();
    updateTrayCounterAndFade(game);
}

function updateTrayCounterAndFade(game: DesktopPuzzleHost): void {
    const refs = game._desktopRefs;
    const total = game.cols * game.rows;
    const allTrayTiles = (game.tiles || []).filter((t) => t.currentPos >= total);
    const filter = getTrayFilter(game);
    const visibleCount =
        filter === 'all'
            ? allTrayTiles.length
            : allTrayTiles.filter((t) => matchesTrayFilter(t, game.cols, game.rows, filter)).length;

    if (refs?.trayCountEl) {
        refs.trayCountEl.textContent =
            filter === 'all'
                ? `${allTrayTiles.length}`
                : `${visibleCount} / ${allTrayTiles.length}`;
    }

    if (refs?.trayShuffleBtn) {
        refs.trayShuffleBtn.disabled = !game.isPlaying || game.hasWon || game.isSolving || allTrayTiles.length <= 1;
    }

    if (refs?.trayScrollFade && game.trayDiv) {
        const hasMore = game.trayDiv.scrollHeight - game.trayDiv.scrollTop - game.trayDiv.clientHeight > 8;
        refs.trayScrollFade.classList.toggle('is-visible', hasMore);
    }
}

export function applyBoardViewportTransform(game: DesktopPuzzleHost): void {
    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 900;
    const stage = game._desktopRefs?.boardStage;
    const zoom = isDesktop ? Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, game._boardZoom || 1)) : 1;
    const panX = isDesktop && zoom > 1 ? (game._boardPanX || 0) : 0;
    const panY = isDesktop && zoom > 1 ? (game._boardPanY || 0) : 0;

    game._boardZoom = zoom;
    game._boardPanX = panX;
    game._boardPanY = panY;

    if (stage) {
        stage.style.setProperty('--board-zoom', zoom.toFixed(2));
        stage.style.setProperty('--board-pan-x', `${panX.toFixed(1)}px`);
        stage.style.setProperty('--board-pan-y', `${panY.toFixed(1)}px`);
        stage.classList.toggle('is-zoomed', zoom > 1.001);
    }

    const refs = game._desktopRefs;
    if (refs?.zoomLabelBtn) {
        refs.zoomLabelBtn.textContent = zoom <= 1.001 ? '1:1' : `${Math.round(zoom * 100)}%`;
        refs.zoomLabelBtn.disabled = zoom <= 1.001 && panX === 0 && panY === 0;
    }
    if (refs?.zoomOutBtn) refs.zoomOutBtn.disabled = zoom <= MIN_ZOOM + 0.001;
    if (refs?.zoomInBtn) refs.zoomInBtn.disabled = zoom >= MAX_ZOOM - 0.001;

    game._cachedBoardRect = null;
    game._layoutBoardRect = null;
}

export function setBoardZoom(game: DesktopPuzzleHost, nextZoom: number): void {
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(nextZoom * 100) / 100));
    game._boardZoom = clamped;
    if (clamped <= 1.001) {
        game._boardPanX = 0;
        game._boardPanY = 0;
    }
    applyBoardViewportTransform(game);
}

export function resetBoardView(game: DesktopPuzzleHost): void {
    game._boardZoom = 1;
    game._boardPanX = 0;
    game._boardPanY = 0;
    applyBoardViewportTransform(game);
}

export function updateProgressHUD(game: DesktopPuzzleHost): void {
    const refs = game._desktopRefs;
    if (!refs) return;

    if (refs.sizeChip && game.cols > 0 && game.rows > 0) {
        refs.sizeChip.textContent = `${game.cols}×${game.rows} · ${game.cols * game.rows}`;
    }

    const progress = game.getConnectionProgress();
    const pct = Math.max(0, Math.min(100, progress.pct || 0));
    if (refs.progressFill) {
        refs.progressFill.style.setProperty('width', `${pct}%`);
    }
    if (refs.progressBar) {
        refs.progressBar.setAttribute('aria-valuenow', String(pct));
    }
    if (refs.progressText) {
        refs.progressText.textContent = `${progress.connected} / ${progress.total} (${pct}%)`;
    }

    if (refs.hintToolbarBtn) {
        refs.hintToolbarBtn.classList.toggle('active-toggle', Boolean(game.isHintActive));
        refs.hintToolbarBtn.setAttribute('aria-pressed', String(Boolean(game.isHintActive)));
        refs.hintToolbarBtn.disabled = !game.isPlaying || game.isSolving;
    }
    if (refs.solveToolbarBtn) {
        refs.solveToolbarBtn.disabled = !game.isPlaying || game.isSolving || game.hasWon;
    }
    if (refs.skipToolbarBtn) {
        refs.skipToolbarBtn.disabled = Boolean(game.isOnline);
    }
    if (refs.restartHudBtn) {
        refs.restartHudBtn.disabled = !game.isPlaying || game.isSolving;
    }

    updateTrayCounterAndFade(game);
}

export function closeDesktopPopovers(game: DesktopPuzzleHost): void {
    game._openPopover = null;
    const refs = game._desktopRefs;
    if (refs?.hotkeysPopover) refs.hotkeysPopover.classList.remove('is-open');
    if (refs?.hotkeysBtn) {
        refs.hotkeysBtn.classList.remove('active');
        refs.hotkeysBtn.setAttribute('aria-expanded', 'false');
    }
    if (typeof window !== 'undefined' && window.innerWidth >= 900) {
        game.card?.classList.remove('setup-open');
        if (refs?.settingsBtn) {
            refs.settingsBtn.classList.remove('active');
            refs.settingsBtn.setAttribute('aria-expanded', 'false');
        }
    }
}

export function toggleDesktopPopover(game: DesktopPuzzleHost, name: Exclude<DesktopPopoverName, null>): void {
    const wasOpen = game._openPopover === name;
    closeDesktopPopovers(game);
    if (wasOpen) return;
    game._openPopover = name;

    const refs = game._desktopRefs;
    if (name === 'settings') {
        game.card?.classList.add('setup-open');
        if (refs?.settingsBtn) {
            refs.settingsBtn.classList.add('active');
            refs.settingsBtn.setAttribute('aria-expanded', 'true');
        }
        game.scrollActiveDifficultyIntoView?.();
    } else if (name === 'hotkeys') {
        refs?.hotkeysPopover?.classList.add('is-open');
        if (refs?.hotkeysBtn) {
            refs.hotkeysBtn.classList.add('active');
            refs.hotkeysBtn.setAttribute('aria-expanded', 'true');
        }
    }
    playSound('click');
}

function createIconNode(name: string, size: number): HTMLElement {
    const wrap = document.createElement('span');
    wrap.className = 'puzzle-tool-icon';
    wrap.setAttribute('aria-hidden', 'true');
    // Safe static SVG icon lookup from shared/utils/icons (zero user input).
    // Uses DOMParser to avoid direct innerHTML assignment.
    const doc = new DOMParser().parseFromString(icon(name, { size }), 'image/svg+xml');
    const svg = doc.documentElement;
    if (svg && svg.nodeName.toLowerCase() === 'svg') {
        wrap.appendChild(document.importNode(svg, true));
    }
    return wrap;
}

export function createToolbarButton(
    label: string,
    iconName: string,
    title: string,
    className = 'puzzle-toolbar-btn'
): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.title = title;
    btn.setAttribute('aria-label', title);
    btn.appendChild(createIconNode(iconName, 16));
    if (label) {
        const span = document.createElement('span');
        span.textContent = label;
        btn.appendChild(span);
    }
    return btn;
}

export function createHotkeysPopover(): HTMLDivElement {
    const popover = document.createElement('div');
    popover.className = 'puzzle-desktop-popover puzzle-hotkeys-popover';
    popover.setAttribute('role', 'dialog');
    popover.setAttribute('aria-label', 'Горячие клавиши');

    const title = document.createElement('div');
    title.className = 'puzzle-popover-title';
    title.textContent = 'Горячие клавиши (ПК)';
    popover.appendChild(title);

    const list = document.createElement('div');
    list.className = 'puzzle-hotkeys-list';
    const items: ReadonlyArray<[string, string]> = [
        ['Space', 'Старт / сбросить зум (удерживать — пан)'],
        ['H', 'Показать / скрыть исходник'],
        ['E', 'Фильтр лотка «Только краевые»'],
        ['R', 'Перемешать детали в лотке'],
        ['+ / − / 0', 'Зум доски / сброс к 1:1'],
        ['Esc', 'Закрыть окно / снять выделение'],
        ['?', 'Эта подсказка'],
    ];
    items.forEach(([key, desc]) => {
        const row = document.createElement('div');
        row.className = 'puzzle-hotkey-row';
        const kbd = document.createElement('kbd');
        kbd.textContent = key;
        const text = document.createElement('span');
        text.textContent = desc;
        row.appendChild(kbd);
        row.appendChild(text);
        list.appendChild(row);
    });
    popover.appendChild(list);
    return popover;
}

export function initDesktopPuzzleTools(game: DesktopPuzzleHost, refs: DesktopToolsRefs): void {
    game._desktopRefs = refs;
    game._trayFilter = 'all';
    game._boardZoom = 1;
    game._boardPanX = 0;
    game._boardPanY = 0;
    game._openPopover = null;
    game._spacePanActive = false;
    game._spacePanUsed = false;

    applyBoardViewportTransform(game);
    updateProgressHUD(game);

    const signal = game._uiAbortController?.signal;
    const listenerOpts = signal ? { signal } : undefined;

    // Tray scroll fade indicator
    if (game.trayDiv) {
        game.trayDiv.addEventListener(
            'scroll',
            () => updateTrayCounterAndFade(game),
            signal ? { passive: true, signal } : { passive: true }
        );
    }

    // Outside click closes desktop popovers
    document.addEventListener(
        'mousedown',
        (e: MouseEvent) => {
            if (!game._openPopover || window.innerWidth < 900) return;
            const target = e.target as Node | null;
            if (!target) return;
            const insideSetup = Boolean(refs.setupDrawer?.contains(target) || refs.settingsBtn?.contains(target));
            const insideHotkeys = Boolean(refs.hotkeysPopover?.contains(target) || refs.hotkeysBtn?.contains(target));
            if (game._openPopover === 'settings' && insideSetup) return;
            if (game._openPopover === 'hotkeys' && insideHotkeys) return;
            closeDesktopPopovers(game);
        },
        listenerOpts
    );

    // Wheel zoom on desktop board stage
    if (refs.rightPanel) {
        refs.rightPanel.addEventListener(
            'wheel',
            (e: WheelEvent) => {
                if (window.innerWidth < 900 || game.status !== 'playing') return;
                if (e.deltaY === 0) return;
                e.preventDefault();
                const delta = e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
                setBoardZoom(game, (game._boardZoom || 1) + delta);
            },
            signal ? { passive: false, signal } : { passive: false }
        );

        // Pan via middle/right button or Space+left drag
        let panState: { startX: number; startY: number; origX: number; origY: number } | null = null;
        refs.rightPanel.addEventListener(
            'mousedown',
            (e: MouseEvent) => {
                if (window.innerWidth < 900 || (game._boardZoom || 1) <= 1.001) return;
                const isPanTrigger = e.button === 1 || e.button === 2 || (e.button === 0 && Boolean(game._spacePanActive));
                if (!isPanTrigger) return;
                e.preventDefault();
                e.stopPropagation();
                if (game._spacePanActive) game._spacePanUsed = true;
                panState = {
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: game._boardPanX || 0,
                    origY: game._boardPanY || 0,
                };
                refs.rightPanel?.classList.add('is-panning');
            },
            listenerOpts
        );
        window.addEventListener(
            'mousemove',
            (e: MouseEvent) => {
                if (!panState) return;
                game._boardPanX = panState.origX + (e.clientX - panState.startX);
                game._boardPanY = panState.origY + (e.clientY - panState.startY);
                applyBoardViewportTransform(game);
            },
            listenerOpts
        );
        window.addEventListener(
            'mouseup',
            () => {
                if (!panState) return;
                panState = null;
                refs.rightPanel?.classList.remove('is-panning');
            },
            listenerOpts
        );
        refs.rightPanel.addEventListener(
            'contextmenu',
            (e: MouseEvent) => {
                if (window.innerWidth >= 900 && (game._boardZoom || 1) > 1.001) {
                    e.preventDefault();
                }
            },
            listenerOpts
        );
    }

    // Keyboard shortcuts (desktop)
    window.addEventListener(
        'keydown',
        (e: KeyboardEvent) => {
            if (!game.overlay || !game.overlay.isConnected) return;
            const target = e.target as HTMLElement | null;
            const tag = target?.tagName || '';
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
                return;
            }
            if (document.querySelector('.r34-confirm-overlay, .puzzle-lib-modal-overlay, .puzzle-stats-modal-overlay, .puzzle-lightbox-overlay')) {
                return;
            }

            if (e.key === 'Escape') {
                if (game._openPopover) {
                    e.preventDefault();
                    closeDesktopPopovers(game);
                    return;
                }
                if (game.isHintActive) {
                    e.preventDefault();
                    game.stopHint();
                    return;
                }
                if (game.selectedIdx !== null) {
                    e.preventDefault();
                    game.highlightGroup(game.selectedIdx, false);
                    game.selectedIdx = null;
                }
                return;
            }

            if (window.innerWidth < 900) return;

            const isMod = e.ctrlKey || e.metaKey;
            const lower = e.key.toLowerCase();

            if (isMod || e.altKey) return;

            if (e.code === 'Space') {
                e.preventDefault();
                if (e.repeat) return;
                if (game.status === 'preview') {
                    game.advanceFromPreview?.();
                    return;
                }
                if (game.status === 'cutting' || game.status === 'scattering') {
                    game.skipIntro?.();
                    return;
                }
                game._spacePanActive = true;
                game._spacePanUsed = false;
                refs.rightPanel?.classList.add('is-space-pan');
                return;
            }

            if (e.key === '?' || (e.shiftKey && e.code === 'Slash')) {
                e.preventDefault();
                toggleDesktopPopover(game, 'hotkeys');
                return;
            }

            if (lower === 'h' || lower === 'р') {
                e.preventDefault();
                game.toggleHint();
                updateProgressHUD(game);
                return;
            }
            if (lower === 'e' || lower === 'у') {
                e.preventDefault();
                const next: TrayFilterMode = getTrayFilter(game) === 'edge' ? 'all' : 'edge';
                setTrayFilter(game, next);
                playSound('click');
                return;
            }
            if (lower === 'r' || lower === 'к') {
                e.preventDefault();
                shuffleTrayTiles(game);
                return;
            }
            if (e.key === '+' || e.key === '=') {
                e.preventDefault();
                setBoardZoom(game, (game._boardZoom || 1) + ZOOM_STEP);
                return;
            }
            if (e.key === '-') {
                e.preventDefault();
                setBoardZoom(game, (game._boardZoom || 1) - ZOOM_STEP);
                return;
            }
            if (e.key === '0') {
                e.preventDefault();
                resetBoardView(game);
            }
        },
        listenerOpts
    );

    window.addEventListener(
        'keyup',
        (e: KeyboardEvent) => {
            if (e.code !== 'Space') return;
            const wasPanning = Boolean(game._spacePanActive);
            const didDrag = Boolean(game._spacePanUsed);
            game._spacePanActive = false;
            game._spacePanUsed = false;
            refs.rightPanel?.classList.remove('is-space-pan');
            if (wasPanning && !didDrag && window.innerWidth >= 900 && game.status === 'playing') {
                if ((game._boardZoom || 1) > 1.001 || (game._boardPanX || 0) !== 0 || (game._boardPanY || 0) !== 0) {
                    resetBoardView(game);
                    playSound('click');
                }
            }
        },
        listenerOpts
    );
}
