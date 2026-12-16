export function isGifUrl(url) {
        return Boolean(url && /\.gif(\?|$)/i.test(String(url)));
    }

export function isGifPost(post) {
        if (!post) return false;
        const fileUrl = String(post.file_url || '');
        const sampleUrl = String(post.sample_url || '');
        return isGifUrl(fileUrl) || isGifUrl(sampleUrl);
    }

export function resolvePostImageUrl(game, post) {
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
export function clampAspect(game, ratio) {
        if (!(ratio > 0)) return 1.0;
        const allowLong = localStorage.getItem('r34_puzzle_allow_long_images') === 'true';
        return allowLong
            ? ratio
            : Math.max(0.35, Math.min(1.8, ratio));
    }

export function calculatePuzzleGrid(target, ratio) {
        const allowLong = localStorage.getItem('r34_puzzle_allow_long_images') === 'true';
        
        // Если изображение экстремально длинное или широкое и разрешены длинные картинки
        if (allowLong && (ratio < 0.5 || ratio > 2.0)) {
            let cols, rows;
            if (ratio < 1.0) {
                // Вертикальная картинка (ширина - короткая сторона)
                // Длинная сторона не ограничивается: сетка сохраняет пропорции.
                cols = Math.max(5, Math.round(Math.sqrt(target * ratio)));
                // Высота подбирается так, чтобы элементы были идеально квадратными
                rows = Math.max(5, Math.round(cols / ratio));
            } else {
                // Горизонтальная картинка (высота - короткая сторона)
                // Длинная сторона не ограничивается: сетка сохраняет пропорции.
                rows = Math.max(5, Math.round(Math.sqrt(target / ratio)));
                // Ширина подбирается так, чтобы элементы были идеально квадратными
                cols = Math.max(5, Math.round(rows * ratio));
            }
            return { cols, rows };
        }

        const maxDim = 25;
        // Рассчитываем комфортный минимум для сторон в зависимости от желаемого числа деталей.
        // Для маленьких пазлов (16) допускаем минимум 3 детали по стороне.
        // Для средних и больших (36+) поднимаем планку, чтобы избежать длинных тонких полосок.
        const targetSide = Math.sqrt(target);
        const minDim = Math.max(3, Math.round(targetSide * 0.35));

        let bestCols = 0;
        let bestRows = 0;
        let bestScore = Infinity;

        // Поиск оптимальной сетки
        for (let c = 1; c <= maxDim; c++) {
            for (let r = 1; r <= maxDim; r++) {
                const total = c * r;
                
                // Проверяем разумные рамки по количеству деталей (в пределах 0.5x - 2.0x от целевого)
                if (total < target * 0.5 || total > target * 2.0) {
                    continue;
                }

                // Штраф за выход за пределы желаемого минимума по ширине/высоте
                let minDimPenalty = 0;
                if (c < minDim) minDimPenalty += (minDim - c) * 10;
                if (r < minDim) minDimPenalty += (minDim - r) * 10;

                // Для совсем экстремальных случаев (1 деталь по какой-то стороне) - огромный штраф
                if (c === 1) minDimPenalty += 100;
                if (r === 1) minDimPenalty += 100;

                // 1. Штраф за отклонение от целевого количества деталей
                const countRatio = total / target;
                const countPenalty = Math.pow(countRatio - 1, 2) * 5.0;

                // 2. Штраф за растянутость деталей (соотношение сторон отдельного пазла)
                const tileRatio = ratio * (r / c);
                // Используем логарифм, чтобы пропорционально оценивать растянутость (например, 2.0 и 0.5 одинаково штрафуются)
                const ratioPenalty = Math.pow(Math.log(tileRatio), 2) * 2.5;

                const score = countPenalty + ratioPenalty + minDimPenalty;

                if (score < bestScore) {
                    bestScore = score;
                    bestCols = c;
                    bestRows = r;
                }
            }
        }

        // Если не удалось найти подходящий вариант в цикле, используем дефолтный простой расчет
        if (bestCols === 0 || bestRows === 0) {
            bestCols = Math.max(2, Math.round(Math.sqrt(target * ratio)));
            bestRows = Math.max(2, Math.round(bestCols / ratio));
        }

        return { cols: bestCols, rows: bestRows };
    }
