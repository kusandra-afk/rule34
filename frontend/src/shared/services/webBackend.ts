import { getWebCredentials } from './webCreds';
import { dbSync } from './dbSync';
import { activeOnly } from './webSyncMerge';

type JsonObject = Record<string, unknown>;

interface SafeScreenRecord {
  filename: string;
  blob: Blob;
}

const SAFE_SCREEN_DB = 'r34_web_safe_screen';
const SAFE_SCREEN_STORE = 'files';
const SAFE_SCREEN_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp',
  '.mp4', '.webm', '.mov', '.ogg', '.m4v',
]);
const SAFE_SCREEN_VIDEO_EXTENSIONS = new Set(['.mp4', '.webm', '.mov', '.ogg', '.m4v']);
const safeScreenUrls = new Map<string, string>();
const DB_SYNC_CACHE_MS = 15_000;
const dbSyncCache = new Map<string, number>();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function readStored<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(`r34_web_${key}`);
    return value ? (JSON.parse(value) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStored<T>(key: string, value: T): void {
  localStorage.setItem(`r34_web_${key}`, JSON.stringify(value));
}

function requestBody(init?: RequestInit): JsonObject {
  if (typeof init?.body !== 'string') return {};
  try {
    const parsed = JSON.parse(init.body) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as JsonObject)
      : {};
  } catch {
    return {};
  }
}

function methodOf(init?: RequestInit): string {
  return (init?.method || 'GET').toUpperCase();
}

function allowedSettings(settings: JsonObject): JsonObject {
  const excludedPrefixes = [
    'r34_web_',
    'r34_duration_',
    'r34_tagtype_',
    'r34_puzzle_',
    'r34_solved_',
    'r34_tagcnt_',
    'r34_r34_',
    'r34_style_before',
    'r34_settings_dirty',
  ];
  const excludedKeys = new Set(['r34_active_tags', 'r34_excluded_tags_set']);
  return Object.fromEntries(
    Object.entries(settings).filter(
      ([key]) =>
        key.startsWith('r34_') &&
        !excludedKeys.has(key) &&
        !excludedPrefixes.some((prefix) => key.startsWith(prefix)),
    ),
  );
}

function rule34ApiUrl(params: Record<string, string>): string {
  const url = new URL('https://api.rule34.xxx/index.php');
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
  const credentials = getWebCredentials();
  const page = url.searchParams.get('page');
  if (credentials && (page === 'dapi' || page === 'favorites')) {
    url.searchParams.set('user_id', credentials.user_id);
    url.searchParams.set('api_key', credentials.api_key);
  }
  return url.toString();
}

async function fetchPostById(id: string): Promise<Record<string, unknown> | null> {
  try {
    const response = await fetch(
      rule34ApiUrl({
        page: 'dapi',
        s: 'post',
        q: 'index',
        id,
        json: '1',
        fields: 'tag_info',
      }),
      { cache: 'no-store' },
    );
    if (!response.ok) return null;
    const data = (await response.json()) as unknown;
    return Array.isArray(data) && data[0] && typeof data[0] === 'object'
      ? (data[0] as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

async function fetchRemoteFavorites(): Promise<unknown[] | null> {
  const credentials = getWebCredentials();
  if (!credentials) return null;
  try {
    const response = await fetch(
      rule34ApiUrl({
        page: 'dapi',
        s: 'post',
        q: 'index',
        tags: `fav:${credentials.user_id}`,
        json: '1',
        limit: '1000',
        fields: 'tag_info',
      }),
      { cache: 'no-store' },
    );
    if (!response.ok) return null;
    const data = (await response.json()) as unknown;
    return Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

async function mapInBatches<T, R>(
  values: T[],
  batchSize: number,
  callback: (value: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  for (let index = 0; index < values.length; index += batchSize) {
    const batch = values.slice(index, index + batchSize);
    results.push(...(await Promise.all(batch.map(callback))));
  }
  return results;
}

function activeFavorites(): JsonObject[] {
  return activeOnly(readStored<JsonObject[]>('my_favorites', []));
}

function dbSyncCacheKey(kind: string): string {
  return `${kind}:${dbSync.provider}:${dbSync.url}`;
}

function isDbSyncCached(kind: string): boolean {
  const lastSync = dbSyncCache.get(dbSyncCacheKey(kind)) || 0;
  return Date.now() - lastSync < DB_SYNC_CACHE_MS;
}

function markDbSyncCached(kind: string): void {
  dbSyncCache.set(dbSyncCacheKey(kind), Date.now());
}

async function syncWebFavorites(force = false): Promise<string | null> {
  if (!dbSync.enabled || (!force && isDbSyncCached('favorites'))) return null;
  const stored = readStored<JsonObject[]>('my_favorites', []);
  const local = stored
    .filter((item) => item && item.id !== undefined && item.id !== null)
    .map((item) => ({
      id: String(item.id),
      change: Number(item.change) || 0,
      is_deleted: Number(item.is_deleted) || 0,
    }));

  try {
    const merged = await dbSync.syncFavorites(local);
    const byId = new Map<string, JsonObject>();
    stored.forEach((item) => {
      if (item && item.id !== undefined && item.id !== null) byId.set(String(item.id), item);
    });
    merged.forEach((item) => {
      const id = String(item.id);
      byId.set(id, {
        ...(byId.get(id) || {}),
        id,
        change: Number(item.change) || 0,
        is_deleted: Number(item.is_deleted) || 0,
      });
    });
    writeStored('my_favorites', Array.from(byId.values()));
    markDbSyncCached('favorites');
    return null;
  } catch (error) {
    console.error('[Web Backend] Favorites database sync failed:', error);
    return error instanceof Error ? error.message : String(error);
  }
}

async function syncWebPuzzles(force = false): Promise<string | null> {
  if (!dbSync.enabled || (!force && isDbSyncCached('puzzles'))) return null;
  const stored = readStored<JsonObject[]>('puzzle_completed', []);
  try {
    const merged = await dbSync.syncPuzzles(stored);
    writeStored('puzzle_completed', merged);
    markDbSyncCached('puzzles');
    return null;
  } catch (error) {
    console.error('[Web Backend] Puzzle database sync failed:', error);
    return error instanceof Error ? error.message : String(error);
  }
}

function openSafeScreenDb(): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(SAFE_SCREEN_DB, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(SAFE_SCREEN_STORE)) {
        request.result.createObjectStore(SAFE_SCREEN_STORE, { keyPath: 'filename' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('safe_screen_db_open_failed'));
  });
}

async function readSafeScreenFile(filename: string): Promise<SafeScreenRecord | null> {
  const db = await openSafeScreenDb();
  return new Promise<SafeScreenRecord | null>((resolve, reject) => {
    const request = db.transaction(SAFE_SCREEN_STORE).objectStore(SAFE_SCREEN_STORE).get(filename);
    request.onsuccess = () => resolve((request.result as SafeScreenRecord | undefined) || null);
    request.onerror = () => reject(request.error || new Error('safe_screen_read_failed'));
  }).finally(() => db.close());
}

async function listSafeScreenFiles(): Promise<SafeScreenRecord[]> {
  const db = await openSafeScreenDb();
  return new Promise<SafeScreenRecord[]>((resolve, reject) => {
    const request = db.transaction(SAFE_SCREEN_STORE).objectStore(SAFE_SCREEN_STORE).getAll();
    request.onsuccess = () => resolve((request.result as SafeScreenRecord[]) || []);
    request.onerror = () => reject(request.error || new Error('safe_screen_list_failed'));
  }).finally(() => db.close());
}

async function saveSafeScreenFile(record: SafeScreenRecord): Promise<void> {
  const db = await openSafeScreenDb();
  await new Promise<void>((resolve, reject) => {
    const request = db.transaction(SAFE_SCREEN_STORE, 'readwrite')
      .objectStore(SAFE_SCREEN_STORE)
      .put(record);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error || new Error('safe_screen_save_failed'));
  }).finally(() => db.close());
}

async function deleteSafeScreenFile(filename: string): Promise<void> {
  const db = await openSafeScreenDb();
  await new Promise<void>((resolve, reject) => {
    const request = db.transaction(SAFE_SCREEN_STORE, 'readwrite')
      .objectStore(SAFE_SCREEN_STORE)
      .delete(filename);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error || new Error('safe_screen_delete_failed'));
  }).finally(() => db.close());
}

function safeScreenFileInfo(record: SafeScreenRecord): JsonObject {
  let url = safeScreenUrls.get(record.filename);
  if (!url) {
    url = URL.createObjectURL(record.blob);
    safeScreenUrls.set(record.filename, url);
  }
  const extension = record.filename.slice(record.filename.lastIndexOf('.')).toLowerCase();
  return {
    filename: record.filename,
    url,
    type: SAFE_SCREEN_VIDEO_EXTENSIONS.has(extension) ? 'video' : 'image',
  };
}

function safeFilename(name: string): string {
  return name.replace(/[^\w.-]/g, '_').replace(/^\.+/, '') || `upload_${Date.now()}`;
}

async function saveUploadedFile(init?: RequestInit): Promise<Response> {
  if (!(init?.body instanceof FormData)) return jsonResponse({ ok: false, error: 'Файл не выбран' }, 400);
  const file = init.body.get('file');
  if (!(file instanceof Blob) || !('name' in file)) {
    return jsonResponse({ ok: false, error: 'Файл не выбран' }, 400);
  }
  const filename = safeFilename(String((file as File).name || ''));
  const extension = filename.slice(filename.lastIndexOf('.')).toLowerCase();
  if (!SAFE_SCREEN_EXTENSIONS.has(extension)) {
    return jsonResponse({ ok: false, error: 'Недопустимый тип файла. Разрешены только изображения и видео.' }, 400);
  }
  await saveSafeScreenFile({ filename, blob: file });
  const record = await readSafeScreenFile(filename);
  return jsonResponse({ ok: true, file: record ? safeScreenFileInfo(record) : null });
}

async function safeScreenRequest(url: URL, init?: RequestInit): Promise<Response> {
  if (url.pathname === '/api/safe-screen/files' && methodOf(init) === 'GET') {
    const files = await listSafeScreenFiles();
    const items = files.map(safeScreenFileInfo);
    return jsonResponse({ ok: true, files: items, count: items.length });
  }
  if (url.pathname === '/api/safe-screen/upload' && methodOf(init) === 'POST') {
    return saveUploadedFile(init);
  }
  if (url.pathname === '/api/safe-screen/delete' && ['POST', 'DELETE'].includes(methodOf(init))) {
    const body = requestBody(init);
    const filename = String(body.filename || url.searchParams.get('filename') || '').split(/[\\/]/).pop() || '';
    if (!filename) return jsonResponse({ ok: false, error: 'Filename is required' }, 400);
    const existing = await readSafeScreenFile(filename);
    if (!existing) return jsonResponse({ ok: false, error: 'File not found' }, 404);
    await deleteSafeScreenFile(filename);
    const objectUrl = safeScreenUrls.get(filename);
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    safeScreenUrls.delete(filename);
    return jsonResponse({ ok: true, filename });
  }
  if (url.pathname.startsWith('/safe_screen/')) {
    const filename = decodeURIComponent(url.pathname.slice('/safe_screen/'.length));
    const record = await readSafeScreenFile(filename);
    if (!record) return jsonResponse({ ok: false, error: 'File not found' }, 404);
    return new Response(record.blob, {
      headers: { 'Content-Type': record.blob.type || 'application/octet-stream' },
    });
  }
  return jsonResponse({ ok: false, error: 'not_found' }, 404);
}

async function handlePuzzleCompleted(url: URL, init?: RequestInit): Promise<Response> {
  let puzzles = readStored<JsonObject[]>('puzzle_completed', []);
  if (methodOf(init) === 'GET') {
    const syncError = await syncWebPuzzles();
    puzzles = readStored<JsonObject[]>('puzzle_completed', []);
    const includeDeleted = ['1', 'true', 'yes'].includes(
      (url.searchParams.get('includeDeleted') || '').toLowerCase(),
    );
    return jsonResponse({
      ok: true,
      puzzles: includeDeleted ? puzzles : puzzles.filter((puzzle) => Number(puzzle.is_deleted || 0) === 0),
      ...(syncError ? { syncError } : {}),
    });
  }

  const body = requestBody(init);
  if (body.action === 'delete' || body.action === 'restore') {
    const id = String(body.postId || body.id || '');
    const puzzle = puzzles.find((entry) => String(entry.postId || entry.id || '') === id);
    if (!puzzle) return jsonResponse({ ok: false, error: 'puzzle_not_found' }, 404);
    puzzle.is_deleted = body.action === 'restore' ? 0 : 1;
    puzzle.change = Date.now();
    if (body.action === 'restore') delete puzzle.deleted_at;
    writeStored('puzzle_completed', puzzles);
    const syncError = await syncWebPuzzles(true);
    puzzles = readStored<JsonObject[]>('puzzle_completed', []);
    return jsonResponse({
      ok: true,
      remaining: puzzles.filter((entry) => Number(entry.is_deleted || 0) === 0).length,
      action: body.action,
      ...(syncError ? { syncError } : {}),
    });
  }
  if (!Array.isArray(body.puzzles)) return jsonResponse({ ok: false, error: 'Invalid puzzles format' }, 400);
  writeStored('puzzle_completed', body.puzzles);
  const syncError = await syncWebPuzzles(true);
  return jsonResponse({ ok: true, ...(syncError ? { syncError } : {}) });
}

async function handleFavorites(url: URL, init?: RequestInit): Promise<Response> {
  const body = requestBody(init);
  if (url.pathname === '/api/my-favorites') {
    if (methodOf(init) === 'GET') {
      const syncError = await syncWebFavorites();
      return jsonResponse({
        ok: true,
        favorites: activeFavorites(),
        ...(syncError ? { syncError } : {}),
      });
    }
    const postId = String(body.postId || '');
    const action = String(body.action || '');
    if (!postId || !['add', 'delete'].includes(action)) {
      return jsonResponse({ ok: false, error: 'Missing postId or action' }, 400);
    }
    const favorites = readStored<JsonObject[]>('my_favorites', []);
    const index = favorites.findIndex((entry) => String(entry.id) === postId);
    const existing = index >= 0 ? favorites[index] : { id: postId };
    const postData =
      body.postData && typeof body.postData === 'object' && !Array.isArray(body.postData)
        ? (body.postData as JsonObject)
        : {};
    const updated = {
      ...existing,
      ...postData,
      id: postId,
      is_deleted: action === 'add' ? 0 : 1,
      change: Date.now(),
    };
    if (index >= 0) favorites.splice(index, 1);
    favorites.unshift(updated);
    writeStored('my_favorites', favorites);
    const syncError = await syncWebFavorites(true);
    return jsonResponse({
      ok: true,
      favoritesCount: activeFavorites().length,
      ...(syncError ? { syncError } : {}),
    });
  }

  if (url.pathname === '/api/favorites' && methodOf(init) === 'GET') {
    if (!getWebCredentials()) return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
    const remote = await fetchRemoteFavorites();
    return jsonResponse(remote || activeFavorites());
  }

  if (url.pathname === '/api/enrich-favorites' && methodOf(init) === 'POST') {
    if (!Array.isArray(body.ids)) return jsonResponse({ ok: false, error: 'Invalid IDs list' }, 400);
    const ids = body.ids.map((id) => String(id));
    const remote = await fetchRemoteFavorites();
    const postsById = new Map<string, Record<string, unknown>>();
    for (const post of remote || []) {
      if (post && typeof post === 'object' && 'id' in post) {
        postsById.set(String((post as Record<string, unknown>).id), post as Record<string, unknown>);
      }
    }
    const missingIds = ids.filter((id) => !postsById.has(id));
    const fetched = await mapInBatches(missingIds, 6, async (id) => [id, await fetchPostById(id)] as const);
    fetched.forEach(([id, post]) => {
      if (post) postsById.set(id, post);
    });
    const posts = ids.map((id) => {
      const post = postsById.get(id);
      return post ? { ...post, id: post.id || id } : { id, api_failed: true };
    });
    return jsonResponse({ ok: true, posts });
  }

  if (url.pathname === '/api/favorite' && methodOf(init) === 'POST') {
    const postId = String(body.postId || '');
    const action = String(body.action || '');
    if (!postId || !['add', 'delete'].includes(action)) {
      return jsonResponse({ ok: false, error: 'Missing postId or action' }, 400);
    }
    try {
      const response = await fetch(
        rule34ApiUrl({
          page: 'dapi',
          s: 'favorite',
          q: action,
          id: postId,
        }),
        { cache: 'no-store' },
      );
      if (!response.ok) return jsonResponse({ ok: false, error: 'web_backend_unavailable' }, 503);
      return jsonResponse({ ok: true, verified: true });
    } catch {
      return jsonResponse({ ok: false, error: 'web_backend_unavailable' }, 503);
    }
  }

  return jsonResponse({ ok: false, error: 'not_found' }, 404);
}

async function videoDurationFromMedia(url: string): Promise<number | null> {
  if (typeof document === 'undefined') return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || !parsed.hostname.toLowerCase().endsWith('.rule34.xxx')) return null;
  } catch {
    return null;
  }
  return new Promise((resolve) => {
    const video = document.createElement('video');
    const timeout = window.setTimeout(() => finish(null), 8000);
    const finish = (duration: number | null) => {
      window.clearTimeout(timeout);
      video.removeAttribute('src');
      video.load();
      resolve(duration);
    };
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      const duration = Number(video.duration);
      finish(Number.isFinite(duration) && duration > 0 ? duration : null);
    };
    video.onerror = () => finish(null);
    video.src = url;
  });
}

async function handleVideoDurations(init?: RequestInit): Promise<Response> {
  const body = requestBody(init);
  if (!Array.isArray(body.items)) return jsonResponse({ ok: false, error: 'Invalid items' }, 400);
  const items = body.items.slice(0, 100) as Array<{ id?: unknown; url?: unknown }>;
  const durations: Record<string, number> = {};
  await mapInBatches(items, 6, async (item) => {
      const id = String(item.id || '').trim();
      const url = String(item.url || '').trim();
      if (!id || !url) return null;
      const post = await fetchPostById(id);
      const apiDuration = Number(post?.duration || post?.duration_seconds);
      const duration =
        Number.isFinite(apiDuration) && apiDuration > 0
          ? apiDuration
          : await videoDurationFromMedia(url);
      if (duration) durations[id] = Math.round(duration * 100) / 100;
      return null;
    });
  return jsonResponse({ ok: true, durations });
}

export async function handleWebBackendRequest(path: string, init?: RequestInit): Promise<Response> {
  const url = new URL(path, typeof location === 'undefined' ? 'https://static.invalid/' : location.href);
  const method = methodOf(init);
  try {
    if (url.pathname === '/api/app-language') {
      if (method === 'GET') {
        return jsonResponse({ ok: true, lang: readStored('app_language', 'ru') });
      }
      const lang = String(requestBody(init).lang || '').trim().toLowerCase();
      if (!['ru', 'en'].includes(lang)) return jsonResponse({ ok: false, error: 'unsupported_language' }, 400);
      writeStored('app_language', lang);
      return jsonResponse({ ok: true, lang });
    }
    if (url.pathname === '/api/settings') {
      if (method === 'GET') {
        return jsonResponse({ ok: true, settings: allowedSettings(readStored('settings', {})) });
      }
      const settings = requestBody(init).settings;
      if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
        return jsonResponse({ ok: false, error: 'Invalid settings format' }, 400);
      }
      const sanitized = allowedSettings(settings as JsonObject);
      writeStored('settings', sanitized);
      return jsonResponse({ ok: true, settings: sanitized });
    }
    if (url.pathname === '/api/excluded-tags') {
      if (method === 'GET') return jsonResponse({ ok: true, tags: readStored('excluded_tags', []) });
      const tags = requestBody(init).tags;
      if (!Array.isArray(tags)) return jsonResponse({ ok: false, error: 'Invalid tags format' }, 400);
      writeStored('excluded_tags', tags);
      return jsonResponse({ ok: true, tags });
    }
    if (url.pathname === '/api/sync-config') {
      if (method === 'GET') {
        return jsonResponse({
          ok: true,
          config: readStored('sync_config', { provider: 'libsql', url: '', token: '', enabled: null }),
        });
      }
      const body = requestBody(init);
      const config = {
        provider: body.provider === 'custom_rest' ? 'custom_rest' : 'libsql',
        url: String(body.url || body.turso_url || '').trim(),
        token: String(body.token || body.turso_token || '').trim(),
        enabled: typeof body.enabled === 'boolean' ? body.enabled : null,
      };
      writeStored('sync_config', config);
      return jsonResponse({ ok: true, config });
    }
    if (url.pathname === '/api/sync-test') {
      return jsonResponse({ ok: false, error: 'web_backend_unavailable' }, 503);
    }
    if (url.pathname === '/api/puzzle-completed') return handlePuzzleCompleted(url, init);
    if (
      url.pathname === '/api/my-favorites' ||
      url.pathname === '/api/favorites' ||
      url.pathname === '/api/favorite' ||
      url.pathname === '/api/enrich-favorites'
    ) {
      return handleFavorites(url, init);
    }
    if (url.pathname === '/api/video-durations') return handleVideoDurations(init);
    if (url.pathname.startsWith('/api/safe-screen/') || url.pathname.startsWith('/safe_screen/')) {
      return safeScreenRequest(url, init);
    }
    if (
      url.pathname === '/api/game/classify' ||
      url.pathname === '/api/game/prefetch' ||
      url.pathname === '/api/rooms/announce' ||
      url.pathname === '/api/rooms/list' ||
      url.pathname === '/api/rooms/unannounce'
    ) {
      return jsonResponse({ ok: false, error: 'web_backend_unavailable' }, 503);
    }
    return jsonResponse({ ok: false, error: 'not_found' }, 404);
  } catch {
    return jsonResponse({ ok: false, error: 'web_backend_error' }, 500);
  }
}
