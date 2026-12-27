/**
 * Лежащий снег: шапки на верхней кромке карточек и сугроб у нижнего края окна.
 * Рисуется на canvas снега (z-index: -1), то есть ПОД карточками: снег виден
 * только в промежутке над карточкой и на само изображение попасть не может.
 */
const PACK_MAX_HEIGHT = 12;
const PACK_FILL_MS = 150_000;
const PACK_BLIZZARD_BOOST = 8;
const PACK_STEP = 14;
const PACK_INSET = 12;
const GROUND_MAX_HEIGHT = 18;
const CARD_SELECTOR = '.media-container';

export interface PackRect {
    x: number;
    /** Верх карточки в координатах документа. */
    top: number;
    width: number;
}

/** Доля накопленного снега 0..1 после очередного кадра. */
export function advancePackDepth(depth: number, dtMs: number, blizzard: boolean): number {
    const gain = (dtMs / PACK_FILL_MS) * (blizzard ? PACK_BLIZZARD_BOOST : 1);
    return Math.min(1, Math.max(0, depth + gain));
}

/** Стабильный псевдослучайный коэффициент 0..1 для бугорка сугроба. */
function packNoise(seed: number, index: number): number {
    const value = Math.sin(seed * 12.9898 + index * 78.233) * 43758.5453;
    return value - Math.floor(value);
}

/** Высота бугорка в пикселях: к краям карточки сугроб сходит на нет. */
function packBumpHeight(depth: number, seed: number, index: number, count: number): number {
    if (count <= 1 || index === 0 || index === count - 1) return 0;
    const taper = Math.sqrt(Math.sin((Math.PI * index) / (count - 1)));
    return depth * PACK_MAX_HEIGHT * (0.45 + 0.55 * packNoise(seed, index)) * taper;
}

export function collectPackRects(): PackRect[] {
    const rects: PackRect[] = [];
    const scrollY = window.scrollY;
    const limit = window.innerHeight + 40;
    document.querySelectorAll<HTMLElement>(CARD_SELECTOR).forEach((card) => {
        const rect = card.getBoundingClientRect();
        if (rect.width < 80 || rect.bottom < -40 || rect.top > limit) return;
        rects.push({ x: rect.left, top: rect.top + scrollY, width: rect.width });
    });
    return rects;
}

function fillMound(ctx: CanvasRenderingContext2D, x0: number, x1: number, base: number, heights: number[]): void {
    const last = heights.length - 1;
    const step = (x1 - x0) / last;
    ctx.beginPath();
    ctx.moveTo(x0, base);
    for (let i = 1; i < last; i += 1) {
        const prevX = x0 + step * (i - 1);
        const x = x0 + step * i;
        ctx.quadraticCurveTo(prevX, base - heights[i - 1], (prevX + x) / 2, base - (heights[i - 1] + heights[i]) / 2);
    }
    ctx.quadraticCurveTo(x0 + step * (last - 1), base - heights[last - 1], x1, base - heights[last]);
    ctx.lineTo(x1, base);
    ctx.closePath();
    ctx.fill();
}

function makeSnowGradient(
    ctx: CanvasRenderingContext2D,
    topY: number,
    bottomY: number,
    topColor: string,
    bottomColor: string,
): string | CanvasGradient {
    if (typeof ctx.createLinearGradient !== 'function' || bottomY <= topY) return topColor;
    const grad = ctx.createLinearGradient(0, topY, 0, bottomY);
    grad.addColorStop(0, topColor);
    grad.addColorStop(1, bottomColor);
    return grad;
}

function drawGlints(
    ctx: CanvasRenderingContext2D,
    x0: number,
    x1: number,
    base: number,
    heights: readonly number[],
    seed: number,
    depth: number,
): void {
    if (depth < 0.4 || typeof ctx.fillRect !== 'function') return;
    const step = (x1 - x0) / (heights.length - 1);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    for (let i = 1; i < heights.length - 1; i += 1) {
        if (heights[i] < 4 || packNoise(seed + 19, i) < 0.78) continue;
        const gx = x0 + step * i;
        const gy = base - heights[i] + 1.5;
        ctx.fillRect(Math.round(gx), Math.round(gy), 2, 2);
    }
}

export function drawSnowPack(
    ctx: CanvasRenderingContext2D,
    rects: readonly PackRect[],
    depth: number,
    width: number,
    height: number,
    ground: boolean,
): void {
    if (depth <= 0.02) return;
    const scrollY = window.scrollY;
    for (const rect of rects) {
        const y = rect.top - scrollY;
        if (y < -4 || y > height + PACK_MAX_HEIGHT) continue;
        const x0 = rect.x + PACK_INSET;
        const x1 = rect.x + rect.width - PACK_INSET;
        if (x1 <= x0 + 8) continue;
        const count = Math.max(3, Math.round((x1 - x0) / PACK_STEP) + 1);
        const seed = Math.round(rect.top) + Math.round(rect.x) * 0.37;
        const heights: number[] = [];
        let maxH = 0;
        for (let i = 0; i < count; i += 1) {
            const h = packBumpHeight(depth, seed, i, count);
            heights.push(h);
            if (h > maxH) maxH = h;
        }
        const base = y + 3;
        // 1. Тонкая ледяная кайма строго пропорциональна высоте и сходит в 0 по краям.
        ctx.fillStyle = 'rgba(168, 218, 255, 0.58)';
        fillMound(ctx, x0, x1, base, heights.map((h) => Math.min(PACK_MAX_HEIGHT, h * 1.08)));
        // 2. Основной снежный пласт с мягким зимним градиентом.
        ctx.fillStyle = makeSnowGradient(ctx, base - maxH, base, '#ffffff', '#d8ecff');
        fillMound(ctx, x0, x1, base, heights);
        // 3. Яркий внутренний гребень — мягкий объём без расслоения.
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        fillMound(ctx, x0, x1, base, heights.map((h) => h * 0.56));
        drawGlints(ctx, x0, x1, base, heights, seed, depth);
    }
    if (!ground) return;
    // Двухслойные сугробы у нижнего края окна.
    const backCount = Math.max(5, Math.round(width / 72) + 1);
    const backHeights: number[] = [];
    for (let i = 0; i < backCount; i += 1) {
        backHeights.push(depth * (GROUND_MAX_HEIGHT + 5) * (0.48 + 0.52 * packNoise(13, i)));
    }
    ctx.fillStyle = makeSnowGradient(ctx, height - GROUND_MAX_HEIGHT - 5, height, 'rgba(168, 216, 255, 0.42)', 'rgba(122, 174, 216, 0.55)');
    fillMound(ctx, -14, width + 14, height + 2, backHeights);

    const frontCount = Math.max(5, Math.round(width / 56) + 1);
    const frontHeights: number[] = [];
    for (let i = 0; i < frontCount; i += 1) {
        frontHeights.push(depth * GROUND_MAX_HEIGHT * (0.5 + 0.5 * packNoise(7, i)));
    }
    ctx.fillStyle = makeSnowGradient(ctx, height - GROUND_MAX_HEIGHT, height, 'rgba(248, 252, 255, 0.9)', 'rgba(216, 236, 255, 0.85)');
    fillMound(ctx, -10, width + 10, height + 2, frontHeights);
    drawGlints(ctx, -10, width + 10, height + 2, frontHeights, 29, depth);
}
