export function isGifUrl(url: unknown): boolean {
    return Boolean(url && /\.gif(\?|$)/i.test(String(url)));
}

export function isGifPost(post: any): boolean {
    if (!post) return false;
    const fileUrl = String(post.file_url || '');
    const sampleUrl = String(post.sample_url || '');
    return isGifUrl(fileUrl) || isGifUrl(sampleUrl);
}

export function resolvePostImageUrl(game: any, post: any): string {
    if (!post) return '';
    if (isGifPost(post)) {
        if (isGifUrl(post.file_url)) return post.file_url;
        if (isGifUrl(post.sample_url)) return post.sample_url;
        return post.file_url || post.sample_url || post.preview_url || '';
    }
    const isSaveData = localStorage.getItem('r34_save_data') === 'true';
    const useLightSource = game.lowPowerMode || game.puzzlePerfMode || game.reducedMotion;
    if (useLightSource) {
        return post.sample_url || post.file_url || post.preview_url || '';
    }
    return isSaveData
        ? (post.preview_url || post.sample_url || post.file_url || '')
        : (post.sample_url || post.file_url || post.preview_url || '');
}

// Пропорции поля всегда повторяют пропорции картинки. Ограничение
// соотношения сторон действует только пока длинные изображения запрещены.
export function clampAspect(_game: any, ratio: number): number {
    if (!(ratio > 0)) return 1.0;
    const allowLong = localStorage.getItem('r34_puzzle_allow_long_images') === 'true';
    return allowLong
        ? ratio
        : Math.max(0.35, Math.min(1.8, ratio));
}

export function calculatePuzzleGrid(target: number, ratio: number): { cols: number; rows: number } {
    const allowLong = localStorage.getItem('r34_puzzle_allow_long_images') === 'true';

    if (allowLong && (ratio < 0.5 || ratio > 2.0)) {
        let cols: number;
        let rows: number;
        if (ratio < 1.0) {
            cols = Math.max(5, Math.round(Math.sqrt(target * ratio)));
            rows = Math.max(5, Math.round(cols / ratio));
        } else {
            rows = Math.max(5, Math.round(Math.sqrt(target / ratio)));
            cols = Math.max(5, Math.round(rows * ratio));
        }
        return { cols, rows };
    }

    const maxDim = 25;
    const targetSide = Math.sqrt(target);
    const minDim = Math.max(3, Math.round(targetSide * 0.35));

    let bestCols = 0;
    let bestRows = 0;
    let bestScore = Infinity;

    for (let c = 1; c <= maxDim; c++) {
        for (let r = 1; r <= maxDim; r++) {
            const total = c * r;
            if (total < target * 0.5 || total > target * 2.0) {
                continue;
            }

            let minDimPenalty = 0;
            if (c < minDim) minDimPenalty += (minDim - c) * 10;
            if (r < minDim) minDimPenalty += (minDim - r) * 10;

            if (c === 1) minDimPenalty += 100;
            if (r === 1) minDimPenalty += 100;

            const countRatio = total / target;
            const countPenalty = Math.pow(countRatio - 1, 2) * 5.0;

            const tileRatio = ratio * (r / c);
            const ratioPenalty = Math.pow(Math.log(tileRatio), 2) * 2.5;

            const score = countPenalty + ratioPenalty + minDimPenalty;

            if (score < bestScore) {
                bestScore = score;
                bestCols = c;
                bestRows = r;
            }
        }
    }

    if (bestCols === 0 || bestRows === 0) {
        bestCols = Math.max(2, Math.round(Math.sqrt(target * ratio)));
        bestRows = Math.max(2, Math.round(bestCols / ratio));
    }

    return { cols: bestCols, rows: bestRows };
}
