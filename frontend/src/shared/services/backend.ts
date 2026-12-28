import { IS_WEB } from '../runtime';
import { handleWebBackendRequest } from './webBackend';

const WEB_WORKER_PATHS = new Set([
  '/api/game/classify',
  '/api/game/prefetch',
]);

const SHARED_ROOM_PATHS = new Set([
  '/api/rooms/announce',
  '/api/rooms/list',
  '/api/rooms/unannounce',
]);

export function resolveWorkerApiUrl(path: string, isWebRuntime = IS_WEB): string | null {
  const pathname = path.split('?')[0];
  if (!SHARED_ROOM_PATHS.has(pathname) && !(isWebRuntime && WEB_WORKER_PATHS.has(pathname))) {
    return null;
  }

  const apiBase = import.meta.env.VITE_API_BASE?.trim() ||
    (SHARED_ROOM_PATHS.has(pathname)
      ? 'https://rule34-gallery-api.rule34-gallery.workers.dev'
      : '');
  return apiBase ? new URL(path, apiBase).toString() : null;
}

export function apiCredentials(path: string, isWebRuntime = IS_WEB): RequestCredentials {
  return resolveWorkerApiUrl(path, isWebRuntime) ? 'omit' : 'same-origin';
}

export function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  const workerUrl = resolveWorkerApiUrl(path);
  if (workerUrl) return fetch(workerUrl, init);

  if (!IS_WEB) return fetch(path, init);
  return handleWebBackendRequest(path, init);
}
