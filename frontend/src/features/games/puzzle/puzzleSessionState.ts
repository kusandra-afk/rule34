import { saveResume, clearResume } from './resume';

export function saveResumeSnapshot(game: any): void {
    if (!game.isPlaying || game.hasWon || game.isOnline || game.isSolving) return;
    if (game.isPausedForSafeScreen || game.status !== 'playing') return;
    if (!game.tiles || !game.tiles.length || !game.post) return;

    saveResume({
        post: {
            id: game.post.id,
            width: game.post.width,
            height: game.post.height,
            sample_url: game.post.sample_url,
            preview_url: game.post.preview_url,
            file_url: game.post.file_url
        },
        targetPieces: game.targetPieces,
        cols: game.cols,
        rows: game.rows,
        seamsSeed: game.seamsSeed,
        seconds: game.seconds,
        moves: game.moves,
        tiles: game.tiles.map((tile: any) => ({
            id: tile.id,
            pos: tile.currentPos,
            gid: tile.groupId,
            x: tile.boardX,
            y: tile.boardY
        }))
    } as any);
}

export function markResumeDirty(game: any): void {
    if (!game.isPlaying || game.hasWon || game.isOnline || game.isSolving) return;
    game._resumeDirty = true;
    if (game._resumeDebounceTimer) return;
    game._resumeDebounceTimer = setTimeout(() => {
        game._resumeDebounceTimer = null;
        if (game._resumeDirty) {
            game._resumeDirty = false;
            game.saveResumeSnapshot();
        }
    }, 1500);
}

export function startResumeAutosave(game: any): void {
    game._stopResumeAutosave();
    const flushNow = () => {
        if (game._resumeDebounceTimer) {
            clearTimeout(game._resumeDebounceTimer);
            game._resumeDebounceTimer = null;
        }
        game._resumeDirty = false;
        game.saveResumeSnapshot();
    };
    game._resumeFlushBound = flushNow;
    game._resumeVisibilityBound = () => {
        if (document.hidden) flushNow();
    };
    window.addEventListener('pagehide', game._resumeFlushBound);
    document.addEventListener('visibilitychange', game._resumeVisibilityBound);
}

export function stopResumeAutosave(game: any): void {
    if (game._resumeDebounceTimer) {
        clearTimeout(game._resumeDebounceTimer);
        game._resumeDebounceTimer = null;
    }
    game._resumeDirty = false;
    if (game._resumeFlushBound) {
        window.removeEventListener('pagehide', game._resumeFlushBound);
        game._resumeFlushBound = null;
    }
    if (game._resumeVisibilityBound) {
        document.removeEventListener('visibilitychange', game._resumeVisibilityBound);
        game._resumeVisibilityBound = null;
    }
}

export function applyPendingResume(game: any): boolean {
    const snapshot = game._pendingResume;
    game._pendingResume = null;
    if (!snapshot || !Array.isArray(snapshot.tiles) || !game.tiles) return false;

    if (snapshot.cols !== game.cols || snapshot.rows !== game.rows) {
        clearResume();
        return false;
    }

    const saved = new Map<number, any>(snapshot.tiles.map((tile: any) => [tile.id, tile]));
    game.tiles.forEach((tile: any) => {
        const entry = saved.get(tile.id);
        if (!entry) return;
        if (Number.isInteger(entry.pos)) tile.currentPos = entry.pos;
        if (Number.isInteger(entry.gid)) tile.groupId = entry.gid;
        if (Number.isFinite(entry.x)) tile.boardX = entry.x;
        if (Number.isFinite(entry.y)) tile.boardY = entry.y;
    });
    game._trayTileCount = game.tiles.filter((t: any) => t.currentPos >= game.cols * game.rows).length;

    game.seconds = Number.isFinite(snapshot.seconds) ? snapshot.seconds : 0;
    game.moves = Number.isFinite(snapshot.moves) ? snapshot.moves : 0;

    game.updateGroups();
    game._updatePosToTileMap();
    game.tiles.forEach((tile: any) => {
        const el = game.tileElements.get(tile.id);
        if (el) game.updateTileElementPosition(el, tile);
    });
    game.updateBoardSize();
    game.updateStats();
    game.syncTrayFilterVisibility?.();
    game.updateProgressHUD?.();
    if (game.timerLabel) {
        const m = Math.floor(game.seconds / 60).toString().padStart(2, '0');
        const s = (game.seconds % 60).toString().padStart(2, '0');
        game.timerLabel.textContent = `${m}:${s}`;
    }
    return true;
}

export function getBoardSnapshot(game: any) {
    if (!game.tiles || !game.tiles.length) return null;
    return game.tiles.map((tile: any) => ({
        id: tile.id,
        pos: tile.currentPos,
        gid: tile.groupId,
        x: tile.boardX,
        y: tile.boardY
    }));
}

export function applyBoardSnapshot(game: any, tiles: any[]): boolean {
    if (!Array.isArray(tiles) || !tiles.length || !game.tiles || !game.tiles.length) return false;
    const saved = new Map<number, any>(tiles.map(tile => [tile.id, tile]));
    let matched = 0;
    game.tiles.forEach((tile: any) => {
        const entry = saved.get(tile.id);
        if (!entry) return;
        if (Number.isInteger(entry.pos)) tile.currentPos = entry.pos;
        if (Number.isInteger(entry.gid)) tile.groupId = entry.gid;
        if (Number.isFinite(entry.x)) tile.boardX = entry.x;
        if (Number.isFinite(entry.y)) tile.boardY = entry.y;
        matched++;
    });
    if (!matched) return false;

    game._trayTileCount = game.tiles.filter((t: any) => t.currentPos >= game.cols * game.rows).length;
    game.updateGroups();
    game._updatePosToTileMap();
    game.tiles.forEach((tile: any) => {
        const el = game.tileElements.get(tile.id);
        if (el) game.updateTileElementPosition(el, tile, true);
    });
    game.updateBoardSize();
    game.updateOverlaps();
    game.syncTrayFilterVisibility?.();
    game.updateProgressHUD?.();
    return true;
}

export function startTimer(game: any): void {
    game.timerInterval = setInterval(() => {
        game.seconds++;
        const m = Math.floor(game.seconds / 60).toString().padStart(2, '0');
        const s = (game.seconds % 60).toString().padStart(2, '0');
        if (game.timerLabel) game.timerLabel.textContent = `${m}:${s}`;
    }, 1000);
}

export function stopTimer(game: any): void {
    if (game.timerInterval) {
        clearInterval(game.timerInterval);
        game.timerInterval = null;
    }
}

export function pauseForSafeScreen(game: any): void {
    game.stopTimer();
    game.isPausedForSafeScreen = true;
}

export function resumeFromSafeScreen(game: any): void {
    game.isPausedForSafeScreen = false;
    if (game.isPlaying && !game.isSolving) {
        game.startTimer();
    }
}
