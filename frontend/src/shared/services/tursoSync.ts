// Turso Sync Module - Optional cloud sync for favorites and puzzles
// Uses Turso (SQLite in cloud) for cross-device synchronization

export interface TursoStatement {
    q: string;
    params: unknown[];
}

export interface TursoTestResult {
    ok: boolean;
    message?: string;
    error?: string;
}

export interface TursoFavorite {
    id: string | number;
    change?: number;
    is_deleted?: number;
}

export interface TursoPuzzle {
    id?: string | number;
    postId?: string | number;
    [key: string]: unknown;
}

interface TursoQueryResponse {
    results?: Array<{
        rows?: unknown[][];
    }>;
}

class TursoSync {
    enabled = false;
    url = '';
    token = '';
    initialized = false;

    init(): void {
        const enabled = localStorage.getItem('r34_turso_sync_enabled') === 'true';
        const url = localStorage.getItem('r34_turso_url') || '';
        const token = localStorage.getItem('r34_turso_token') || '';

        this.enabled = Boolean(enabled && url && token);
        this.url = url;
        this.token = token;
        this.initialized = true;
    }

    updateSettings(enabled: boolean, url: string, token: string): void {
        this.enabled = Boolean(enabled && url && token);
        this.url = url;
        this.token = token;

        localStorage.setItem('r34_turso_sync_enabled', enabled ? 'true' : 'false');
        localStorage.setItem('r34_turso_url', url);
        localStorage.setItem('r34_turso_token', token);

        if (this.enabled) {
            console.log('[Turso Sync] Settings updated, enabled');
        } else {
            console.log('[Turso Sync] Settings updated, disabled');
        }
    }

    async testConnection(url?: string, token?: string): Promise<TursoTestResult> {
        const finalUrl = (url || this.url || '').trim();
        const finalToken = (token || this.token || '').trim();
        if (!finalUrl || !finalToken) {
            return { ok: false, error: 'Укажите URL и Token' };
        }
        let apiUrl = finalUrl;
        if (apiUrl.startsWith('libsql://')) {
            apiUrl = apiUrl.replace('libsql://', 'https://');
        }
        if (!apiUrl.startsWith('http://') && !apiUrl.startsWith('https://')) {
            apiUrl = 'https://' + apiUrl;
        }

        try {
            const response = await fetch(`${apiUrl}`, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${finalToken}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    statements: [{ q: 'SELECT 1;', params: [] }],
                }),
            });

            if (response.ok) {
                return { ok: true, message: 'Успешный ответ от Turso!' };
            } else if (response.status === 401 || response.status === 403) {
                return { ok: false, error: 'Ошибка авторизации (401/403): Неверный токен' };
            } else {
                return { ok: false, error: `Код ответа ${response.status} ${response.statusText}` };
            }
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            return { ok: false, error: 'Сеть: ' + msg };
        }
    }

    async executeQuery(sql: string, params: unknown[] = []): Promise<TursoQueryResponse | null> {
        if (!this.enabled || !this.url || !this.token) {
            console.warn('[Turso Sync] Not enabled or configured');
            return null;
        }

        try {
            let apiUrl = this.url;
            if (apiUrl.startsWith('libsql://')) {
                apiUrl = apiUrl.replace('libsql://', 'https://');
            }

            const response = await fetch(`${apiUrl}`, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${this.token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    statements: [{ q: sql, params }],
                }),
            });

            if (!response.ok) {
                console.error('[Turso Sync] Query failed:', response.status, response.statusText);
                return null;
            }

            return (await response.json()) as TursoQueryResponse;
        } catch (error) {
            console.error('[Turso Sync] Query error:', error);
            return null;
        }
    }

    async executeBatch(statements: TursoStatement[]): Promise<TursoQueryResponse | null> {
        if (!this.enabled || !this.url || !this.token) {
            console.warn('[Turso Sync] Not enabled or configured');
            return null;
        }
        if (!statements || statements.length === 0) return null;

        try {
            let apiUrl = this.url;
            if (apiUrl.startsWith('libsql://')) {
                apiUrl = apiUrl.replace('libsql://', 'https://');
            }

            const response = await fetch(`${apiUrl}`, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${this.token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ statements }),
            });

            if (!response.ok) {
                console.error('[Turso Sync] Batch failed:', response.status, response.statusText);
                return null;
            }

            return (await response.json()) as TursoQueryResponse;
        } catch (error) {
            console.error('[Turso Sync] Batch error:', error);
            return null;
        }
    }

    async initializeTables(): Promise<boolean> {
        if (!this.enabled) return false;

        await this.executeBatch([
            {
                q: `CREATE TABLE IF NOT EXISTS favorites (
                    id TEXT PRIMARY KEY,
                    change INTEGER NOT NULL DEFAULT 0,
                    updated_at INTEGER NOT NULL,
                    is_deleted INTEGER NOT NULL DEFAULT 0
                )`,
                params: [],
            },
            {
                q: `CREATE TABLE IF NOT EXISTS puzzles (
                    id TEXT PRIMARY KEY,
                    data TEXT NOT NULL,
                    updated_at INTEGER NOT NULL
                )`,
                params: [],
            },
        ]);

        try {
            await this.executeQuery('ALTER TABLE favorites ADD COLUMN is_deleted INTEGER NOT NULL DEFAULT 0');
        } catch {
            // Ignore if column already exists
        }

        console.log('[Turso Sync] Tables initialized');
        return true;
    }

    async getFavorites(): Promise<TursoFavorite[] | null> {
        if (!this.enabled) return null;

        const result = await this.executeQuery('SELECT id, change, is_deleted FROM favorites ORDER BY updated_at DESC');

        if (result && result.results && result.results[0] && result.results[0].rows) {
            const favorites = result.results[0].rows
                .map((row): TursoFavorite | null => {
                    try {
                        return {
                            id: String(row[0]),
                            change: Number(row[1]) || 0,
                            is_deleted: Number(row[2]) || 0,
                        };
                    } catch (e) {
                        console.error('[Turso Sync] Failed to parse favorite data:', e);
                        return null;
                    }
                })
                .filter((item): item is TursoFavorite => item !== null);

            console.log('[Turso Sync] Loaded favorites from cloud (optimized format):', favorites.length);
            return favorites;
        }

        return null;
    }

    async saveFavorites(favorites: Array<TursoFavorite | string | number>): Promise<boolean> {
        if (!this.enabled) return false;

        try {
            const now = Date.now();
            const statements: TursoStatement[] = [{ q: 'DELETE FROM favorites', params: [] }];

            for (const fav of favorites) {
                const isObj = typeof fav === 'object' && fav !== null;
                const favId = String(isObj ? fav.id : fav);
                const change = isObj ? fav.change || 0 : 0;
                const isDeleted = isObj ? fav.is_deleted || 0 : 0;
                statements.push({
                    q: 'INSERT INTO favorites (id, change, updated_at, is_deleted) VALUES (?, ?, ?, ?)',
                    params: [favId, change, now, isDeleted],
                });
            }

            await this.executeBatch(statements);
            console.log('[Turso Sync] Saved favorites to cloud (optimized format):', favorites.length);
            return true;
        } catch (error) {
            console.error('[Turso Sync] Failed to save favorites:', error);
            return false;
        }
    }

    async getPuzzles(): Promise<TursoPuzzle[] | null> {
        if (!this.enabled) return null;

        const result = await this.executeQuery('SELECT data FROM puzzles ORDER BY updated_at DESC');

        if (result && result.results && result.results[0] && result.results[0].rows) {
            const puzzles = result.results[0].rows
                .map((row): TursoPuzzle | null => {
                    try {
                        return JSON.parse(String(row[0])) as TursoPuzzle;
                    } catch (e) {
                        console.error('[Turso Sync] Failed to parse puzzle data:', e);
                        return null;
                    }
                })
                .filter((item): item is TursoPuzzle => item !== null);

            console.log('[Turso Sync] Loaded puzzles from cloud:', puzzles.length);
            return puzzles;
        }

        return null;
    }

    async savePuzzles(puzzles: TursoPuzzle[]): Promise<boolean> {
        if (!this.enabled) return false;

        try {
            const now = Date.now();
            const statements: TursoStatement[] = [{ q: 'DELETE FROM puzzles', params: [] }];

            for (const puzzle of puzzles) {
                const data = JSON.stringify(puzzle);
                statements.push({
                    q: 'INSERT INTO puzzles (id, data, updated_at) VALUES (?, ?, ?)',
                    params: [String(puzzle.id ?? puzzle.postId ?? ''), data, now],
                });
            }

            await this.executeBatch(statements);
            console.log('[Turso Sync] Saved puzzles to cloud (batched):', puzzles.length);
            return true;
        } catch (error) {
            console.error('[Turso Sync] Failed to save puzzles:', error);
            return false;
        }
    }

    async syncFavorites(localFavorites: TursoFavorite[]): Promise<TursoFavorite[]> {
        if (!this.enabled) return localFavorites;

        try {
            const cloudFavorites = await this.getFavorites();

            if (cloudFavorites) {
                const merged = new Map<string, TursoFavorite>();

                cloudFavorites.forEach((fav) => {
                    merged.set(String(fav.id), fav);
                });

                localFavorites.forEach((fav) => {
                    const fid = String(fav.id);
                    if (merged.has(fid)) {
                        const cloudFav = merged.get(fid)!;
                        const localChange = fav.change || 0;
                        const cloudChange = cloudFav.change || 0;
                        if (localChange > cloudChange) {
                            merged.set(fid, fav);
                        }
                    } else {
                        merged.set(fid, fav);
                    }
                });

                const result = Array.from(merged.values());
                await this.saveFavorites(result);

                console.log('[Turso Sync] Favorites synced, total:', result.length);
                return result;
            } else {
                await this.saveFavorites(localFavorites);
                return localFavorites;
            }
        } catch (error) {
            console.error('[Turso Sync] Failed to sync favorites:', error);
            return localFavorites;
        }
    }

    async syncPuzzles(localPuzzles: TursoPuzzle[]): Promise<TursoPuzzle[]> {
        if (!this.enabled) return localPuzzles;

        try {
            const cloudPuzzles = await this.getPuzzles();

            if (cloudPuzzles) {
                const merged = new Map<string, TursoPuzzle>();

                cloudPuzzles.forEach((puzzle) => {
                    const key = String(puzzle.id ?? puzzle.postId ?? '');
                    merged.set(key, puzzle);
                });

                localPuzzles.forEach((puzzle) => {
                    const key = String(puzzle.id ?? puzzle.postId ?? '');
                    merged.set(key, puzzle);
                });

                const result = Array.from(merged.values());
                await this.savePuzzles(result);

                console.log('[Turso Sync] Puzzles synced, total:', result.length);
                return result;
            } else {
                await this.savePuzzles(localPuzzles);
                return localPuzzles;
            }
        } catch (error) {
            console.error('[Turso Sync] Failed to sync puzzles:', error);
            return localPuzzles;
        }
    }
}

export const tursoSync = new TursoSync();
