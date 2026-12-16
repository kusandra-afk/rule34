import { saveResume, clearResume } from './resume.js';

export function saveResumeSnapshot(game) {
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
            tiles: game.tiles.map(tile => ({
                id: tile.id,
                pos: tile.currentPos,
                gid: tile.groupId,
                // Без координат на доске после «Продолжить» детали вставали
                // на свои «правильные» места: initPuzzle выставляет boardX/
                // boardY слота, и расстановка игрока терялась.
                x: tile.boardX,
                y: tile.boardY
            }))
        });
    }

export function startResumeAutosave(game) {
        game._stopResumeAutosave();
        // Раз в 4 секунды: чаще — лишние записи в localStorage на каждый ход,
        // реже — при аварийном закрытии теряется слишком много прогресса.
        game._resumeSaveTimer = setInterval(() => game.saveResumeSnapshot(), 4000);
        if (!game._resumeFlushBound) {
            game._resumeFlushBound = () => game.saveResumeSnapshot();
            window.addEventListener('pagehide', game._resumeFlushBound);
            document.addEventListener('visibilitychange', game._resumeFlushBound);
        }
    }

export function stopResumeAutosave(game) {
        if (game._resumeSaveTimer) {
            clearInterval(game._resumeSaveTimer);
            game._resumeSaveTimer = null;
        }
        if (game._resumeFlushBound) {
            window.removeEventListener('pagehide', game._resumeFlushBound);
            document.removeEventListener('visibilitychange', game._resumeFlushBound);
            game._resumeFlushBound = null;
        }
    }

export function applyPendingResume(game) {
        const snapshot = game._pendingResume;
        game._pendingResume = null;
        if (!snapshot || !Array.isArray(snapshot.tiles) || !game.tiles) return false;

        if (snapshot.cols !== game.cols || snapshot.rows !== game.rows) {
            // Пока пазл ждал, сложность успели поменять в настройках: позиции
            // от другой сетки бессмысленны, начинаем честно заново.
            clearResume();
            return false;
        }

        const saved = new Map(snapshot.tiles.map(tile => [tile.id, tile]));
        game.tiles.forEach(tile => {
            const entry = saved.get(tile.id);
            if (!entry) return;
            if (Number.isInteger(entry.pos)) tile.currentPos = entry.pos;
            if (Number.isInteger(entry.gid)) tile.groupId = entry.gid;
            // Координаты на доске — это расстановка игрока, а не слот.
            if (Number.isFinite(entry.x)) tile.boardX = entry.x;
            if (Number.isFinite(entry.y)) tile.boardY = entry.y;
        });
        game._trayTileCount = game.tiles.filter(t => t.currentPos >= game.cols * game.rows).length;

        game.seconds = Number.isFinite(snapshot.seconds) ? snapshot.seconds : 0;
        game.moves = Number.isFinite(snapshot.moves) ? snapshot.moves : 0;

        game.updateGroups();
        game._updatePosToTileMap();
        game.tiles.forEach(tile => {
            const el = game.tileElements.get(tile.id);
            if (el) game.updateTileElementPosition(el, tile);
        });
        game.updateBoardSize();
        game.updateStats();
        if (game.timerLabel) {
            const m = Math.floor(game.seconds / 60).toString().padStart(2, '0');
            const s = (game.seconds % 60).toString().padStart(2, '0');
            game.timerLabel.textContent = `${m}:${s}`;
        }
        return true;
    }

    // --- СНИМОК ПОЛЯ ДЛЯ ПЕРЕПОДКЛЮЧЕНИЯ (совместный онлайн-режим) ---
    // Гость, который вышел из комнаты и вернулся, собирает пазл с нуля:
    // расстановка деталей живёт только в памяти остальных участников. Хост
    // отдаёт ему снимок поля, а гость применяет его поверх только что
    // созданного пазла — иначе он видит пустое поле, хотя все остальные
    // давно двигали детали.
export function getBoardSnapshot(game) {
        if (!game.tiles || !game.tiles.length) return null;
        return game.tiles.map(tile => ({
            id: tile.id,
            pos: tile.currentPos,
            gid: tile.groupId,
            x: tile.boardX,
            y: tile.boardY
        }));
    }

export function applyBoardSnapshot(game, tiles) {
        if (!Array.isArray(tiles) || !tiles.length || !game.tiles || !game.tiles.length) return false;
        const saved = new Map(tiles.map(tile => [tile.id, tile]));
        let matched = 0;
        game.tiles.forEach(tile => {
            const entry = saved.get(tile.id);
            if (!entry) return;
            if (Number.isInteger(entry.pos)) tile.currentPos = entry.pos;
            if (Number.isInteger(entry.gid)) tile.groupId = entry.gid;
            if (Number.isFinite(entry.x)) tile.boardX = entry.x;
            if (Number.isFinite(entry.y)) tile.boardY = entry.y;
            matched++;
        });
        // Ни одна деталь не совпала по id — это снимок от другого пазла
        // (например, хост успел сменить картинку), применять его нельзя.
        if (!matched) return false;

        game._trayTileCount = game.tiles.filter(t => t.currentPos >= game.cols * game.rows).length;
        game.updateGroups();
        game._updatePosToTileMap();
        game.tiles.forEach(tile => {
            const el = game.tileElements.get(tile.id);
            if (el) game.updateTileElementPosition(el, tile, true);
        });
        game.updateBoardSize();
        game.updateOverlaps();
        return true;
    }

export function startTimer(game) {
        game.timerInterval = setInterval(() => {
            game.seconds++;
            const m = Math.floor(game.seconds / 60).toString().padStart(2, '0');
            const s = (game.seconds % 60).toString().padStart(2, '0');
            if (game.timerLabel) game.timerLabel.textContent = `${m}:${s}`;
        }, 1000);
    }

export function stopTimer(game) { if (game.timerInterval) { clearInterval(game.timerInterval); game.timerInterval = null; } }

export function pauseForSafeScreen(game) {
        game.stopTimer();
        game.isPausedForSafeScreen = true;
    }

export function resumeFromSafeScreen(game) {
        game.isPausedForSafeScreen = false;
        if (game.isPlaying && !game.isSolving) {
            game.startTimer();
        }
    }
