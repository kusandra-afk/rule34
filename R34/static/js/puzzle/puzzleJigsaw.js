import { drawJigsawEdge } from './puzzleGeometry.js';

export function generateJigsawSeams(game) {
        game._prng = null;
        game.tileShapeCache.clear();
        game.correctTilePositionCache.clear();
        game.horizSeams = [];
        game.vertSeams = [];
        game.gridJunctions = [];
        for (let r = 0; r <= game.rows; r++) {
            game.gridJunctions[r] = [];
            for (let c = 0; c <= game.cols; c++) {
                game.gridJunctions[r][c] = { x: c / game.cols, y: r / game.rows };
            }
        }
        game.gridX = Array.from({ length: game.cols + 1 }, (_, i) => i / game.cols);
        game.gridY = Array.from({ length: game.rows + 1 }, (_, i) => i / game.rows);
        const maxDim = Math.max(game.cols, game.rows);
        const scale = maxDim >= 8 ? 0.82 : (maxDim >= 6 ? 0.90 : 1.0);
        for (let r = 0; r < game.rows - 1; r++) {
            game.horizSeams[r] = [];
            for (let c = 0; c < game.cols; c++) {
                const isWavy = game.getRandom() < 0.5;
                game.horizSeams[r][c] = {
                    dir: game.getRandom() < 0.5 ? 1 : -1,
                    shape: game.getRandom() < 0.5 ? 'classic' : 'wavy',
                    tabPos: 0.36 + game.getRandom() * 0.28,
                    tabSize: (0.16 + game.getRandom() * 0.06) * scale,
                    tabWidth: (0.16 + game.getRandom() * 0.06) * scale,
                    neckWidth: (0.07 + game.getRandom() * 0.03) * scale,
                    skew: (game.getRandom() - 0.5) * 0.18,
                    baseCurve: isWavy ? (game.getRandom() < 0.5 ? 1 : -1) * (0.12 + game.getRandom() * 0.08) : 0,
                    waveCurve: 0
                };
            }
        }
        for (let r = 0; r < game.rows; r++) {
            game.vertSeams[r] = [];
            for (let c = 0; c < game.cols - 1; c++) {
                const isWavy = game.getRandom() < 0.5;
                game.vertSeams[r][c] = {
                    dir: game.getRandom() < 0.5 ? 1 : -1,
                    shape: game.getRandom() < 0.5 ? 'classic' : 'wavy',
                    tabPos: 0.36 + game.getRandom() * 0.28,
                    tabSize: (0.16 + game.getRandom() * 0.06) * scale,
                    tabWidth: (0.16 + game.getRandom() * 0.06) * scale,
                    neckWidth: (0.07 + game.getRandom() * 0.03) * scale,
                    skew: (game.getRandom() - 0.5) * 0.18,
                    baseCurve: isWavy ? (game.getRandom() < 0.5 ? 1 : -1) * (0.12 + game.getRandom() * 0.08) : 0,
                    waveCurve: 0
                };
            }
        }
}

export function getJunction(game, r, c) {
        if (!game.gridJunctions || !game.gridJunctions[r] || !game.gridJunctions[r][c]) {
            return { x: c / game.cols, y: r / game.rows };
        }
        return game.gridJunctions[r][c];
}

export function getTileJigsawShape(game, r, c) {
        const cacheKey = `${game.cols}x${game.rows}:${game.shapeStyle}:${r}:${c}`;
        if (game.tileShapeCache.has(cacheKey)) return game.tileShapeCache.get(cacheKey);
        const P = 0.40;
        const F = 1.80;
        const cornerRadiusPx = 18;
        const typicalBoardPx = 400;
        const tileSizePx = typicalBoardPx / Math.max(game.cols, game.rows);
        const normalizedR = Math.min(0.3, cornerRadiusPx / tileSizePx);
        const baseR = normalizedR / F;
        const R_top_left = (r === 0 && c === 0) ? baseR : 0;
        const R_top_right = (r === 0 && c === game.cols - 1) ? baseR : 0;
        const R_bottom_right = (r === game.rows - 1 && c === game.cols - 1) ? baseR : 0;
        const R_bottom_left = (r === game.rows - 1 && c === 0) ? baseR : 0;
        const tl = game.getJunction(r, c);
        const tr = game.getJunction(r, c + 1);
        const br = game.getJunction(r + 1, c + 1);
        const bl = game.getJunction(r + 1, c);
        const xMin = Math.min(tl.x, bl.x);
        const xMax = Math.max(tr.x, br.x);
        const yMin = Math.min(tl.y, tr.y);
        const yMax = Math.max(bl.y, br.y);
        const tileW = Math.max(0.0001, xMax - xMin);
        const tileH = Math.max(0.0001, yMax - yMin);
        const boardRatio = (game.cols && game.rows) ? (game.cols / game.rows) : (game.aspectRatio || 1.0);
        const physW = boardRatio * tileW;
        const physH = tileH;
        const x_tl = (P + (tl.x - xMin) / tileW) / F;
        const y_tl = (P + (tl.y - yMin) / tileH) / F;
        const x_tr = (P + (tr.x - xMin) / tileW) / F;
        const y_tr = (P + (tr.y - yMin) / tileH) / F;
        const x_br = (P + (br.x - xMin) / tileW) / F;
        const y_br = (P + (br.y - yMin) / tileH) / F;
        const x_bl = (P + (bl.x - xMin) / tileW) / F;
        const y_bl = (P + (bl.y - yMin) / tileH) / F;
        let pathStr = `M ${(x_tl + R_top_left).toFixed(5)} ${y_tl.toFixed(5)}`;
        if (r === 0) { pathStr += ` L ${(x_tr - R_top_right).toFixed(5)} ${y_tr.toFixed(5)}`; }
        else { const seam = game.horizSeams[r - 1] ? game.horizSeams[r - 1][c] : null; pathStr += drawJigsawEdge(x_tl, y_tl, x_tr, y_tr, false, seam, physW, physH); }
        if (R_top_right > 0) { pathStr += ` Q ${x_tr.toFixed(5)} ${y_tr.toFixed(5)} ${x_tr.toFixed(5)} ${(y_tr + R_top_right).toFixed(5)}`; }
        if (c === game.cols - 1) { pathStr += ` L ${x_tr.toFixed(5)} ${(y_br - R_bottom_right).toFixed(5)}`; }
        else { const seam = game.vertSeams[r] ? game.vertSeams[r][c] : null; pathStr += drawJigsawEdge(x_tr, y_tr, x_br, y_br, false, seam, physW, physH); }
        if (R_bottom_right > 0) { pathStr += ` Q ${x_br.toFixed(5)} ${y_br.toFixed(5)} ${(x_br - R_bottom_right).toFixed(5)} ${y_br.toFixed(5)}`; }
        if (r === game.rows - 1) { pathStr += ` L ${(x_bl + R_bottom_left).toFixed(5)} ${y_bl.toFixed(5)}`; }
        else { const seam = game.horizSeams[r] ? game.horizSeams[r][c] : null; pathStr += drawJigsawEdge(x_br, y_br, x_bl, y_bl, true, seam, physW, physH); }
        if (R_bottom_left > 0) { pathStr += ` Q ${x_bl.toFixed(5)} ${y_bl.toFixed(5)} ${x_bl.toFixed(5)} ${(y_bl - R_bottom_left).toFixed(5)}`; }
        if (c === 0) { pathStr += ` L ${x_tl.toFixed(5)} ${(y_tl + R_top_left).toFixed(5)}`; }
        else { const seam = game.vertSeams[r] ? game.vertSeams[r][c - 1] : null; pathStr += drawJigsawEdge(x_bl, y_bl, x_tl, y_tl, true, seam, physW, physH); }
        if (R_top_left > 0) { pathStr += ` Q ${x_tl.toFixed(5)} ${y_tl.toFixed(5)} ${(x_tl + R_top_left).toFixed(5)} ${y_tl.toFixed(5)}`; }
        pathStr += ' Z';
        const result = { pathStr, xMin, yMin, tileW, tileH, tl, tr, br, bl, P, F };
        game.tileShapeCache.set(cacheKey, result);
        return result;
}
