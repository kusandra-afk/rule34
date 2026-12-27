import test from 'node:test';
import assert from 'node:assert/strict';
import { drawJigsawEdge, type JigsawSeam } from '../frontend/src/features/games/puzzle/puzzleGeometry';
import { shuffle } from '../frontend/src/features/games/puzzle/puzzleInit';
import { updateBoardSize } from '../frontend/src/features/games/puzzle/puzzleBoardSize';
import {
    loadResource,
    showLoader,
    updateLoaderProgress,
    updateLoaderText,
} from '../frontend/src/features/games/puzzle/puzzleLoader';

function createSeededRng(seed: number): () => number {
    let s = (seed ^ 0xdeadbeef) >>> 0;
    return () => {
        s = Math.imul(s ^ (s >>> 15), 1 | s);
        s = (s + Math.imul(s ^ (s >>> 7), 61 | s)) ^ s;
        return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
    };
}

interface ParsedCubic {
    c1x: number;
    c1y: number;
    c2x: number;
    c2y: number;
    ex: number;
    ey: number;
}

function parseCubics(pathStr: string): ParsedCubic[] {
    const matches = [...pathStr.matchAll(/C\s+([-\d.]+)\s+([-\d.]+),\s*([-\d.]+)\s+([-\d.]+),\s*([-\d.]+)\s+([-\d.]+)/g)];
    return matches.map((m) => ({
        c1x: Number(m[1]),
        c1y: Number(m[2]),
        c2x: Number(m[3]),
        c2y: Number(m[4]),
        ex: Number(m[5]),
        ey: Number(m[6]),
    }));
}

test('drawJigsawEdge preserves seam continuity forward/reverse and WeakMap cache invariance', () => {
    const shapes: Array<'classic' | 'wavy'> = ['classic', 'wavy'];
    for (const shape of shapes) {
        const seam: JigsawSeam = {
            dir: shape === 'wavy' ? -1 : 1,
            shape,
            tabPos: 0.53,
            tabSize: 0.19,
            tabWidth: 0.21,
            neckWidth: 0.088,
            baseCurve: 0.025,
        };

        const W = 120;
        const H = 84;
        const x1 = 10, y1 = 15, x2 = 110, y2 = 15;
        const fwdFirst = drawJigsawEdge(x1, y1, x2, y2, false, seam, W, H);
        const fwdSecond = drawJigsawEdge(x1, y1, x2, y2, false, seam, W, H);
        assert.equal(fwdFirst, fwdSecond, `${shape} cached output must match byte-for-byte`);

        const fwdSegs = parseCubics(fwdFirst);
        assert.equal(fwdSegs.length, shape === 'wavy' ? 9 : 7);
        const fwdLast = fwdSegs[fwdSegs.length - 1];
        assert.ok(Math.hypot(fwdLast.ex - x2, fwdLast.ey - y2) < 1e-4, `${shape} forward ends at B`);

        // Shared edge traversed in reverse from (x2, y2) back to (x1, y1) must trace exact reversed geometry
        const revPath = drawJigsawEdge(x2, y2, x1, y1, true, seam, W, H);
        const revSegs = parseCubics(revPath);
        assert.equal(revSegs.length, fwdSegs.length, `${shape} reverse segment count matches`);
        const revLast = revSegs[revSegs.length - 1];
        assert.ok(Math.hypot(revLast.ex - x1, revLast.ey - y1) < 1e-4, `${shape} reverse ends at A`);

        // Every intermediate junction of reversed pass matches forward junction in reverse order
        for (let i = 0; i < fwdSegs.length - 1; i++) {
            const fNode = fwdSegs[i];
            const rNode = revSegs[revSegs.length - 2 - i];
            assert.ok(
                Math.hypot(fNode.ex - rNode.ex, fNode.ey - rNode.ey) < 1e-3,
                `${shape} junction ${i} must align across neighboring tiles`
            );
        }
    }
});

test('Fisher-Yates shuffle produces exact permutations for small and 400pc boards', () => {
    for (const total of [36, 400]) {
        const rng = createSeededRng(10142981 + total);
        const game = {
            tiles: Array.from({ length: total }, (_, i) => ({ id: i, currentPos: total + i })),
            getRandom: rng,
            updateGroups() { /* no-op */ },
        };
        shuffle(game);

        const seen = new Set(game.tiles.map((t) => t.currentPos));
        assert.equal(seen.size, total, `all ${total} tray positions remain unique`);
        for (let pos = total; pos < total * 2; pos++) {
            assert.ok(seen.has(pos), `tray slot ${pos} must be present`);
        }
        const displaced = game.tiles.filter((t, idx) => t.currentPos !== total + idx).length;
        assert.ok(displaced > total * 0.75, `Fisher-Yates shuffles thoroughly (${displaced}/${total})`);
    }
});

test('Desktop updateBoardSize preserves boardRatio across portrait, square, landscape, and tall extremes', () => {
    const prevWindow = (globalThis as any).window;
    try {
        const cases = [
            { cols: 7, rows: 14, rawW: 800, rawH: 860 }, // portrait 0.5
            { cols: 6, rows: 6, rawW: 800, rawH: 860 },  // square 1.0
            { cols: 9, rows: 6, rawW: 800, rawH: 600 },  // landscape 1.5
            { cols: 4, rows: 20, rawW: 800, rawH: 860 }, // extreme long 0.2
        ];

        for (const c of cases) {
            (globalThis as any).window = { innerWidth: 1440, innerHeight: 900 };
            const boardRatio = c.cols / c.rows;
            const boardContainerStyle: Record<string, string> = {};
            const game: any = {
                cols: c.cols,
                rows: c.rows,
                aspectRatio: boardRatio,
                board: {
                    style: { setProperty() { /* no-op */ } },
                    getBoundingClientRect: () => ({ width: parseFloat(boardContainerStyle.width), height: parseFloat(boardContainerStyle.height) }),
                    clientWidth: 480,
                    clientHeight: 480,
                },
                boardContainer: {
                    style: boardContainerStyle,
                    classList: { add() { /* no-op */ }, remove() { /* no-op */ } },
                },
                card: {
                    querySelector: () => ({ clientWidth: c.rawW, clientHeight: c.rawH }),
                    classList: { toggle() { /* no-op */ } },
                },
                trayDiv: {
                    style: {} as Record<string, string>,
                    getBoundingClientRect: () => ({ width: 500, height: 400 }),
                },
                trayScrollSpacer: { style: {} as Record<string, string> },
                tiles: [],
                tileElements: new Map(),
                getTrayGrid: () => ({ trayCols: 6, tileW: 80, tileH: 80, isDesktop: true }),
            };
            game._cachedTrayGrid = game.getTrayGrid();

            updateBoardSize(game, true);

            const measuredW = parseFloat(boardContainerStyle.width);
            const measuredH = parseFloat(boardContainerStyle.height);
            assert.ok(measuredW > 0 && measuredH > 0, 'positive board dimensions');
            const measuredRatio = measuredW / measuredH;
            assert.ok(
                Math.abs(measuredRatio - boardRatio) < 0.01,
                `${c.cols}x${c.rows}: ratio ${measuredRatio.toFixed(4)} matches ${boardRatio.toFixed(4)}`
            );
        }
    } finally {
        (globalThis as any).window = prevWindow;
    }
});

test('Mobile updateBoardSize avoids shrinking portrait/wide boards into tiny stamps', () => {
    const prevWindow = (globalThis as any).window;
    const prevGetComputedStyle = (globalThis as any).getComputedStyle;
    try {
        (globalThis as any).getComputedStyle = () => ({
            paddingLeft: '12px',
            paddingRight: '12px',
            paddingTop: '8px',
            paddingBottom: '10px',
            rowGap: '8px',
            marginTop: '0px',
            marginBottom: '0px',
        });

        const cases = [
            { name: 'portrait 1:2 on 390x700', w: 390, h: 700, cols: 5, rows: 10, minW: 320, minH: 500, expectWide: false },
            { name: 'portrait 9:16 on 390x844', w: 390, h: 844, cols: 9, rows: 16, minW: 320, minH: 500, expectWide: false },
            { name: 'square 1:1 on 390x844', w: 390, h: 844, cols: 6, rows: 6, minW: 340, minH: 340, expectWide: false },
            { name: 'wide 16:9 on 390x844', w: 390, h: 844, cols: 16, rows: 9, minW: 360, minH: 230, expectWide: true },
        ];

        for (const c of cases) {
            (globalThis as any).window = { innerWidth: c.w, innerHeight: c.h };
            const boardRatio = c.cols / c.rows;
            const boardContainerStyle: Record<string, string> = {};
            const rightPanelClasses = new Set<string>();
            const cardClasses = new Set<string>();
            const rightPanel = {
                clientWidth: c.w,
                clientHeight: c.h,
                classList: {
                    remove: (cls: string) => rightPanelClasses.delete(cls),
                    toggle: (cls: string, force?: boolean) => {
                        if (force) rightPanelClasses.add(cls);
                        else rightPanelClasses.delete(cls);
                    },
                },
            };

            const game: any = {
                cols: c.cols,
                rows: c.rows,
                aspectRatio: boardRatio,
                board: {
                    style: { setProperty() { /* no-op */ } },
                    getBoundingClientRect: () => ({ width: parseFloat(boardContainerStyle.width), height: parseFloat(boardContainerStyle.height) }),
                    clientWidth: 360,
                    clientHeight: 360,
                },
                boardContainer: {
                    style: boardContainerStyle,
                    classList: { add() { /* no-op */ }, remove() { /* no-op */ } },
                },
                card: {
                    clientWidth: c.w,
                    clientHeight: c.h,
                    querySelector: (sel: string) => (sel === '.puzzle-right-panel' ? rightPanel : null),
                    querySelectorAll: () => [
                        { getBoundingClientRect: () => ({ height: 48 }) },
                        { getBoundingClientRect: () => ({ height: 34 }) },
                        { getBoundingClientRect: () => ({ height: 48 }) },
                    ],
                    classList: {
                        contains: () => false,
                        toggle: (cls: string, force?: boolean) => {
                            if (force) cardClasses.add(cls);
                            else cardClasses.delete(cls);
                        },
                    },
                },
                trayDiv: {
                    style: {} as Record<string, string>,
                    getBoundingClientRect: () => ({ width: c.w - 24, height: 156 }),
                },
                trayScrollSpacer: { style: {} as Record<string, string> },
                tiles: [],
                tileElements: new Map(),
                getTrayGrid: () => ({ trayCols: 5, tileW: 60, tileH: 60, isDesktop: false }),
            };
            game._cachedTrayGrid = game.getTrayGrid();

            updateBoardSize(game, true);

            const measuredW = parseFloat(boardContainerStyle.width);
            const measuredH = parseFloat(boardContainerStyle.height);
            assert.ok(measuredW >= c.minW, `${c.name}: width ${measuredW.toFixed(1)} >= ${c.minW}`);
            assert.ok(measuredH >= c.minH, `${c.name}: height ${measuredH.toFixed(1)} >= ${c.minH}`);
            assert.ok(
                Math.abs(measuredW / measuredH - boardRatio) < 0.01,
                `${c.name}: preserves aspectRatio ${boardRatio.toFixed(4)}`
            );
            assert.equal(rightPanelClasses.has('puzzle-right-panel--wide'), c.expectWide, `${c.name}: wide pan class`);
        }
    } finally {
        (globalThis as any).window = prevWindow;
        (globalThis as any).getComputedStyle = prevGetComputedStyle;
    }
});

test('loadResource deduplicates same URL fetch and streams progress with or without Content-Length', async () => {
    const prevFetch = globalThis.fetch;
    const prevDocument = (globalThis as any).document;
    try {
        (globalThis as any).document = { documentElement: { lang: 'en' } };

        let fetchCalls = 0;
        const makeStreamResponse = (chunkSizes: number[], headersMap: Record<string, string>) => {
            const stream = new ReadableStream<Uint8Array>({
                async start(controller) {
                    for (const sz of chunkSizes) {
                        controller.enqueue(new Uint8Array(sz));
                        await new Promise((r) => setTimeout(r, 5));
                    }
                    controller.close();
                },
            });
            return {
                ok: true,
                body: stream,
                headers: {
                    get: (k: string) => headersMap[k.toLowerCase()] ?? null,
                },
                blob: async () => new Blob([]),
            } as unknown as Response;
        };

        // Case 1: concurrent loadResource on same URL + X-Original-Content-Length fallback
        fetchCalls = 0;
        globalThis.fetch = (async () => {
            fetchCalls += 1;
            return makeStreamResponse([32 * 1024, 32 * 1024, 36 * 1024], {
                'x-original-content-length': String(100 * 1024),
                'content-type': 'image/png',
            });
        }) as typeof fetch;

        const texts1: string[] = [];
        const pcts1: number[] = [];
        const classes1 = new Set<string>();
        const loaderBar = {
            style: {} as Record<string, string>,
            classList: {
                toggle: (cls: string, force?: boolean) => {
                    if (force) classes1.add(cls);
                    else classes1.delete(cls);
                },
            },
        };
        const loaderText = { textContent: '' };
        const game1: any = {
            _resourceLoadToken: 0,
            loaderOverlay: { classList: { add() {}, remove() {} } },
            loaderProgressBar: loaderBar,
            loaderText,
            showLoader: (s: boolean) => showLoader(game1, s),
            updateLoaderProgress: (p: number) => {
                pcts1.push(Math.round(p));
                updateLoaderProgress(game1, p);
            },
            updateLoaderText: (t: string) => {
                updateLoaderText(game1, t);
                texts1.push(loaderText.textContent);
            },
            updateAllImages() {},
            handleBlob() {},
        };

        const p1 = loadResource(game1, 'https://example.test/a.png');
        const p2 = loadResource(game1, 'https://example.test/a.png');
        await Promise.all([p1, p2]);

        assert.equal(fetchCalls, 1, 'duplicate concurrent loadResource calls share single fetch');
        assert.equal(texts1[0], 'Connecting...');
        assert.ok(texts1.some((t) => t.startsWith('Loading: 32 KB / 100 KB (32%)')), `saw mid-stream progress: ${texts1.join(' | ')}`);
        assert.equal(texts1[texts1.length - 1], 'Loading: 100 KB / 100 KB (100%)');
        assert.ok(pcts1.includes(32) && pcts1.includes(100));
        assert.equal(classes1.has('puzzle-loader-progress-bar--indeterminate'), false);

        // Case 2: chunked response with NO Content-Length still streams bytes and advances progress
        globalThis.fetch = (async () => {
            return makeStreamResponse([40 * 1024, 60 * 1024], {
                'content-type': 'image/gif',
            });
        }) as typeof fetch;

        const texts2: string[] = [];
        const pcts2: number[] = [];
        const game2: any = {
            _resourceLoadToken: 0,
            loaderOverlay: { classList: { add() {}, remove() {} } },
            loaderProgressBar: loaderBar,
            loaderText,
            showLoader: (s: boolean) => showLoader(game2, s),
            updateLoaderProgress: (p: number) => {
                pcts2.push(Math.round(p));
                updateLoaderProgress(game2, p);
            },
            updateLoaderText: (t: string) => {
                updateLoaderText(game2, t);
                texts2.push(loaderText.textContent);
            },
            updateAllImages() {},
            handleBlob() {},
        };

        await loadResource(game2, 'https://example.test/b.gif');
        assert.ok(texts2.some((t) => t === 'Loading: 40 KB'), `unknown length still streams KB: ${texts2.join(' | ')}`);
        assert.equal(texts2[texts2.length - 1], 'Loading: 100 KB / 100 KB (100%)');
        assert.ok(pcts2.some((p) => p > 0 && p < 100) && pcts2[pcts2.length - 1] === 100);
    } finally {
        globalThis.fetch = prevFetch;
        (globalThis as any).document = prevDocument;
    }
});

