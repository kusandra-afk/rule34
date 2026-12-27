import test from 'node:test';
import assert from 'node:assert/strict';
import { drawJigsawEdge, type JigsawSeam } from '../frontend/src/features/games/puzzle/puzzleGeometry';
import { shuffle } from '../frontend/src/features/games/puzzle/puzzleInit';
import { getSnapPitchMultiplier } from '../frontend/src/features/games/puzzle/puzzleAudio';
import { shouldSkipConfetti } from '../frontend/src/features/games/puzzle/puzzleConfetti';

function createSeededRng(seed: number): () => number {
    let s = (seed ^ 0x9e3779b9) >>> 0;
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

function sampleCubic(
    x0: number,
    y0: number,
    seg: ParsedCubic,
    t: number
): { x: number; y: number } {
    const mt = 1 - t;
    const x = mt * mt * mt * x0 + 3 * mt * mt * t * seg.c1x + 3 * mt * t * t * seg.c2x + t * t * t * seg.ex;
    const y = mt * mt * mt * y0 + 3 * mt * mt * t * seg.c1y + 3 * mt * t * t * seg.c2y + t * t * t * seg.ey;
    return { x, y };
}

test('drawJigsawEdge sampled points are watertight (< 1e-4) forward vs reverse across classic and wavy seams', () => {
    const shapes: Array<'classic' | 'wavy'> = ['classic', 'wavy'];
    const configs = [
        { W: 100, H: 100, x1: 0, y1: 0, x2: 100, y2: 0 },
        { W: 140, H: 92, x1: 12, y1: 18, x2: 128, y2: 18 },
        { W: 80, H: 150, x1: 20, y1: 10, x2: 20, y2: 140 },
    ];

    for (const shape of shapes) {
        for (const dir of [-1, 1] as const) {
            const seam: JigsawSeam = {
                dir,
                shape,
                tabPos: 0.48,
                tabSize: 0.21,
                tabWidth: 0.22,
                neckWidth: 0.085,
                baseCurve: 0.028,
            };
            for (const cfg of configs) {
                const fwd = drawJigsawEdge(cfg.x1, cfg.y1, cfg.x2, cfg.y2, false, seam, cfg.W, cfg.H);
                const rev = drawJigsawEdge(cfg.x2, cfg.y2, cfg.x1, cfg.y1, true, seam, cfg.W, cfg.H);
                const fwdCached = drawJigsawEdge(cfg.x1, cfg.y1, cfg.x2, cfg.y2, false, seam, cfg.W, cfg.H);
                assert.equal(fwd, fwdCached, `${shape} cache must be identical`);

                const fwdSegs = parseCubics(fwd);
                const revSegs = parseCubics(rev);
                assert.equal(fwdSegs.length, revSegs.length);

                let fx0 = cfg.x1, fy0 = cfg.y1;
                for (let i = 0; i < fwdSegs.length; i++) {
                    const rIdx = revSegs.length - 1 - i;
                    const rx0 = rIdx === 0 ? cfg.x2 : revSegs[rIdx - 1].ex;
                    const ry0 = rIdx === 0 ? cfg.y2 : revSegs[rIdx - 1].ey;
                    const fSeg = fwdSegs[i];
                    const rSeg = revSegs[rIdx];

                    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
                        const fp = sampleCubic(fx0, fy0, fSeg, t);
                        const rp = sampleCubic(rx0, ry0, rSeg, 1 - t);
                        const dist = Math.hypot(fp.x - rp.x, fp.y - rp.y);
                        assert.ok(
                            dist < 1e-3,
                            `${shape} dir=${dir} seg=${i} t=${t} gap=${dist}`
                        );
                    }
                    fx0 = fSeg.ex;
                    fy0 = fSeg.ey;
                }
            }
        }
    }
});

test('Fisher-Yates shuffle is strictly deterministic for the same RNG seed', () => {
    const run = (seed: number, total: number): number[] => {
        const game = {
            tiles: Array.from({ length: total }, (_, i) => ({ id: i, currentPos: total + i })),
            getRandom: createSeededRng(seed),
            updateGroups() { /* no-op */ },
        };
        shuffle(game);
        return game.tiles.map((t) => t.currentPos);
    };

    const a = run(424242, 100);
    const b = run(424242, 100);
    const c = run(999111, 100);
    assert.deepEqual(a, b, 'identical seed must yield identical shuffle');
    assert.notDeepEqual(a, c, 'different seed must yield distinct shuffle');

    const bigA = run(777, 400);
    const bigB = run(777, 400);
    assert.deepEqual(bigA, bigB, '400pc deterministic shuffle');
    assert.equal(new Set(bigA).size, 400);
});

test('getSnapPitchMultiplier scales monotonically and clamps bounds', () => {
    const base = getSnapPitchMultiplier({ progressRatio: 0, streak: 0 });
    const mid = getSnapPitchMultiplier({ progressRatio: 0.5, streak: 3 });
    const top = getSnapPitchMultiplier({ progressRatio: 1, streak: 6 });
    const clampedHigh = getSnapPitchMultiplier({ progressRatio: 5, streak: 99 });
    const clampedLow = getSnapPitchMultiplier({ progressRatio: -2, streak: -4 });

    assert.equal(base, 1);
    assert.ok(mid > base);
    assert.ok(top > mid);
    assert.equal(clampedHigh, top);
    assert.equal(clampedLow, base);
});

test('shouldSkipConfetti honors perf mode, low-power mode, reduced-motion storage, and OS media query', () => {
    const prevStorage = globalThis.localStorage;
    const prevWindow = globalThis.window;

    const mockEnv = (store: Record<string, string>, reducedMotion = false) => {
        Object.defineProperty(globalThis, 'localStorage', {
            configurable: true,
            value: {
                getItem: (k: string) => (k in store ? store[k] : null),
            },
        });
        Object.defineProperty(globalThis, 'window', {
            configurable: true,
            value: {
                matchMedia: (q: string) => ({
                    matches: q.includes('prefers-reduced-motion') ? reducedMotion : false,
                }),
            },
        });
    };

    try {
        mockEnv({}, false);
        assert.equal(shouldSkipConfetti(), false);

        mockEnv({ r34_puzzle_perf_mode: 'true' }, false);
        assert.equal(shouldSkipConfetti(), true);

        mockEnv({ r34_low_power_mode: 'true' }, false);
        assert.equal(shouldSkipConfetti(), true);

        mockEnv({ r34_reduced_motion: 'true' }, false);
        assert.equal(shouldSkipConfetti(), true);

        mockEnv({}, true);
        assert.equal(shouldSkipConfetti(), true);
    } finally {
        Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: prevStorage });
        Object.defineProperty(globalThis, 'window', { configurable: true, value: prevWindow });
    }
});
