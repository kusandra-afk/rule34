import test from 'node:test';
import assert from 'node:assert/strict';
import { placeGroupComplex } from '../frontend/src/features/games/puzzle/puzzleBoardActions';
import { batchUpdateTilePositions } from '../frontend/src/features/games/puzzle/puzzleDragLayout';

test('placeGroupComplex snaps using O(1) neighbor lookup on 400pc board and batches tile updates', () => {
    const cols = 20;
    const rows = 20;
    const total = cols * rows;
    const tiles: any[] = [];
    const tileById = new Map<number, any>();
    const tileElements = new Map<number, any>();

    for (let i = 0; i < total; i++) {
        const r = Math.floor(i / cols);
        const c = i % cols;
        const t = {
            id: i,
            correctRow: r,
            correctCol: c,
            currentPos: i + total,
            groupId: i,
            boardX: c * 5,
            boardY: r * 5,
        };
        tiles.push(t);
        tileById.set(i, t);
        tileElements.set(i, {
            classList: { add() { /* no-op */ }, remove() { /* no-op */ } },
        });
    }

    // Place anchor tile (row=5, col=5) on board
    const anchor = tileById.get(5 * cols + 5)!;
    anchor.currentPos = -2;
    anchor.boardX = 25;
    anchor.boardY = 25;

    // Group placed tile (row=5, col=6) close enough to snap to anchor
    const src = tileById.get(5 * cols + 6)!;
    src.currentPos = -2;
    src.boardX = 31;
    src.boardY = 25;

    let batchCalls = 0;
    let lastBatchSize = 0;
    const game: any = {
        cols,
        rows,
        tiles,
        tileById,
        tileElements,
        groupTiles: new Map<number, any[]>(tiles.map((t) => [t.id, [t]])),
        isPlaying: true,
        isSolving: false,
        hasWon: false,
        moves: 0,
        _trayTileCount: total - 2,
        _trayGridDirty: false,
        board: { clientWidth: 800, clientHeight: 800 },
        boardContainer: { clientWidth: 800, clientHeight: 800 },
        getCorrectTilePosition: (t: any) => ({ x: t.correctCol * 5, y: t.correctRow * 5 }),
        flashGroupTiles() { /* no-op */ },
        updateGroups() { /* no-op */ },
        batchUpdateTilePositions(updates: any[]) {
            batchCalls++;
            lastBatchSize = updates.length;
        },
        updateTileElementPosition() {
            throw new Error('should use batchUpdateTilePositions instead of per-tile updates');
        },
        _updatePosToTileMap() { /* no-op */ },
        updateStats() { /* no-op */ },
        compactTray() { /* no-op */ },
        updateBoardSize() { /* no-op */ },
        checkWin() { /* no-op */ },
        updateOverlaps() { /* no-op */ },
        markResumeDirty() { /* no-op */ },
    };

    const prevLocalStorage = (globalThis as any).localStorage;
    (globalThis as any).localStorage = { getItem: () => null, setItem() { /* no-op */ }, removeItem() { /* no-op */ } };
    try {
        placeGroupComplex(game, src.id, 30.8, 25.4, false, -1);
    } finally {
        (globalThis as any).localStorage = prevLocalStorage;
    }

    assert.equal(batchCalls, 1, 'dirty tile positions updated in a single batch');
    assert.ok(lastBatchSize >= 1, 'moved tile included in batch');
    assert.ok(Math.abs(src.boardX - 30) < 1e-4, `snapped X=${src.boardX} aligns with anchor+5`);
    assert.ok(Math.abs(src.boardY - 25) < 1e-4, `snapped Y=${src.boardY} aligns with anchor`);
    assert.equal(game.moves, 1, 'moves incremented');
});

test('batchUpdateTilePositions strictly separates Read -> Write -> Read/Animate phases', () => {
    const events: string[] = [];
    const prevRaf = (globalThis as any).requestAnimationFrame;
    const prevWindow = (globalThis as any).window;
    (globalThis as any).window = { innerWidth: 1440, innerHeight: 900 };
    (globalThis as any).requestAnimationFrame = (cb: () => void) => {
        cb();
        return 1;
    };

    try {
        const makeEl = (id: number, startLeft: number) => {
            let currentLeft = startLeft;
            return {
                isConnected: true,
                parentElement: null as any,
                style: {
                    transition: '',
                    set left(v: string) {
                        events.push(`write:${id}`);
                        currentLeft = parseFloat(v);
                    },
                    get left() { return `${currentLeft}px`; },
                    top: '0px',
                    width: '80px',
                    height: '80px',
                    transform: '',
                    transformOrigin: '',
                    setProperty() { /* no-op */ },
                    removeProperty() { /* no-op */ },
                },
                getBoundingClientRect() {
                    events.push(`read:${id}`);
                    return { left: currentLeft, top: 0, width: 80, height: 80 };
                },
                animate() {
                    events.push(`anim:${id}`);
                    return {};
                },
            };
        };

        const board = {
            getBoundingClientRect: () => ({ width: 400, height: 400 }),
            appendChild(el: any) { el.parentElement = board; },
        };

        const el0 = makeEl(0, 0);
        const el1 = makeEl(1, 0);
        const game: any = {
            cols: 4,
            rows: 4,
            board,
            _layoutBoardRect: { width: 400, height: 400 },
            _suppressLayoutReads: false,
            lowPowerMode: false,
            reducedMotion: false,
            puzzlePerfMode: false,
            getTileJigsawShape: () => ({ tileW: 0.25, tileH: 0.25, F: 1.8, P: 0.4 }),
        };

        batchUpdateTilePositions(game, [
            { element: el0 as any, tile: { id: 0, correctRow: 0, correctCol: 0, currentPos: -2, boardX: 25, boardY: 0 } },
            { element: el1 as any, tile: { id: 1, correctRow: 0, correctCol: 1, currentPos: -2, boardX: 50, boardY: 0 } },
        ]);

        // Phase 1: reads for 0 and 1 must both happen before any write
        const firstWrite = events.findIndex((e) => e.startsWith('write:'));
        const phase1Reads = events.slice(0, firstWrite);
        assert.deepEqual(phase1Reads, ['read:0', 'read:1'], 'all initial reads execute before writes');

        // Phase 2: writes for 0 and 1 must happen contiguously with no interleaved read
        const afterFirstWrite = events.slice(firstWrite);
        const nextRead = afterFirstWrite.findIndex((e) => e.startsWith('read:'));
        const phase2Writes = afterFirstWrite.slice(0, nextRead);
        assert.deepEqual(phase2Writes, ['write:0', 'write:1'], 'all writes execute contiguously');

        // Phase 3: post-write reads + animations execute after writes
        const phase3 = afterFirstWrite.slice(nextRead);
        assert.deepEqual(phase3, ['read:0', 'read:1', 'anim:0', 'anim:1'], 'post-write reads then animations');
    } finally {
        (globalThis as any).requestAnimationFrame = prevRaf;
        (globalThis as any).window = prevWindow;
    }
});
