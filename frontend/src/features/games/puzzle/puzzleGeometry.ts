// ============================================================
// Jigsaw Geometry & Tab/Blank Edge Generators
// ============================================================

export interface JigsawSeam {
    dir?: number;
    shape?: string;
    tabPos?: number;
    tabSize?: number;
    tabWidth?: number;
    neckWidth?: number;
    skew?: number;
    baseCurve?: number;
    waveCurve?: number;
}

interface NormalizedBezier {
    sT: number;
    sN: number;
    c1T: number;
    c1N: number;
    c2T: number;
    c2N: number;
    eT: number;
    eN: number;
}

const seamTemplateCache = new WeakMap<JigsawSeam, NormalizedBezier[]>();

function getSeamBaselineN(t: number, baseCurve: number): number {
    return baseCurve ? baseCurve * Math.sin(t * Math.PI) : 0;
}

function getNormalizedJigsawSegments(seam: JigsawSeam): NormalizedBezier[] {
    const cached = seamTemplateCache.get(seam);
    if (cached) return cached;

    const pos = seam.tabPos || 0.5;
    const size = seam.tabSize || 0.18;
    const rawWidth = seam.tabWidth || 0.18;
    const rawNeck = seam.neckWidth || 0.085;
    const width = Math.max(0.14, Math.min(0.28, rawWidth));
    const neck = Math.max(0.06, Math.min(width * 0.45, rawNeck));
    const h = size * (seam.dir || 1);
    const baseCurve = seam.baseCurve || 0;
    const segs: NormalizedBezier[] = [];

    const makeSeg = (sT: number, sNTab: number, c1T: number, c1NTab: number, c2T: number, c2NTab: number, eT: number, eNTab: number): NormalizedBezier => ({
        sT,
        sN: getSeamBaselineN(sT, baseCurve) + sNTab,
        c1T,
        c1N: getSeamBaselineN(c1T, baseCurve) + c1NTab,
        c2T,
        c2N: getSeamBaselineN(c2T, baseCurve) + c2NTab,
        eT,
        eN: getSeamBaselineN(eT, baseCurve) + eNTab
    });

    const curve = (
        sT: number, sN: number,
        eT: number, eN: number,
        cp1N: (sn: number, en: number) => number,
        cp2N: (sn: number, en: number) => number
    ): NormalizedBezier => {
        const c1T = sT + (eT - sT) * 0.3;
        const c2T = sT + (eT - sT) * 0.7;
        return makeSeg(sT, sN, c1T, cp1N(sN, eN), c2T, cp2N(sN, eN), eT, eN);
    };

    if (seam.shape === 'wavy') {
        const wBase = width * 0.8;
        const wNeck = neck * 0.45;
        const wBulb = width * 0.5;
        const p1T = pos - wBase;
        const pDip1T = pos - (wBase + wNeck) * 0.5;
        const p2T = pos - wNeck;
        const p3T = pos - wBulb;
        const p4T = pos + wBulb;
        const p5T = pos + wNeck;
        const pDip2T = pos + (wBase + wNeck) * 0.5;
        const p6T = pos + wBase;
        const nDip = -h * 0.15;
        const nNeck = h * 0.35;
        const nBulb = h * 0.95;

        segs.push(makeSeg(0, 0, p1T * 0.33, 0, p1T * 0.66, 0, p1T, 0));
        segs.push(curve(p1T, 0, pDip1T, nDip, (sn) => sn, (_sn, en) => en));
        segs.push(curve(pDip1T, nDip, p2T, nNeck, (sn) => sn, (_sn, en) => en - h * 0.1));
        segs.push(curve(p2T, nNeck, p3T, nBulb, (sn) => sn + h * 0.3, (_sn, en) => en - h * 0.1));
        segs.push(makeSeg(
            p3T, nBulb,
            p3T + (p4T - p3T) * 0.1, nBulb + h * 0.25,
            p4T - (p4T - p3T) * 0.1, nBulb + h * 0.25,
            p4T, nBulb
        ));
        segs.push(curve(p4T, nBulb, p5T, nNeck, (sn) => sn - h * 0.1, (_sn, en) => en + h * 0.3));
        segs.push(curve(p5T, nNeck, pDip2T, nDip, (sn) => sn - h * 0.1, (_sn, en) => en));
        segs.push(curve(pDip2T, nDip, p6T, 0, (sn) => sn, (_sn, en) => en));
        const tSpan = 1 - p6T;
        segs.push(makeSeg(p6T, 0, p6T + tSpan * 0.33, 0, p6T + tSpan * 0.66, 0, 1, 0));
    } else {
        const wBase = width * 0.5;
        const wNeck = neck * 0.5;
        const wBulb = width * 0.4;
        const p1T = pos - wBase;
        const p2T = pos - wNeck;
        const p3T = pos - wBulb;
        const p4T = pos + wBulb;
        const p5T = pos + wNeck;
        const p6T = pos + wBase;
        const nNeck = h * 0.3;
        const nBulb = h * 0.9;

        segs.push(makeSeg(0, 0, p1T * 0.33, 0, p1T * 0.66, 0, p1T, 0));
        segs.push(curve(p1T, 0, p2T, nNeck, (sn) => sn, (_sn, en) => en - h * 0.1));
        segs.push(curve(p2T, nNeck, p3T, nBulb, (sn) => sn + h * 0.3, (_sn, en) => en - h * 0.1));
        segs.push(makeSeg(
            p3T, nBulb,
            p3T + (p4T - p3T) * 0.1, nBulb + h * 0.25,
            p4T - (p4T - p3T) * 0.1, nBulb + h * 0.25,
            p4T, nBulb
        ));
        segs.push(curve(p4T, nBulb, p5T, nNeck, (sn) => sn - h * 0.1, (_sn, en) => en + h * 0.3));
        segs.push(curve(p5T, nNeck, p6T, 0, (sn) => sn - h * 0.1, (_sn, en) => en));
        const tSpan = 1 - p6T;
        segs.push(makeSeg(p6T, 0, p6T + tSpan * 0.33, 0, p6T + tSpan * 0.66, 0, 1, 0));
    }

    seamTemplateCache.set(seam, segs);
    return segs;
}

export function drawJigsawEdge(x1: number, y1: number, x2: number, y2: number, isReverse: boolean, seam: JigsawSeam | null | undefined, W?: number, H?: number): string {
    if (!seam || !seam.shape) {
        return `L ${x2.toFixed(4)} ${y2.toFixed(4)}`;
    }
    const L = Math.hypot(x2 - x1, y2 - y1);
    if (L < 0.0001) return `L ${x2.toFixed(4)} ${y2.toFixed(4)}`;

    const ox = isReverse ? x2 : x1;
    const oy = isReverse ? y2 : y1;
    const ex = isReverse ? x1 : x2;
    const ey = isReverse ? y1 : y2;
    const vx = ex - ox;
    const vy = ey - oy;

    let nx: number;
    let ny: number;
    if (!W || !H) {
        const edgeLen = Math.hypot(vx, vy);
        if (edgeLen < 0.0001) return `L ${x2.toFixed(4)} ${y2.toFixed(4)}`;
        nx = -vy;
        ny = vx;
    } else {
        nx = -vy * (H / W);
        ny = vx * (W / H);
    }

    const segs = getNormalizedJigsawSegments(seam);
    let str = '';
    if (!isReverse) {
        for (let i = 0; i < segs.length; i++) {
            const seg = segs[i];
            const c1x = ox + seg.c1T * vx + seg.c1N * nx;
            const c1y = oy + seg.c1T * vy + seg.c1N * ny;
            const c2x = ox + seg.c2T * vx + seg.c2N * nx;
            const c2y = oy + seg.c2T * vy + seg.c2N * ny;
            const px = ox + seg.eT * vx + seg.eN * nx;
            const py = oy + seg.eT * vy + seg.eN * ny;
            str += ` C ${c1x.toFixed(4)} ${c1y.toFixed(4)}, ${c2x.toFixed(4)} ${c2y.toFixed(4)}, ${px.toFixed(4)} ${py.toFixed(4)}`;
        }
    } else {
        for (let i = segs.length - 1; i >= 0; i--) {
            const seg = segs[i];
            const c2x = ox + seg.c2T * vx + seg.c2N * nx;
            const c2y = oy + seg.c2T * vy + seg.c2N * ny;
            const c1x = ox + seg.c1T * vx + seg.c1N * nx;
            const c1y = oy + seg.c1T * vy + seg.c1N * ny;
            const px = ox + seg.sT * vx + seg.sN * nx;
            const py = oy + seg.sT * vy + seg.sN * ny;
            str += ` C ${c2x.toFixed(4)} ${c2y.toFixed(4)}, ${c1x.toFixed(4)} ${c1y.toFixed(4)}, ${px.toFixed(4)} ${py.toFixed(4)}`;
        }
    }
    return str;
}
