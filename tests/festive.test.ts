import test from 'node:test';
import assert from 'node:assert/strict';
import { isNewYearMoment, isWinter } from '../frontend/src/features/festive/festiveDates';
import {
    FestiveFpsGuard,
    QUALITY_LIMITS,
    resolveFestiveQuality,
    type FestiveQualityEnv,
} from '../frontend/src/features/festive/festiveQuality';
import {
    advancePackDepth,
    drawSnowPack,
} from '../frontend/src/features/festive/snowPack';
import { createWalker, stepWalker, WALKER_SIZE, type WalkerLane } from '../frontend/src/features/festive/walkers/walkerBrain';
import { buildWalkerAtlas, SPRITE_H, SPRITE_W, WALKER_KINDS } from '../frontend/src/features/festive/walkers/walkerSprites';
import {
    computeLanes,
    collectProtectedRects,
    intersectsProtectedRect,
    type WalkerRect,
} from '../frontend/src/features/festive/walkers/walkerStage';

const baseEnv: FestiveQualityEnv = {
    choice: 'auto',
    downgrade: null,
    prefersReducedMotion: false,
    reducedMotionSetting: false,
    lowPowerMode: false,
    isAndroid: false,
    deviceMemory: 8,
    hardwareConcurrency: 8,
    mobileColumns: 1,
    isMobileViewport: false,
    saveData: false,
};

test('качество: приоритеты авто-режима', () => {
    assert.equal(resolveFestiveQuality(baseEnv), 'full');
    assert.equal(resolveFestiveQuality({ ...baseEnv, lowPowerMode: true }), 'static');
    assert.equal(resolveFestiveQuality({ ...baseEnv, prefersReducedMotion: true }), 'static');
    assert.equal(resolveFestiveQuality({ ...baseEnv, reducedMotionSetting: true }), 'static');
    assert.equal(resolveFestiveQuality({ ...baseEnv, isAndroid: true, deviceMemory: 4 }), 'lite');
    assert.equal(resolveFestiveQuality({ ...baseEnv, isAndroid: true, hardwareConcurrency: 4 }), 'lite');
    assert.equal(resolveFestiveQuality({ ...baseEnv, saveData: true }), 'lite');
    assert.equal(resolveFestiveQuality({ ...baseEnv, isMobileViewport: true, mobileColumns: 2 }), 'lite');
    assert.equal(resolveFestiveQuality({ ...baseEnv, mobileColumns: 3 }), 'full');
    assert.equal(resolveFestiveQuality({ ...baseEnv, downgrade: 'lite' }), 'lite');
    assert.equal(resolveFestiveQuality({ ...baseEnv, saveData: true, downgrade: 'static' }), 'static');
});

test('качество: явный выбор пользователя сильнее авто-правил', () => {
    assert.equal(resolveFestiveQuality({ ...baseEnv, choice: 'full', lowPowerMode: true, downgrade: 'static' }), 'full');
    assert.equal(resolveFestiveQuality({ ...baseEnv, choice: 'static' }), 'static');
});

test('качество: бюджеты уровней', () => {
    assert.ok(QUALITY_LIMITS.full.snowDesktop <= 90 && QUALITY_LIMITS.full.maxDpr <= 1.5);
    assert.ok(QUALITY_LIMITS.lite.snowDesktop <= 25 && QUALITY_LIMITS.lite.fps === 30);
    assert.equal(QUALITY_LIMITS.static.snowDesktop, 0);
    assert.equal(QUALITY_LIMITS.static.fps, 0);
});

test('FPS-сторож: понижает только после трёх плохих окон', () => {
    const run = (guard: FestiveFpsGuard, frameMs: number, totalMs: number) => {
        let result = null;
        for (let elapsed = 0; elapsed < totalMs; elapsed += frameMs) result = guard.sample(frameMs) ?? result;
        return result;
    };
    assert.equal(run(new FestiveFpsGuard('full'), 16, 6000), null);
    assert.equal(run(new FestiveFpsGuard('full'), 40, 6000), 'lite');
    assert.equal(run(new FestiveFpsGuard('lite'), 40, 6000), 'static');
    assert.equal(run(new FestiveFpsGuard('static'), 40, 6000), null);

    const mixed = new FestiveFpsGuard('full');
    run(mixed, 16, 1400);
    assert.equal(run(mixed, 40, 6000), null, 'одно хорошее окно из трёх отменяет понижение');
    assert.equal(new FestiveFpsGuard('full').sample(900), null, 'провал кадра игнорируется');
});

test('даты: зимний сезон и окно полуночи', () => {
    assert.equal(isWinter(new Date(2026, 11, 1)), true);
    assert.equal(isWinter(new Date(2027, 0, 15)), true);
    assert.equal(isWinter(new Date(2027, 1, 28)), true);
    assert.equal(isWinter(new Date(2027, 2, 1)), false);
    assert.equal(isWinter(new Date(2026, 10, 30)), false);
    assert.equal(isNewYearMoment(new Date(2027, 0, 1, 0, 9, 59)), true);
    assert.equal(isNewYearMoment(new Date(2027, 0, 1, 0, 10, 0)), false);
    assert.equal(isNewYearMoment(new Date(2026, 11, 31, 23, 59, 59)), false);
});

interface FakeCanvas {
    width: number;
    height: number;
    pixels: Array<[number, number]>;
    getContext(): { fillStyle: string; fillRect(x: number, y: number): void };
}

test('спрайты: все кадры 12×16 и не выходят за рамку', () => {
    const globals = globalThis as { document?: unknown };
    const saved = globals.document;
    globals.document = {
        createElement(): FakeCanvas {
            const canvas: FakeCanvas = {
                width: 0,
                height: 0,
                pixels: [],
                getContext: () => ({ fillStyle: '', fillRect: (x, y) => void canvas.pixels.push([x, y]) }),
            };
            return canvas;
        },
    };
    try {
        const atlas = buildWalkerAtlas();
        assert.equal(WALKER_KINDS.length, 7);
        const sprites = [
            ...WALKER_KINDS.flatMap((kind) => atlas.frames[kind]),
            atlas.noselessSnowman,
            atlas.tree,
        ] as unknown as FakeCanvas[];
        for (const sprite of sprites) {
            assert.equal(sprite.width, SPRITE_W);
            assert.equal(sprite.height, SPRITE_H);
            assert.ok(sprite.pixels.length > 20);
            for (const [x, y] of sprite.pixels) assert.ok(x < SPRITE_W && y < SPRITE_H, `пиксель ${x},${y}`);
        }
        for (const kind of WALKER_KINDS) {
            if (kind === 'snowman') continue; // снеговик скользит, ног у него нет
            const [a, b] = atlas.frames[kind] as unknown as FakeCanvas[];
            assert.notDeepEqual(a.pixels, b.pixels, `${kind}: кадры шага совпадают`);
        }
    } finally {
        globals.document = saved;
    }
});

test('человечек: не выходит за сцену, пока идёт, и в итоге уходит', () => {
    const lane: WalkerLane = { id: 'header', x0: 100, x1: 500, y: 80 };
    let seed = 7;
    const rng = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
    };
    const walker = createWalker('elf', lane, rng);
    let acted = false;
    for (let i = 0; i < 20_000 && walker.state !== 'gone'; i += 1) {
        stepWalker(walker, lane, 16, { activities: true, userIdle: false, rng });
        if (walker.state === 'act') acted = true;
        assert.ok(walker.x >= lane.x0 - 0.01 && walker.x + WALKER_SIZE <= lane.x1 + 0.01, `x=${walker.x}`);
        assert.ok(walker.alpha >= 0 && walker.alpha <= 1);
    }
    assert.equal(acted, true);
    assert.equal(walker.state, 'gone');
});

test('человечек: исчезает при выходе или когда сцена пропала', () => {
    const lane: WalkerLane = { id: 'nav', x0: 0, x1: 400, y: 700 };
    const walker = createWalker('cat', lane, () => 0.3);
    for (let i = 0; i < 30; i += 1) stepWalker(walker, lane, 16, { activities: false, userIdle: false });
    assert.equal(walker.alpha, 1);

    walker.hidden = true;
    for (let i = 0; i < 20; i += 1) stepWalker(walker, lane, 16, { activities: false, userIdle: false });
    assert.equal(walker.alpha, 0);

    walker.hidden = false;
    stepWalker(walker, null, 16, { activities: false, userIdle: false });
    assert.equal(walker.state, 'gone');
});

test('человечки обходят видимые панели, модалки, подсказки и кнопки навигации', () => {
    type FakeStyle = Pick<CSSStyleDeclaration, 'display' | 'visibility' | 'opacity'>;
    type FakeNode = HTMLElement & { mockStyle: FakeStyle };
    const makeNode = (rect: WalkerRect, mockStyle: FakeStyle): FakeNode =>
        ({
            mockStyle,
            getBoundingClientRect: () =>
                ({
                    ...rect,
                    width: rect.right - rect.left,
                    height: rect.bottom - rect.top,
                }) as DOMRect,
        }) as FakeNode;

    const visible = makeNode(
        { left: 20, top: 30, right: 120, bottom: 90 },
        { display: 'block', visibility: 'visible', opacity: '1' },
    );
    const hidden = makeNode(
        { left: 130, top: 30, right: 230, bottom: 90 },
        { display: 'none', visibility: 'visible', opacity: '1' },
    );
    const hiddenVisibility = makeNode(
        { left: 130, top: 100, right: 230, bottom: 160 },
        { display: 'block', visibility: 'hidden', opacity: '1' },
    );
    const transparent = makeNode(
        { left: 240, top: 30, right: 340, bottom: 90 },
        { display: 'block', visibility: 'visible', opacity: '0' },
    );
    const offscreen = makeNode(
        { left: 400, top: 30, right: 500, bottom: 90 },
        { display: 'block', visibility: 'visible', opacity: '1' },
    );
    let query = '';
    const root = {
        querySelectorAll(selector: string) {
            query = selector;
            return [visible, hidden, hiddenVisibility, transparent, offscreen];
        },
    } as unknown as ParentNode;
    const rects = collectProtectedRects(
        root,
        (element) => (element as FakeNode).mockStyle,
        { width: 390, height: 844 },
    );

    for (const selector of [
        '.media-details-drawer',
        '.r34-grid-inspector',
        '.fullscreen-info-drawer',
        '.suggestions-container',
        '.settings-modal',
        '#game-choice-modal',
        '#confirm-modal',
        '[role="dialog"]',
        '.mobile-bottom-nav button',
    ]) {
        assert.ok(query.includes(selector));
    }
    assert.deepEqual(rects, [{ left: 20, top: 30, right: 120, bottom: 90 }]);
    assert.equal(intersectsProtectedRect({ left: 110, top: 40, right: 130, bottom: 60 }, rects), true);
    assert.equal(intersectsProtectedRect({ left: 120, top: 40, right: 140, bottom: 60 }, rects), false);
});

test('мобильная сцена человечков заканчивается над кнопками навигации', () => {
    const globals = globalThis as { document?: unknown; window?: unknown };
    const savedDocument = globals.document;
    const savedWindow = globals.window;
    const nav = {
        getBoundingClientRect: () =>
            ({
                left: 0,
                top: 788,
                right: 390,
                bottom: 844,
                width: 390,
                height: 56,
            }) as DOMRect,
    };
    globals.document = {
        querySelector: (selector: string) => (selector === '.mobile-bottom-nav' ? nav : null),
    };
    globals.window = {
        innerWidth: 390,
        innerHeight: 844,
        getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1' }),
    };
    try {
        const lane = computeLanes(false).find((item) => item.id === 'nav');
        assert.ok(lane);
        assert.equal(lane.y, 787);
        assert.equal(
            intersectsProtectedRect(
                { left: 8, top: lane.y - 48, right: 8 + WALKER_SIZE, bottom: lane.y },
                [{ left: 0, top: 788, right: 64, bottom: 844 }],
            ),
            false,
        );
    } finally {
        globals.document = savedDocument;
        globals.window = savedWindow;
    }
});

test('лежащий снег: копится постепенно, быстрее в метель и не заходит на карточку', () => {
    assert.equal(advancePackDepth(0, 75_000, false), 0.5);
    assert.equal(advancePackDepth(0.9, 150_000, false), 1);
    assert.ok(advancePackDepth(0, 1000, true) > advancePackDepth(0, 1000, false));

    const points: Array<[number, number]> = [];
    const ctx = {
        fillStyle: '',
        beginPath() {},
        closePath() {},
        fill() {},
        moveTo(x: number, y: number) { points.push([x, y]); },
        lineTo(x: number, y: number) { points.push([x, y]); },
        quadraticCurveTo(cx: number, cy: number, x: number, y: number) { points.push([cx, cy], [x, y]); },
    } as unknown as CanvasRenderingContext2D;
    (globalThis as { window?: unknown }).window = { scrollY: 40 };
    try {
        const card = { x: 20, top: 240, width: 366 };
        drawSnowPack(ctx, [card], 0, 390, 844, false);
        assert.equal(points.length, 0);

        drawSnowPack(ctx, [card], 1, 390, 844, false);
        assert.ok(points.length > 20);
        const top = card.top - 40;
        for (const [x, y] of points) {
            assert.ok(x >= card.x && x <= card.x + card.width, `x=${x}`);
            // Не выше 14px над карточкой и не глубже 3px под её кромкой.
            assert.ok(y >= top - 14 && y <= top + 3, `y=${y}`);
        }
        assert.ok(Math.min(...points.map(([, y]) => y)) < top - 4);

        const again: Array<[number, number]> = points.splice(0);
        drawSnowPack(ctx, [card], 1, 390, 844, false);
        assert.deepEqual(points, again);
    } finally {
        delete (globalThis as { window?: unknown }).window;
    }
});
