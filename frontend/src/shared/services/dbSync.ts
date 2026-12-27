// External Database Sync Module - Optional cross-device sync for favorites and puzzles
// Works with any libSQL/sqld endpoint (Hrana /v2/pipeline or legacy /statements)
// or a user-supplied JSON REST API.

import { IS_WEB } from '../runtime';
import {
    areFavoritesEqual,
    arePuzzlesEqual,
    mergeFavorites,
    mergePuzzleLists,
    optimizePuzzles,
} from './webSyncMerge';

export type DbSyncProvider = 'libsql' | 'custom_rest';

export interface DbStatement {
    q: string;
    params: unknown[];
}

export interface DbTestResult {
    ok: boolean;
    message?: string;
    error?: string;
}

export interface DbFavorite {
    [key: string]: unknown;
    id: string | number;
    change?: number;
    is_deleted?: number;
}

export interface DbPuzzle {
    id?: string | number;
    postId?: string | number;
    is_deleted?: number | boolean;
    [key: string]: unknown;
}

interface DbQueryResponse {
    results?: Array<{
        rows?: unknown[][];
        error?: unknown;
    }>;
}

type HranaArg =
    | { type: 'null' }
    | { type: 'integer'; value: string }
    | { type: 'float'; value: number }
    | { type: 'text'; value: string };

function normalizeEndpointUrl(rawUrl: string): string {
    let apiUrl = rawUrl.trim();
    if (!apiUrl) return '';
    if (apiUrl.startsWith('libsql://')) {
        apiUrl = 'https://' + apiUrl.slice('libsql://'.length);
    } else if (!apiUrl.startsWith('http://') && !apiUrl.startsWith('https://')) {
        apiUrl = 'https://' + apiUrl;
    }
    return apiUrl;
}

function isHranaPipelineUrl(url: string): boolean {
    try {
        const parsed = new URL(url);
        return parsed.pathname.replace(/\/+$/, '').toLowerCase().endsWith('/v2/pipeline');
    } catch {
        return /\/v2\/pipeline\/?$/i.test(url);
    }
}

function toHranaArg(value: unknown): HranaArg {
    if (value === null || value === undefined) return { type: 'null' };
    if (typeof value === 'boolean') return { type: 'integer', value: value ? '1' : '0' };
    if (typeof value === 'number') {
        return Number.isInteger(value)
            ? { type: 'integer', value: String(value) }
            : { type: 'float', value };
    }
    return { type: 'text', value: String(value) };
}

function fromHranaCell(cell: unknown): unknown {
    if (!cell || typeof cell !== 'object') return cell;
    const c = cell as { type?: string; value?: unknown };
    if (c.type === 'null') return null;
    if (c.type === 'integer') return Number(c.value ?? 0) || 0;
    if (c.type === 'float') return Number(c.value ?? 0) || 0;
    if (c.type === 'text') return String(c.value ?? '');
    return c.value;
}

function errorMessage(error: unknown): string {
    if (typeof error === 'string') return error;
    if (error && typeof error === 'object' && 'message' in error) {
        return String((error as { message?: unknown }).message || 'SQL statement failed');
    }
    return 'SQL statement failed';
}

function normalizeSqlResponse(payload: unknown): DbQueryResponse {
    if (payload && typeof payload === 'object' && 'results' in payload) {
        const results = (payload as { results?: unknown }).results;
        if (Array.isArray(results)) {
            const normalized: NonNullable<DbQueryResponse['results']> = [];
            for (const item of results) {
                if (!item || typeof item !== 'object') continue;
                const rec = item as {
                    type?: string;
                    rows?: unknown[][];
                    error?: unknown;
                    results?: { rows?: unknown[][]; error?: unknown };
                    response?: {
                        type?: string;
                        result?: { rows?: unknown[][] };
                        error?: unknown;
                    };
                };
                if (rec.response?.type === 'execute') {
                    const rawRows = rec.response.result?.rows ?? [];
                    normalized.push({
                        rows: rawRows.map((row) =>
                            Array.isArray(row) ? row.map(fromHranaCell) : [],
                        ),
                    });
                } else if (rec.response?.type === 'error' || rec.error || rec.response?.error || rec.results?.error) {
                    normalized.push({
                        error: errorMessage(rec.error || rec.response?.error || rec.results?.error),
                    });
                } else if (Array.isArray(rec.results?.rows)) {
                    normalized.push({ rows: rec.results.rows });
                } else if (Array.isArray(rec.rows)) {
                    normalized.push({ rows: rec.rows });
                }
            }
            return { results: normalized };
        }
        if (results && typeof results === 'object' && ('rows' in results || 'error' in results)) {
            const result = results as { rows?: unknown; error?: unknown };
            if (result.error) return { results: [{ error: errorMessage(result.error) }] };
            return { results: [{ rows: Array.isArray(result.rows) ? result.rows : [] }] };
        }
    }
    if (Array.isArray(payload)) {
        return {
            results: payload.map((item) => {
                const rec = item as {
                    results?: { rows?: unknown[][]; error?: unknown };
                    error?: unknown;
                };
                if (rec?.error || rec?.results?.error) {
                    return { error: errorMessage(rec.error || rec.results?.error) };
                }
                return { rows: Array.isArray(rec?.results?.rows) ? rec.results.rows : [] };
            }),
        };
    }
    return { results: [] };
}

function getSqlErrors(response: DbQueryResponse | null): string[] {
    return (response?.results || [])
        .filter((result) => result.error !== undefined)
        .map((result) => errorMessage(result.error));
}

class DbSync {
    enabled = false;
    provider: DbSyncProvider = 'libsql';
    url = '';
    token = '';
    initialized = false;

    init(): void {
        const rawEnabled =
            localStorage.getItem('r34_db_sync_enabled') ??
            localStorage.getItem('r34_turso_sync_enabled');
        const enabled = rawEnabled === 'true';
        const rawProvider = localStorage.getItem('r34_db_provider');
        const provider: DbSyncProvider =
            rawProvider === 'custom_rest' ? 'custom_rest' : 'libsql';
        const url =
            localStorage.getItem('r34_db_url') ??
            localStorage.getItem('r34_turso_url') ??
            '';
        const token =
            localStorage.getItem('r34_db_token') ??
            localStorage.getItem('r34_turso_token') ??
            '';

        this.enabled = Boolean(enabled && url);
        this.provider = provider;
        this.url = url;
        this.token = token;
        this.initialized = true;
    }

    updateSettings(
        enabled: boolean,
        url: string,
        token: string,
        provider: DbSyncProvider = this.provider,
    ): void {
        this.enabled = Boolean(enabled && url);
        this.provider = provider === 'custom_rest' ? 'custom_rest' : 'libsql';
        this.url = url;
        this.token = token;

        localStorage.setItem('r34_db_sync_enabled', enabled ? 'true' : 'false');
        localStorage.setItem('r34_db_provider', this.provider);
        localStorage.setItem('r34_db_url', url);
        localStorage.setItem('r34_db_token', token);

        if (this.enabled) {
            console.log(`[DB Sync] Settings updated (${this.provider}), enabled`);
        } else {
            console.log('[DB Sync] Settings updated, disabled');
        }
    }

    private buildHeaders(token = this.token): Record<string, string> {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        const cleanToken = token.trim();
        if (cleanToken) {
            headers.Authorization = `Bearer ${cleanToken}`;
        }
        return headers;
    }

    private buildSqlBody(url: string, statements: DbStatement[]): string {
        if (isHranaPipelineUrl(url)) {
            return JSON.stringify({
                requests: [
                    ...statements.map((stmt) => ({
                        type: 'execute',
                        stmt: {
                            sql: stmt.q,
                            args: stmt.params.map(toHranaArg),
                        },
                    })),
                    { type: 'close' },
                ],
            });
        }
        return JSON.stringify({ statements });
    }

    async testConnection(
        url?: string,
        token?: string,
        provider?: DbSyncProvider,
    ): Promise<DbTestResult> {
        const finalUrl = (url ?? this.url ?? '').trim();
        const finalToken = (token ?? this.token ?? '').trim();
        const finalProvider = provider || this.provider || 'libsql';
        if (!finalUrl) {
            return { ok: false, error: 'Укажите URL сервера синхронизации' };
        }

        try {
            const backendRes = IS_WEB ? null : await fetch('/api/sync-test', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({
                    provider: finalProvider,
                    url: finalUrl,
                    token: finalToken,
                }),
            });
            if (backendRes) {
                const data = (await backendRes.json().catch(() => null)) as DbTestResult | null;
                if (data && typeof data.ok === 'boolean') {
                    return data;
                }
                if (!backendRes.ok) {
                    return { ok: false, error: `Код ответа ${backendRes.status} ${backendRes.statusText}` };
                }
            }
        } catch {
            // Fall through to direct browser test if backend is unreachable
        }

        const apiUrl = normalizeEndpointUrl(finalUrl);
        const headers = this.buildHeaders(finalToken);

        try {
            const response =
                finalProvider === 'custom_rest'
                    ? await fetch(apiUrl, { method: 'GET', headers })
                    : await fetch(apiUrl, {
                          method: 'POST',
                          headers,
                          body: this.buildSqlBody(apiUrl, [{ q: 'SELECT 1;', params: [] }]),
                      });

            if (response.ok) {
                if (finalProvider === 'custom_rest') {
                    const data = (await response.json()) as { favorites?: unknown; puzzles?: unknown };
                    if (Array.isArray(data?.favorites) && Array.isArray(data?.puzzles)) {
                        return { ok: true, message: 'Избранное и пазлы доступны для чтения.' };
                    }
                    return { ok: false, error: 'Ответ REST должен содержать массивы favorites и puzzles' };
                }

                const queryResult = normalizeSqlResponse(await response.json());
                const errors = getSqlErrors(queryResult);
                if (errors.length) return { ok: false, error: errors[0] };
                if (queryResult.results?.[0]?.rows?.[0]?.[0] === 1 ||
                    queryResult.results?.[0]?.rows?.[0]?.[0] === '1') {
                    return { ok: true, message: 'SQL-запрос выполнен и вернул результат.' };
                }
                return { ok: false, error: 'Сервер ответил, но SELECT 1 не вернул ожидаемый результат' };
            }
            if (response.status === 401 || response.status === 403) {
                return { ok: false, error: 'Ошибка авторизации (401/403): Неверный токен' };
            }
            return { ok: false, error: `Код ответа ${response.status} ${response.statusText}` };
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            return { ok: false, error: 'Сеть: ' + msg };
        }
    }

    async executeQuery(sql: string, params: unknown[] = []): Promise<DbQueryResponse | null> {
        return this.executeBatch([{ q: sql, params }]);
    }

    async executeBatch(statements: DbStatement[]): Promise<DbQueryResponse | null> {
        if (!this.enabled || !this.url || this.provider !== 'libsql') {
            return null;
        }
        if (!statements || statements.length === 0) return null;

        try {
            const apiUrl = normalizeEndpointUrl(this.url);
            const response = await fetch(apiUrl, {
                method: 'POST',
                headers: this.buildHeaders(),
                body: this.buildSqlBody(apiUrl, statements),
            });

            if (!response.ok) {
                console.error('[DB Sync] Batch failed:', response.status, response.statusText);
                return null;
            }

            return normalizeSqlResponse(await response.json());
        } catch (error) {
            console.error('[DB Sync] Batch error:', error);
            return null;
        }
    }

    private async restFetchAll(): Promise<{ favorites?: unknown[]; puzzles?: unknown[] } | null> {
        if (!this.enabled || !this.url || this.provider !== 'custom_rest') return null;
        try {
            const response = await fetch(normalizeEndpointUrl(this.url), {
                method: 'GET',
                headers: this.buildHeaders(),
            });
            if (!response.ok) return null;
            const data = (await response.json()) as { favorites?: unknown[]; puzzles?: unknown[] };
            return data && typeof data === 'object' &&
                Array.isArray(data.favorites) && Array.isArray(data.puzzles)
                ? data
                : null;
        } catch (error) {
            console.error('[DB Sync] REST fetch failed:', error);
            return null;
        }
    }

    private async restPush(payload: Record<string, unknown>): Promise<boolean> {
        if (!this.enabled || !this.url || this.provider !== 'custom_rest') return false;
        try {
            const response = await fetch(normalizeEndpointUrl(this.url), {
                method: 'POST',
                headers: this.buildHeaders(),
                body: JSON.stringify(payload),
            });
            return response.ok;
        } catch (error) {
            console.error('[DB Sync] REST push failed:', error);
            return false;
        }
    }

    async initializeTables(): Promise<boolean> {
        if (!this.enabled) return false;
        if (this.provider === 'custom_rest') {
            return (await this.restFetchAll()) !== null;
        }

        const createResult = await this.executeBatch([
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
                    updated_at INTEGER NOT NULL,
                    is_deleted INTEGER NOT NULL DEFAULT 0
                )`,
                params: [],
            },
        ]);
        if (!createResult || getSqlErrors(createResult).length || (createResult.results?.length || 0) < 2) {
            return false;
        }

        for (const table of ['favorites', 'puzzles']) {
            const alterResult = await this.executeQuery(
                `ALTER TABLE ${table} ADD COLUMN is_deleted INTEGER NOT NULL DEFAULT 0`,
            );
            const errors = getSqlErrors(alterResult);
            if (errors.length && !/duplicate column|already exists/i.test(errors[0])) {
                console.error(`[DB Sync] Failed to update ${table} schema:`, errors[0]);
                return false;
            }
        }

        const verification = await this.executeBatch([
            { q: 'SELECT COUNT(*) FROM favorites', params: [] },
            { q: 'SELECT COUNT(*) FROM puzzles', params: [] },
        ]);
        const hasCountRow = (index: number): boolean => {
            const value = verification?.results?.[index]?.rows?.[0]?.[0];
            return (typeof value === 'number' || typeof value === 'string') &&
                Number.isFinite(Number(value));
        };
        if (!verification || getSqlErrors(verification).length ||
            (verification.results?.length || 0) < 2 ||
            !hasCountRow(0) ||
            !hasCountRow(1)) {
            return false;
        }
        console.log('[DB Sync] Tables initialized');
        return true;
    }

    async getFavorites(): Promise<DbFavorite[] | null> {
        if (!this.enabled) return null;

        if (this.provider === 'custom_rest') {
            const data = await this.restFetchAll();
            if (!data || !Array.isArray(data.favorites)) return null;
            return data.favorites
                .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object' && 'id' in item))
                .map((item) => ({
                    id: String(item.id),
                    change: Number(item.change) || 0,
                    is_deleted: Number(item.is_deleted) || 0,
                }));
        }

        const result = await this.executeQuery('SELECT id, change, is_deleted FROM favorites ORDER BY updated_at DESC');

        if (result && !getSqlErrors(result).length && result.results?.[0]?.rows) {
            const favorites = result.results[0].rows
                .map((row): DbFavorite | null => {
                    try {
                        return {
                            id: String(row[0]),
                            change: Number(row[1]) || 0,
                            is_deleted: Number(row[2]) || 0,
                        };
                    } catch (e) {
                        console.error('[DB Sync] Failed to parse favorite data:', e);
                        return null;
                    }
                })
                .filter((item): item is DbFavorite => item !== null);

            console.log('[DB Sync] Loaded favorites from remote:', favorites.length);
            return favorites;
        }

        return null;
    }

    async saveFavorites(favorites: Array<DbFavorite | string | number>): Promise<boolean> {
        if (!this.enabled) return false;

        if (this.provider === 'custom_rest') {
            const cleaned = favorites.map((fav) => {
                const isObj = typeof fav === 'object' && fav !== null;
                return {
                    id: String(isObj ? fav.id : fav),
                    change: isObj ? fav.change || 0 : 0,
                    is_deleted: isObj ? fav.is_deleted || 0 : 0,
                };
            });
            return this.restPush({ type: 'favorites', favorites: cleaned });
        }

        try {
            const now = Date.now();
            const statements: DbStatement[] = [];

            for (const fav of favorites) {
                const isObj = typeof fav === 'object' && fav !== null;
                const favId = String(isObj ? fav.id : fav).trim();
                if (!favId) continue;
                const change = Number(isObj ? fav.change : 0) || 0;
                const isDeleted = Number(isObj ? fav.is_deleted : 0) || 0;
                statements.push({
                    q: `INSERT INTO favorites (id, change, updated_at, is_deleted)
                        VALUES (?, ?, ?, ?)
                        ON CONFLICT(id) DO UPDATE SET
                            change = excluded.change,
                            updated_at = excluded.updated_at,
                            is_deleted = excluded.is_deleted
                        WHERE excluded.change >= favorites.change`,
                    params: [favId, change, now, isDeleted],
                });
            }

            if (statements.length > 0) {
                const result = await this.executeBatch(statements);
                if (!result || getSqlErrors(result).length) return false;
            }
            console.log('[DB Sync] Saved favorites to remote:', favorites.length);
            return true;
        } catch (error) {
            console.error('[DB Sync] Failed to save favorites:', error);
            return false;
        }
    }

    async getPuzzles(): Promise<DbPuzzle[] | null> {
        if (!this.enabled) return null;

        if (this.provider === 'custom_rest') {
            const data = await this.restFetchAll();
            if (!data || !Array.isArray(data.puzzles)) return null;
            return data.puzzles.filter((p): p is DbPuzzle => Boolean(p && typeof p === 'object'));
        }

        const result = await this.executeQuery('SELECT data FROM puzzles ORDER BY updated_at DESC');

        if (result && !getSqlErrors(result).length && result.results?.[0]?.rows) {
            const puzzles = result.results[0].rows
                .map((row): DbPuzzle | null => {
                    try {
                        return JSON.parse(String(row[0])) as DbPuzzle;
                    } catch (e) {
                        console.error('[DB Sync] Failed to parse puzzle data:', e);
                        return null;
                    }
                })
                .filter((item): item is DbPuzzle => item !== null);

            console.log('[DB Sync] Loaded puzzles from remote:', puzzles.length);
            return puzzles;
        }

        return null;
    }

    async savePuzzles(puzzles: DbPuzzle[]): Promise<boolean> {
        if (!this.enabled) return false;

        if (this.provider === 'custom_rest') {
            return this.restPush({ type: 'puzzles', puzzles });
        }

        try {
            const now = Date.now();
            const statements: DbStatement[] = [];

            for (const puzzle of puzzles) {
                const postObj = puzzle.post && typeof puzzle.post === 'object' ? (puzzle.post as { id?: unknown }) : null;
                const puzzleId = String(postObj?.id ?? puzzle.id ?? puzzle.postId ?? '').trim();
                if (!puzzleId) continue;
                const data = JSON.stringify(puzzle);
                const isDeleted = puzzle.is_deleted ? 1 : 0;
                statements.push({
                    q: `INSERT INTO puzzles (id, data, updated_at, is_deleted) VALUES (?, ?, ?, ?)
                        ON CONFLICT(id) DO UPDATE SET
                            data = excluded.data,
                            updated_at = excluded.updated_at,
                            is_deleted = excluded.is_deleted
                        WHERE MAX(
                            COALESCE(json_extract(excluded.data, '$.change'), 0),
                            COALESCE((julianday(json_extract(excluded.data, '$.lastUpdated')) - 2440587.5) * 86400000, 0)
                        ) >= MAX(
                            COALESCE(json_extract(puzzles.data, '$.change'), 0),
                            COALESCE((julianday(json_extract(puzzles.data, '$.lastUpdated')) - 2440587.5) * 86400000, 0)
                        )`,
                    params: [puzzleId, data, now, isDeleted],
                });
            }

            if (statements.length > 0) {
                const result = await this.executeBatch(statements);
                if (!result || getSqlErrors(result).length) return false;
            }
            console.log('[DB Sync] Saved puzzles to remote:', puzzles.length);
            return true;
        } catch (error) {
            console.error('[DB Sync] Failed to save puzzles:', error);
            return false;
        }
    }

    async syncFavorites(localFavorites: DbFavorite[]): Promise<DbFavorite[]> {
        if (!this.enabled) return localFavorites;

        const remoteFavorites = await this.getFavorites();
        if (!remoteFavorites) {
            throw new Error('Unable to read favorites from the configured database');
        }

        const merged = mergeFavorites(localFavorites, remoteFavorites);
        if (!areFavoritesEqual(merged, remoteFavorites) && !(await this.saveFavorites(merged))) {
            throw new Error('Unable to save merged favorites to the configured database');
        }
        console.log('[DB Sync] Favorites synced, total:', merged.length);
        return merged;
    }

    async syncPuzzles(localPuzzles: DbPuzzle[]): Promise<DbPuzzle[]> {
        if (!this.enabled) return localPuzzles;

        const remotePuzzles = await this.getPuzzles();
        if (!remotePuzzles) {
            throw new Error('Unable to read puzzles from the configured database');
        }

        const merged = optimizePuzzles(mergePuzzleLists(remotePuzzles, localPuzzles)) as DbPuzzle[];
        if (!arePuzzlesEqual(merged, remotePuzzles) && !(await this.savePuzzles(merged))) {
            throw new Error('Unable to save merged puzzles to the configured database');
        }
        console.log('[DB Sync] Puzzles synced, total:', merged.length);
        return merged;
    }
}

export const dbSync = new DbSync();
