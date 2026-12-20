// Незаконченная соло-сборка пазла.
//
// Состояние деталей в игре — это всего три поля: id, позиция (currentPos:
// 0..total-1 — доска, дальше лоток) и группа (groupId, склеенные детали).
// Поэтому снимок дешёвый: картинка, сложность, позиции и время. DOM, таймеры
// и обработчики при восстановлении создаются заново обычным запуском игры.

const KEY = 'r34_puzzle_resume';
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export interface PuzzleResumeSnapshot {
    post: any;
    targetPieces?: number;
    cols?: number;
    rows?: number;
    seed?: number | string | null;
    seconds?: number;
    moves?: number;
    tiles: Array<{
        id: number;
        currentPos: number;
        groupId: number;
        boardX?: number;
        boardY?: number;
        isPlaced?: boolean;
    }>;
    savedAt?: number;
    [key: string]: any;
}

export function saveResume(snapshot: PuzzleResumeSnapshot | null | undefined): void {
    if (!snapshot || !snapshot.post || !Array.isArray(snapshot.tiles)) return;
    try {
        localStorage.setItem(KEY, JSON.stringify({ ...snapshot, savedAt: Date.now() }));
    } catch (_e) {
        // Квота: снимок — удобство, а не критичные данные.
    }
}

export function loadResume(): PuzzleResumeSnapshot | null {
    try {
        const raw = localStorage.getItem(KEY);
        if (!raw) return null;
        const data = JSON.parse(raw) as PuzzleResumeSnapshot;
        if (!data || !data.post || !Array.isArray(data.tiles) || !data.tiles.length) return null;
        if (data.savedAt && Date.now() - data.savedAt > MAX_AGE_MS) {
            localStorage.removeItem(KEY);
            return null;
        }
        return data;
    } catch (_e) {
        return null;
    }
}

export function clearResume(): void {
    try { localStorage.removeItem(KEY); } catch (_e) {}
}
