// ============================================================
// Offscreen Canvas / ImageBitmap Sprite Cache for Puzzle Tiles
// Cuts static-image tiles once with a baked 3D bevel along the
// existing jigsaw contour. Falls back to null for GIFs or CORS-
// tainted sources so renderBoard can keep SVG clipPath fallback.
// ============================================================

export interface TileShapeData {
    pathStr: string;
    xMin: number;
    yMin: number;
    tileW: number;
    tileH: number;
    P: number;
    F: number;
}

export interface PuzzleTileRef {
    id: number;
    correctRow: number;
    correctCol: number;
    currentPos: number;
    groupId: number;
    boardX: number;
    boardY: number;
}

export interface PuzzleSpriteHost {
    isGif?: boolean;
    cols?: number;
    rows?: number;
    aspectRatio?: number;
    tiles?: PuzzleTileRef[];
    board?: HTMLElement | null;
    boardContainer?: HTMLElement | null;
    tileSprites?: Map<number, HTMLCanvasElement>;
    _spriteObjectUrls?: string[];
    _spriteSourceUrl?: string;
    _spriteBitmap?: ImageBitmap | null;
    getTileJigsawShape: (r: number, c: number) => TileShapeData;
}

export interface SpriteBuildResult {
    sprites: Map<number, HTMLCanvasElement>;
    sourceUrl: string;
    bitmap: ImageBitmap | null;
    isPerfMode: boolean;
}

type DecodedSource = {
    image: CanvasImageSource;
    width: number;
    height: number;
    bitmap: ImageBitmap | null;
};

const MAX_TILE_DIM_PX = 512;
const MIN_TILE_DIM_PX = 48;
const MAX_TOTAL_SPRITE_PIXELS = 18_000_000;

function canUseCanvasSprites(game: PuzzleSpriteHost | null | undefined): boolean {
    if (!game || game.isGif) return false;
    if (typeof document === 'undefined' || typeof Path2D === 'undefined') return false;
    const probe = document.createElement('canvas');
    return typeof probe.getContext === 'function' && Boolean(probe.getContext('2d'));
}

function isSameOriginOrLocalUrl(url: string): boolean {
    if (!url) return false;
    if (url.startsWith('blob:') || url.startsWith('data:') || url.startsWith('/')) return true;
    try {
        const parsed = new URL(url, window.location.href);
        return parsed.origin === window.location.origin;
    } catch {
        return false;
    }
}

async function decodeImageSource(url: string): Promise<DecodedSource | null> {
    if (!url) return null;

    if (typeof createImageBitmap === 'function' && isSameOriginOrLocalUrl(url)) {
        try {
            const resp = await fetch(url);
            if (resp.ok) {
                const blob = await resp.blob();
                if (/gif/i.test(blob.type || '')) return null;
                const bitmap = await createImageBitmap(blob);
                if (bitmap.width > 0 && bitmap.height > 0) {
                    return { image: bitmap, width: bitmap.width, height: bitmap.height, bitmap };
                }
                bitmap.close();
            }
        } catch {
            // Fall through to HTMLImageElement loader
        }
    }

    return new Promise<DecodedSource | null>((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        if (!url.startsWith('blob:') && !url.startsWith('data:')) {
            img.crossOrigin = 'anonymous';
        }
        img.onload = () => {
            if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                resolve({ image: img, width: img.naturalWidth, height: img.naturalHeight, bitmap: null });
            } else {
                resolve(null);
            }
        };
        img.onerror = () => resolve(null);
        img.src = url;
    });
}

function computeSpriteScaleFactor(
    game: PuzzleSpriteHost,
    bWidth: number,
    bHeight: number,
    dpr: number
): number {
    const tiles = game.tiles || [];
    let totalPixels = 0;
    for (let i = 0; i < tiles.length; i++) {
        const tile = tiles[i];
        const shape: TileShapeData = game.getTileJigsawShape(tile.correctRow, tile.correctCol);
        const w = Math.min(MAX_TILE_DIM_PX, Math.max(MIN_TILE_DIM_PX, Math.round(bWidth * shape.tileW * shape.F * dpr)));
        const h = Math.min(MAX_TILE_DIM_PX, Math.max(MIN_TILE_DIM_PX, Math.round(bHeight * shape.tileH * shape.F * dpr)));
        totalPixels += w * h;
    }
    if (totalPixels <= MAX_TOTAL_SPRITE_PIXELS || totalPixels <= 0) return 1;
    return Math.sqrt(MAX_TOTAL_SPRITE_PIXELS / totalPixels);
}

function buildScaledPath(normPath: Path2D, canvasW: number, canvasH: number): Path2D | null {
    if (typeof DOMMatrix === 'undefined' || typeof normPath.addPath !== 'function') return null;
    try {
        const scaled = new Path2D();
        const matrix = new DOMMatrix().scale(canvasW, canvasH);
        scaled.addPath(normPath, matrix);
        return scaled;
    } catch {
        return null;
    }
}

const cssPolygonCache = new Map<string, string>();

function sampleCubic(
    x0: number, y0: number,
    x1: number, y1: number,
    x2: number, y2: number,
    x3: number, y3: number,
    t: number
): [number, number] {
    const mt = 1 - t;
    const mt2 = mt * mt;
    const t2 = t * t;
    return [
        mt2 * mt * x0 + 3 * mt2 * t * x1 + 3 * mt * t2 * x2 + t2 * t * x3,
        mt2 * mt * y0 + 3 * mt2 * t * y1 + 3 * mt * t2 * y2 + t2 * t * y3,
    ];
}

function sampleQuad(
    x0: number, y0: number,
    x1: number, y1: number,
    x2: number, y2: number,
    t: number
): [number, number] {
    const mt = 1 - t;
    return [
        mt * mt * x0 + 2 * mt * t * x1 + t * t * x2,
        mt * mt * y0 + 2 * mt * t * y1 + t * t * y2,
    ];
}

/**
 * Converts normalized 0..1 SVG tile path (M/L/C/Q/Z) into a CSS clip-path polygon()
 * so pointer/touch hit-testing follows the exact jigsaw contour with zero SVG defs.
 */
export function pathStrToCssPolygon(pathStr: string): string {
    const cached = cssPolygonCache.get(pathStr);
    if (cached) return cached;

    const tokens = pathStr.match(/[MLCQZmlcqz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g);
    if (!tokens || tokens.length === 0) return '';

    const pts: string[] = [];
    const pushPt = (x: number, y: number) => {
        const px = Math.max(0, Math.min(100, x * 100)).toFixed(2);
        const py = Math.max(0, Math.min(100, y * 100)).toFixed(2);
        const entry = `${px}% ${py}%`;
        if (pts[pts.length - 1] !== entry) pts.push(entry);
    };

    let i = 0;
    let cmd = '';
    let cx = 0;
    let cy = 0;
    while (i < tokens.length) {
        const tok = tokens[i];
        if (/^[MLCQZmlcqz]$/.test(tok)) {
            cmd = tok.toUpperCase();
            i++;
            if (cmd === 'Z') continue;
        }
        if (cmd === 'M' || cmd === 'L') {
            const x = parseFloat(tokens[i++]);
            const y = parseFloat(tokens[i++]);
            if (Number.isFinite(x) && Number.isFinite(y)) {
                pushPt(x, y);
                cx = x;
                cy = y;
            }
            if (cmd === 'M') cmd = 'L';
        } else if (cmd === 'C') {
            const x1 = parseFloat(tokens[i++]);
            const y1 = parseFloat(tokens[i++]);
            const x2 = parseFloat(tokens[i++]);
            const y2 = parseFloat(tokens[i++]);
            const x3 = parseFloat(tokens[i++]);
            const y3 = parseFloat(tokens[i++]);
            if ([x1, y1, x2, y2, x3, y3].every(Number.isFinite)) {
                const steps = 6;
                for (let s = 1; s <= steps; s++) {
                    const [px, py] = sampleCubic(cx, cy, x1, y1, x2, y2, x3, y3, s / steps);
                    pushPt(px, py);
                }
                cx = x3;
                cy = y3;
            }
        } else if (cmd === 'Q') {
            const x1 = parseFloat(tokens[i++]);
            const y1 = parseFloat(tokens[i++]);
            const x2 = parseFloat(tokens[i++]);
            const y2 = parseFloat(tokens[i++]);
            if ([x1, y1, x2, y2].every(Number.isFinite)) {
                const steps = 4;
                for (let s = 1; s <= steps; s++) {
                    const [px, py] = sampleQuad(cx, cy, x1, y1, x2, y2, s / steps);
                    pushPt(px, py);
                }
                cx = x2;
                cy = y2;
            }
        } else {
            i++;
        }
    }

    if (pts.length < 3) return '';
    const poly = `polygon(${pts.join(', ')})`;
    if (cssPolygonCache.size > 600) cssPolygonCache.clear();
    cssPolygonCache.set(pathStr, poly);
    return poly;
}

function drawTileSprite(
    source: CanvasImageSource,
    shape: TileShapeData,
    canvasW: number,
    canvasH: number,
    options: { isPerfMode: boolean; maxDim: number; drawSource: boolean }
): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return canvas;

    const normPath = new Path2D(shape.pathStr);
    const boardWRel = 1 / (shape.tileW * shape.F);
    const boardHRel = 1 / (shape.tileH * shape.F);
    const leftRel = (shape.P - shape.xMin / shape.tileW) / shape.F;
    const topRel = (shape.P - shape.yMin / shape.tileH) / shape.F;

    ctx.save();
    ctx.scale(canvasW, canvasH);
    ctx.clip(normPath);
    if (options.drawSource) {
        ctx.drawImage(source, leftRel, topRel, boardWRel, boardHRel);
    }
    ctx.restore();

    const scaledPath = buildScaledPath(normPath, canvasW, canvasH);
    if (scaledPath) {
        ctx.save();
        ctx.clip(scaledPath);
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        const minSide = Math.min(canvasW, canvasH);
        const rimPx = Math.max(0.75, Math.min(1.4, minSide * 0.012));

        if (!options.isPerfMode) {
            // Subtle hairline inner rim so the artwork remains completely unobstructed
            ctx.save();
            ctx.translate(0.5, 0.5);
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
            ctx.lineWidth = rimPx;
            ctx.stroke(scaledPath);
            ctx.restore();

            ctx.save();
            ctx.translate(-0.5, -0.5);
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
            ctx.lineWidth = rimPx;
            ctx.stroke(scaledPath);
            ctx.restore();
        }

        // Delicate crisp outer contour for edge clarity
        ctx.strokeStyle = options.isPerfMode ? 'rgba(0, 0, 0, 0.34)' : 'rgba(0, 0, 0, 0.38)';
        ctx.lineWidth = Math.max(0.7, Math.min(1.25, minSide * 0.01));
        ctx.stroke(scaledPath);
        ctx.restore();
    } else {
        // Fallback for older WebViews without DOMMatrix/Path2D.addPath
        ctx.save();
        ctx.scale(canvasW, canvasH);
        ctx.clip(normPath);
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        const pxScale = Math.max(canvasW, canvasH) || 1;
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.38)';
        ctx.lineWidth = 1.1 / pxScale;
        ctx.stroke(normPath);
        ctx.restore();
    }

    return canvas;
}

export async function buildPuzzleSpriteCache(
    game: PuzzleSpriteHost,
    url: string,
    isPerfMode: boolean
): Promise<SpriteBuildResult | null> {
    if (!canUseCanvasSprites(game) || !url || !Array.isArray(game.tiles) || game.tiles.length === 0) {
        return null;
    }

    const decoded = await decodeImageSource(url);
    if (!decoded) return null;

    // Verify source is readable (not CORS-tainted) before slicing all pieces
    try {
        const taintProbe = document.createElement('canvas');
        taintProbe.width = 1;
        taintProbe.height = 1;
        const pCtx = taintProbe.getContext('2d');
        if (!pCtx) {
            if (decoded.bitmap) decoded.bitmap.close();
            return null;
        }
        pCtx.drawImage(decoded.image, 0, 0, 1, 1);
        pCtx.getImageData(0, 0, 1, 1);
    } catch {
        if (decoded.bitmap) decoded.bitmap.close();
        return null;
    }

    const bWidth = Math.max(240, game.board?.clientWidth || game.boardContainer?.clientWidth || 480);
    const boardRatio = (game.cols && game.rows) ? (game.cols / game.rows) : (game.aspectRatio || 1.0);
    const bHeight = Math.max(240, game.board?.clientHeight || Math.round(bWidth / boardRatio) || 480);
    const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    const budgetScale = computeSpriteScaleFactor(game, bWidth, bHeight, dpr);
    const maxDim = Math.max(game.cols || 1, game.rows || 1);

    const sprites = new Map<number, HTMLCanvasElement>();
    for (let i = 0; i < game.tiles.length; i++) {
        const tile = game.tiles[i];
        const shape: TileShapeData = game.getTileJigsawShape(tile.correctRow, tile.correctCol);
        const rawW = Math.round(bWidth * shape.tileW * shape.F * dpr * budgetScale);
        const rawH = Math.round(bHeight * shape.tileH * shape.F * dpr * budgetScale);
        const canvasW = Math.min(MAX_TILE_DIM_PX, Math.max(MIN_TILE_DIM_PX, rawW));
        const canvasH = Math.min(MAX_TILE_DIM_PX, Math.max(MIN_TILE_DIM_PX, rawH));
        const sprite = drawTileSprite(decoded.image, shape, canvasW, canvasH, {
            isPerfMode,
            maxDim,
            drawSource: true,
        });
        sprites.set(tile.id, sprite);
    }

    if (decoded.bitmap && typeof decoded.bitmap.close === 'function') {
        try {
            decoded.bitmap.close();
        } catch {
            // ignore
        }
    }

    return {
        sprites,
        sourceUrl: url,
        bitmap: null,
        isPerfMode,
    };
}

export function disposePuzzleSpriteCache(game: PuzzleSpriteHost): void {
    if (game._spriteBitmap && typeof game._spriteBitmap.close === 'function') {
        try {
            game._spriteBitmap.close();
        } catch {
            // ignore
        }
    }
    game._spriteBitmap = null;
    if (game.tileSprites && typeof game.tileSprites.clear === 'function') {
        game.tileSprites.clear();
    }
    if (game._spriteObjectUrls && typeof URL.revokeObjectURL === 'function') {
        game._spriteObjectUrls.forEach((url) => URL.revokeObjectURL(url));
    }
    game._spriteObjectUrls = [];
    game._spriteSourceUrl = '';
}

export function cloneTileVisualForDrag(sourceEl: HTMLElement, game: PuzzleSpriteHost, tileId: number): HTMLElement {
    const clone = sourceEl.cloneNode(true) as HTMLElement;
    if (game.tileSprites && game.tileSprites.has(tileId)) {
        const srcCanvas = game.tileSprites.get(tileId);
        const dstCanvas = clone.querySelector('canvas.puzzle-tile-sprite') as HTMLCanvasElement | null;
        if (srcCanvas && dstCanvas) {
            dstCanvas.width = srcCanvas.width;
            dstCanvas.height = srcCanvas.height;
            const ctx = dstCanvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
                ctx.drawImage(srcCanvas, 0, 0);
            }
        }
    }
    return clone;
}
