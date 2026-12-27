/**
 * Rule34 API & Flask proxy client.
 * 1:1 port of R34/static/js/api.js
 */

import type { Post } from '../types/index';
import { IS_WEB } from '../runtime';
import { getWebCredentials } from './webCreds';
import { apiFetch } from './backend';

export interface TagWithType {
  name: string;
  type: string | null;
}

export interface AutocompleteItem {
  label?: string;
  value?: string;
  type?: string;
  [key: string]: unknown;
}

export interface NormalizedPost extends Post {
  tagsWithTypes?: TagWithType[];
}

export type PostsArray = NormalizedPost[] & { rawCount?: number };

export interface Rule34ApiError extends Error {
  isAuth?: boolean;
  isRateLimit?: boolean;
  isTimeout?: boolean;
  isNetwork?: boolean;
  retryAfterMs?: number;
  responseText?: string;
  originalError?: unknown;
}

export function proxyUrl(url: string): string {
  if (IS_WEB) {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || !parsed.hostname.toLowerCase().endsWith('.rule34.xxx')) {
      throw new Error('Only HTTPS *.rule34.xxx URLs are allowed in web mode');
    }
    if (parsed.hostname.toLowerCase() === 'api.rule34.xxx') {
      const page = parsed.searchParams.get('page');
      if (page === 'dapi' || page === 'favorites') {
        const credentials = getWebCredentials();
        if (credentials) {
          parsed.searchParams.set('user_id', credentials.user_id);
          parsed.searchParams.set('api_key', credentials.api_key);
        }
      }
    }
    return parsed.toString();
  }
  return '/proxy?url=' + encodeURIComponent(url);
}

const DEFAULT_AUX_TIMEOUT_MS = 10_000;

function createAbortError(): Error {
  const err = new Error('Aborted');
  err.name = 'AbortError';
  return err;
}

function createRequestSignal(
  timeoutMs: number,
  externalSignal?: AbortSignal
): { signal: AbortSignal; cleanup: () => void; didTimeout: () => boolean } {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort();
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timeoutId = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  return {
    signal: controller.signal,
    didTimeout: () => timedOut && !externalSignal?.aborted,
    cleanup: () => {
      window.clearTimeout(timeoutId);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    },
  };
}

function delayWithSignal(ms: number, externalSignal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (externalSignal?.aborted) {
      reject(createAbortError());
      return;
    }
    const timer = window.setTimeout(() => {
      if (externalSignal) externalSignal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(createAbortError());
    };
    if (externalSignal) {
      externalSignal.addEventListener('abort', onAbort, { once: true });
    }
  });
}

const inFlightTagCountRequests = new Map<string, Promise<number | '?'>>();

export async function fetchTagCount(tag: string, signal?: AbortSignal): Promise<number | '?'> {
  if (!tag) return 0;
  const trimmed = tag.trim();
  if (!trimmed) return 0;
  if (signal?.aborted) return '?';

  const reqKey = trimmed.toLowerCase();
  if (!signal) {
    const existing = inFlightTagCountRequests.get(reqKey);
    if (existing) return existing;
  }

  const fetchPromise = (async (): Promise<number | '?'> => {
    const req = createRequestSignal(DEFAULT_AUX_TIMEOUT_MS, signal);
    try {
      const resp = await fetch(
        proxyUrl(
          `https://api.rule34.xxx/index.php?page=dapi&s=post&q=index&tags=${encodeURIComponent(trimmed)}&limit=0`
        ),
        { signal: req.signal, cache: 'no-store' }
      );
      if (resp.status === 429 || resp.status === 403) {
        console.warn(`[Rule34 API] Rate limit (${resp.status}) when fetching count for tag "${trimmed}"`);
        return '?';
      }
      const xmlStr = await resp.text();
      const lowerXml = xmlStr.toLowerCase();
      if (!xmlStr.includes('<posts') && (lowerXml.includes('cloudflare') || lowerXml.includes('rate limit') || lowerXml.includes('<html'))) {
        console.warn(`[Rule34 API] Cloudflare rate limit page received for tag count "${trimmed}"`);
        return '?';
      }
      const match = xmlStr.match(/<posts\s+count="(\d+)"/i);
      return match ? parseInt(match[1], 10) : 0;
    } catch (e) {
      if ((e as Error)?.name === 'AbortError' && signal?.aborted) {
        throw e;
      }
      console.error(`[Rule34 API] Error fetching count for tag "${trimmed}":`, e);
      return '?';
    } finally {
      req.cleanup();
      if (!signal) {
        inFlightTagCountRequests.delete(reqKey);
      }
    }
  })();

  if (!signal) {
    inFlightTagCountRequests.set(reqKey, fetchPromise);
  }
  return fetchPromise;
}

const inFlightAutocomplete = new Map<string, Promise<AutocompleteItem[]>>();

function isRateLimitResponse(textOrStatus: string | number, text?: string): boolean {
  if (typeof textOrStatus === 'number') {
    return textOrStatus === 429 || textOrStatus === 403 || textOrStatus >= 500;
  }
  const lowerText = (text || textOrStatus || '').toLowerCase();
  return (
    lowerText.includes('cloudflare') ||
    lowerText.includes('rate limit') ||
    lowerText.includes('retry later') ||
    lowerText.includes('maintenance') ||
    lowerText.includes('api устал') ||
    lowerText.includes('too many requests') ||
    lowerText.includes('service unavailable') ||
    lowerText.includes('temporarily unavailable') ||
    lowerText.includes('<!doctype') ||
    lowerText.includes('<html') ||
    lowerText.includes('<script')
  );
}

function getRetryAfterMs(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return seconds * 1000;
  }
  const retryAt = Date.parse(value);
  return Number.isNaN(retryAt) ? null : Math.max(0, retryAt - Date.now());
}

export async function fetchAutocomplete(
  query: string,
  prefix = '',
  signal?: AbortSignal
): Promise<AutocompleteItem[]> {
  if (!query) return [];
  const trimmed = query.trim();
  if (!trimmed) return [];
  if (signal?.aborted) throw createAbortError();

  const words = trimmed.split(/\s+/);
  const key = words[words.length - 1].toLowerCase();
  if (!key) return [];

  const reqKey = prefix ? `${prefix}:${key}` : key;
  if (!signal) {
    const inflight = inFlightAutocomplete.get(reqKey);
    if (inflight) return inflight;
  }

  const reqPromise = (async (): Promise<AutocompleteItem[]> => {
    const req = createRequestSignal(DEFAULT_AUX_TIMEOUT_MS, signal);
    try {
      const searchQuery = prefix ? `${prefix}:${key}` : key;
      const resp = await fetch(
        proxyUrl(`https://api.rule34.xxx/autocomplete.php?q=${encodeURIComponent(searchQuery)}`),
        { signal: req.signal, cache: 'no-store' }
      );
      if (isRateLimitResponse(resp.status)) {
        console.warn(`[Rule34 API] Rate limit (${resp.status}) on autocomplete for query "${key}"`);
        return [];
      }
      const text = await resp.text();
      if (isRateLimitResponse(text)) {
        console.warn(`[Rule34 API] Cloudflare rate limit on autocomplete for query "${key}"`);
        return [];
      }
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(text);
      } catch {
        const firstBracket = text.indexOf('[');
        const lastBracket = text.lastIndexOf(']');
        if (firstBracket !== -1 && lastBracket > firstBracket) {
          try {
            parsed = JSON.parse(text.slice(firstBracket, lastBracket + 1));
          } catch (e2) {
            console.error('Error parsing autocomplete json slice:', e2);
          }
        }
      }

      if (!Array.isArray(parsed)) return [];
      return (parsed as AutocompleteItem[]).map((item) => {
        if (!item || typeof item !== 'object') return item;
        const next: AutocompleteItem = { ...item };
        if (typeof next.value === 'string' && next.value.includes('&')) {
          next.value = decodeHtmlEntities(next.value);
        }
        if (typeof next.label === 'string' && next.label.includes('&')) {
          next.label = decodeHtmlEntities(next.label);
        }
        return next;
      });
    } catch (e) {
      if ((e as Error)?.name === 'AbortError' && signal?.aborted) {
        throw e;
      }
      console.error('[Rule34 API] Autocomplete load error:', e);
      return [];
    } finally {
      req.cleanup();
      if (!signal) {
        inFlightAutocomplete.delete(reqKey);
      }
    }
  })();

  if (!signal) {
    inFlightAutocomplete.set(reqKey, reqPromise);
  }
  return reqPromise;
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

function decodeHtmlEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (match, entity: string) => {
    const lower = entity.toLowerCase();
    if (lower in NAMED_ENTITIES) return NAMED_ENTITIES[lower];
    if (lower.startsWith('#x')) {
      const code = parseInt(lower.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    if (lower.startsWith('#')) {
      const code = parseInt(lower.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return match;
  });
}

function normalizeTagObject(tag: unknown): TagWithType {
  if (typeof tag === 'string') return { name: tag, type: null };
  if (tag && typeof tag === 'object') {
    const obj = tag as Record<string, unknown>;
    const name = String(obj.tag || obj.name || obj.value || '');
    const type = (obj.type || obj.category || null) as string | null;
    return { name, type };
  }
  return { name: '', type: null };
}

function normalizePostFromApi(post: unknown): NormalizedPost {
  if (!post || typeof post !== 'object') {
    return { id: '' };
  }
  const obj = post as Record<string, unknown>;
  const normalized: NormalizedPost = { id: '', ...obj };

  const rawTagInfo = Array.isArray(obj.tag_info) ? obj.tag_info : null;
  const rawTagsWithTypes = Array.isArray(obj.tags_with_types) ? obj.tags_with_types : null;
  const rawTags = Array.isArray(obj.tags)
    ? obj.tags
    : typeof obj.tags === 'string'
      ? obj.tags.split(' ').filter(Boolean)
      : null;

  if (!normalized.tagsWithTypes || normalized.tagsWithTypes.length === 0) {
    const source = rawTagInfo || rawTagsWithTypes || rawTags;
    if (source) {
      normalized.tagsWithTypes = source.map(normalizeTagObject).filter((t) => t.name);
    }
  }

  if (!normalized.tags) {
    if (normalized.tagsWithTypes && normalized.tagsWithTypes.length > 0) {
      normalized.tags = normalized.tagsWithTypes.map((t) => t.name).join(' ');
    } else if (rawTags && rawTags.length > 0) {
      normalized.tags = rawTags
        .map((tag) => normalizeTagObject(tag).name)
        .filter(Boolean)
        .join(' ');
    }
  }

  return normalized;
}

function parsePostsResponse(text: string): NormalizedPost[] {
  const trimmed = (text || '').trim();
  if (!trimmed) return [];

  const firstChar = trimmed[0];
  if (firstChar === '[' || firstChar === '{') {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) {
        return parsed.map(normalizePostFromApi);
      }
      if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        if (Array.isArray(obj.posts)) return obj.posts.map(normalizePostFromApi);
        if (Array.isArray(obj.post)) return obj.post.map(normalizePostFromApi);
        if (obj.post && typeof obj.post === 'object') return [normalizePostFromApi(obj.post)];
      }
    } catch (e) {
      console.error('[Rule34 API] Error parsing posts JSON:', e);
    }
  }

  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(trimmed, 'text/xml');
  const postEls = xmlDoc.getElementsByTagName('post');
  const posts: NormalizedPost[] = [];

  for (let i = 0; i < postEls.length; i++) {
    const postEl = postEls[i];
    const post: NormalizedPost = { id: '' };

    for (let j = 0; j < postEl.attributes.length; j++) {
      const attr = postEl.attributes[j];
      post[attr.name] = attr.value;
    }

    const tagsWithTypes: TagWithType[] = [];
    const tagEls = postEl.getElementsByTagName('tag');
    for (let k = 0; k < tagEls.length; k++) {
      const tagEl = tagEls[k];
      const tagName = tagEl.getAttribute('name');
      const tagType = tagEl.getAttribute('type');
      if (tagName) tagsWithTypes.push({ name: tagName, type: tagType });
    }

    post.tagsWithTypes = tagsWithTypes;
    if (tagsWithTypes.length > 0) {
      post.tags = tagsWithTypes.map((t) => t.name).join(' ');
    }
    posts.push(post);
  }

  return posts;
}

const GIF_FILE_URL_RE = /\.gif(?:[?#]|$)/i;
const GIF_ALIAS_TAGS = new Set(['gif', 'animated', 'animated_gif']);

export function isGifFileUrl(url?: string | null): boolean {
  if (!url) return false;
  return GIF_FILE_URL_RE.test(String(url).trim());
}

/**
 * Rule34 aliases `gif` / `animated` / `animated_gif`, and ~64% of posts tagged
 * `gif` (95-100% under `sort:score:desc`) are actually MP4 videos. Adding
 * `-video` pushes filtering server-side so pages return ~96-100% real GIFs
 * without hammering the API with empty client-filtered batches.
 */
function applyOnlyGifsQuery(rawQuery: string): string {
  const query = typeof rawQuery === 'string' ? rawQuery.trim() : '';
  const tokens = query ? query.split(/\s+/).filter(Boolean) : [];
  const lowerTokens = new Set(tokens.map((t) => t.toLowerCase()));

  const hasGifAlias = [...GIF_ALIAS_TAGS].some((alias) => lowerTokens.has(alias));
  if (!hasGifAlias) {
    tokens.push('gif');
  }
  if (!lowerTokens.has('-video') && !lowerTokens.has('video')) {
    tokens.push('-video');
  }
  return tokens.join(' ');
}

export interface GalleryQueryOptions {
  onlyGifs?: boolean;
  minLikes?: number;
  combineRandomLikes?: boolean;
}

export function buildGalleryQuery(
  rawQuery: string,
  sortBy: string,
  options: GalleryQueryOptions = {}
): { query: string; onlyGifsEnabled: boolean } {
  const onlyGifsEnabled =
    options.onlyGifs ?? localStorage.getItem('r34_only_gifs') === 'true';
  let query = typeof rawQuery === 'string' ? rawQuery.trim() : '';

  if (onlyGifsEnabled) {
    query = applyOnlyGifsQuery(query);
  }

  if (sortBy === 'new') {
    query = query ? `${query} sort:id:desc` : 'sort:id:desc';
  } else if (sortBy === 'popular') {
    query = query ? `${query} sort:score:desc` : 'sort:score:desc';
  } else if (sortBy === 'likes') {
    const savedMinLikes = localStorage.getItem('r34_min_likes');
    let minVal =
      typeof options.minLikes === 'number'
        ? options.minLikes
        : savedMinLikes !== null
          ? parseInt(savedMinLikes, 10)
          : 0;
    if (isNaN(minVal) || minVal < 0) minVal = 0;
    query = query
      ? `${query} score:>=${minVal} sort:score:asc`
      : `score:>=${minVal} sort:score:asc`;
  } else if (sortBy === 'random') {
    const combineEnabled =
      options.combineRandomLikes ??
      localStorage.getItem('r34_combine_random_likes') === 'true';
    if (combineEnabled) {
      const savedMinLikes = localStorage.getItem('r34_min_likes');
      let minVal =
        typeof options.minLikes === 'number'
          ? options.minLikes
          : savedMinLikes !== null
            ? parseInt(savedMinLikes, 10)
            : 0;
      if (isNaN(minVal) || minVal < 0) minVal = 0;
      query = query
        ? `${query} score:>=${minVal} sort:random`
        : `score:>=${minVal} sort:random`;
    } else {
      query = query ? `${query} sort:random` : 'sort:random';
    }
  }

  return { query, onlyGifsEnabled };
}

const inFlightTotalCount = new Map<string, Promise<number | null>>();

export async function fetchTotalCount(query: string, signal?: AbortSignal): Promise<number | null> {
  const key = (query || '').trim();
  if (signal?.aborted) throw createAbortError();

  if (!signal) {
    const inflight = inFlightTotalCount.get(key);
    if (inflight) return inflight;
  }

  const reqPromise = (async (): Promise<number | null> => {
    const req = createRequestSignal(DEFAULT_AUX_TIMEOUT_MS, signal);
    try {
      // limit=0 returns the XML header with total count and zero post payload.
      const xmlUrl = `https://api.rule34.xxx/index.php?page=dapi&s=post&q=index&tags=${encodeURIComponent(key)}&limit=0`;
      const xmlResp = await fetch(proxyUrl(xmlUrl), { signal: req.signal, cache: 'no-store' });
      if (xmlResp.status === 401) {
        const authError: Rule34ApiError = new Error('AUTH_REQUIRED');
        authError.isAuth = true;
        throw authError;
      }
      if (xmlResp.status === 403 || xmlResp.status === 429 || xmlResp.status >= 500) {
        console.warn(`[Rule34 API] Rate limit (${xmlResp.status}) while fetching total count; falling back to batch size`);
        return null;
      }
      const xmlStr = await xmlResp.text();
      const match = xmlStr.match(/<posts\s+count="(\d+)"/i);
      if (!match) return null;
      return parseInt(match[1], 10);
    } catch (rawErr) {
      const e = rawErr as Rule34ApiError;
      if (e?.name === 'AbortError' && signal?.aborted) {
        throw e;
      }
      if (e?.message === 'AUTH_REQUIRED' || e?.isAuth === true) {
        throw e;
      }
      console.warn('[Rule34 API] Error fetching total count:', e);
      return null;
    } finally {
      req.cleanup();
      if (!signal) {
        inFlightTotalCount.delete(key);
      }
    }
  })();

  if (!signal) {
    inFlightTotalCount.set(key, reqPromise);
  }
  return reqPromise;
}

const inFlightPosts = new Map<string, Promise<PostsArray>>();

function clonePostsArray(src: PostsArray): PostsArray {
  const copy: PostsArray = src.slice();
  copy.rawCount = src.rawCount ?? src.length;
  return copy;
}

export interface FetchPostsOptions {
  signal?: AbortSignal;
}

export async function fetchPosts(
  tagsQuery: string,
  popularOnly: boolean,
  page = 0,
  options: FetchPostsOptions = {}
): Promise<PostsArray> {
  const externalSignal = options.signal;
  if (externalSignal?.aborted) {
    throw createAbortError();
  }

  const apiLimit = parseInt(localStorage.getItem('r34_api_limit') || '40', 10);
  const apiTimeout = parseInt(localStorage.getItem('r34_api_timeout') || '15', 10) * 1000;
  const apiRetries = parseInt(localStorage.getItem('r34_api_retries') || '3', 10);
  const apiRetryDelay = parseInt(localStorage.getItem('r34_api_retry_delay') || '2', 10) * 1000;

  const limit = Math.min(Math.max(apiLimit, 1), 1000);
  let tagPart = tagsQuery ? tagsQuery.trim() : '';
  if (popularOnly) {
    tagPart = tagPart ? tagPart + ' score:>=100' : 'score:>=100';
  }

  const isRandomSort = /\bsort:random\b/i.test(tagPart);
  const reqKey = `${limit}|${page}|${tagPart}`;
  const canDedupe = !isRandomSort && !externalSignal;

  if (canDedupe) {
    const inflight = inFlightPosts.get(reqKey);
    if (inflight) {
      return inflight.then(clonePostsArray);
    }
  }

  let baseUrl = `https://api.rule34.xxx/index.php?page=dapi&s=post&q=index&tags=${encodeURIComponent(tagPart)}&limit=${limit}&json=1&fields=tag_info`;
  if (page > 0) baseUrl += `&pid=${page}`;

  const fetchWithRetry = async (attempt = 0): Promise<PostsArray> => {
    const req = createRequestSignal(apiTimeout, externalSignal);
    try {
      const attemptUrl =
        attempt > 0
          ? `${baseUrl}&cb=${Date.now()}-${attempt}`
          : baseUrl;

      const response = await fetch(proxyUrl(attemptUrl), {
        signal: req.signal,
        cache: 'no-store',
      });

      req.cleanup();

      if (response.status === 401) {
        const authErr: Rule34ApiError = new Error('AUTH_REQUIRED');
        authErr.isAuth = true;
        throw authErr;
      }

      if (response.status === 429 || response.status === 403) {
        const rateLimitError: Rule34ApiError = new Error('RATE_LIMIT');
        rateLimitError.isRateLimit = true;
        rateLimitError.retryAfterMs = getRetryAfterMs(response.headers.get('Retry-After')) ?? 60_000;
        throw rateLimitError;
      }

      if (isRateLimitResponse(response.status)) {
        if (attempt < apiRetries - 1) {
          await delayWithSignal(apiRetryDelay * (attempt + 1), externalSignal);
          return fetchWithRetry(attempt + 1);
        }
        const err: Rule34ApiError = new Error('RATE_LIMIT');
        err.isRateLimit = true;
        throw err;
      }

      const text = await response.text();
      const trimmed = (text || '').trim();
      if (!trimmed) {
        const contentType = (response.headers.get('content-type') || '').toLowerCase();
        if (response.ok && !contentType.includes('html')) {
          // api.rule34.xxx (dapi &json=1) returns HTTP 200 with an empty body when 0 posts match.
          const empty: PostsArray = [];
          empty.rawCount = 0;
          return empty;
        }
        if (attempt < apiRetries - 1) {
          await delayWithSignal(apiRetryDelay * (attempt + 1), externalSignal);
          return fetchWithRetry(attempt + 1);
        }
        const emptyErr: Rule34ApiError = new Error('RATE_LIMIT');
        emptyErr.isRateLimit = true;
        emptyErr.originalError = new Error('Empty response body');
        throw emptyErr;
      }

      const lowerTrimmed = trimmed.toLowerCase();
      if (
        lowerTrimmed.startsWith('<!doctype') ||
        lowerTrimmed.startsWith('<html') ||
        lowerTrimmed.startsWith('<script')
      ) {
        if (attempt < apiRetries - 1) {
          await delayWithSignal(apiRetryDelay * (attempt + 1), externalSignal);
          return fetchWithRetry(attempt + 1);
        }
        const err: Rule34ApiError = new Error('RATE_LIMIT');
        err.isRateLimit = true;
        err.responseText = trimmed.slice(0, 200);
        throw err;
      }

      const looksLikeStructuredPosts =
        trimmed.startsWith('[') ||
        trimmed.startsWith('{') ||
        lowerTrimmed.startsWith('<?xml') ||
        lowerTrimmed.startsWith('<posts');

      if (!looksLikeStructuredPosts && isRateLimitResponse(trimmed)) {
        if (attempt < apiRetries - 1) {
          await delayWithSignal(apiRetryDelay * (attempt + 1), externalSignal);
          return fetchWithRetry(attempt + 1);
        }
        const err: Rule34ApiError = new Error('RATE_LIMIT');
        err.isRateLimit = true;
        err.responseText = trimmed.slice(0, 200);
        throw err;
      }

      try {
        if (trimmed.startsWith('{')) {
          const obj = JSON.parse(trimmed) as Record<string, unknown>;
          const hasPostPayload =
            Array.isArray(obj.posts) ||
            Array.isArray(obj.post) ||
            Boolean(obj.post && typeof obj.post === 'object');
          const apiReportedFailure =
            obj.success === false ||
            obj.success === 'false' ||
            (typeof obj.message === 'string' && /search down|overload|error/i.test(obj.message));
          if (!hasPostPayload && (apiReportedFailure || isRateLimitResponse(trimmed))) {
            if (attempt < apiRetries - 1) {
              await delayWithSignal(apiRetryDelay * (attempt + 1), externalSignal);
              return fetchWithRetry(attempt + 1);
            }
            const err: Rule34ApiError = new Error('RATE_LIMIT');
            err.isRateLimit = true;
            err.responseText = typeof obj.message === 'string' ? obj.message : trimmed.slice(0, 200);
            throw err;
          }
        }
        const data: PostsArray = parsePostsResponse(trimmed);
        data.rawCount = data.length;
        return data;
      } catch (e) {
        if ((e as Error)?.name === 'AbortError' || (e as Rule34ApiError)?.message === 'RATE_LIMIT') {
          throw e;
        }
        if (isRateLimitResponse(trimmed)) {
          if (attempt < apiRetries - 1) {
            await delayWithSignal(apiRetryDelay * (attempt + 1), externalSignal);
            return fetchWithRetry(attempt + 1);
          }
          const rlErr: Rule34ApiError = new Error('RATE_LIMIT');
          rlErr.isRateLimit = true;
          rlErr.responseText = trimmed.slice(0, 200);
          throw rlErr;
        }
        const err: Rule34ApiError = new Error('PARSE_ERROR');
        err.originalError = e;
        throw err;
      }
    } catch (rawErr) {
      req.cleanup();
      const err = rawErr as Rule34ApiError;
      if (err?.name === 'AbortError') {
        if (externalSignal?.aborted) {
          throw err;
        }
        if (req.didTimeout() && attempt < apiRetries - 1) {
          await delayWithSignal(apiRetryDelay * (attempt + 1), externalSignal);
          return fetchWithRetry(attempt + 1);
        }
        const timeoutError: Rule34ApiError = new Error('TIMEOUT');
        timeoutError.isTimeout = true;
        throw timeoutError;
      }

      if (
        err?.message === 'RATE_LIMIT' ||
        err?.message === 'AUTH_REQUIRED' ||
        err?.message === 'PARSE_ERROR' ||
        err?.message === 'NETWORK_ERROR'
      ) {
        throw err;
      }

      if (attempt < apiRetries - 1) {
        await delayWithSignal(apiRetryDelay * (attempt + 1), externalSignal);
        return fetchWithRetry(attempt + 1);
      }

      const netErr: Rule34ApiError = new Error('NETWORK_ERROR');
      netErr.isNetwork = true;
      netErr.originalError = err;
      throw netErr;
    }
  };

  const reqPromise = fetchWithRetry();

  if (canDedupe) {
    inFlightPosts.set(reqKey, reqPromise);
    reqPromise.finally(() => {
      inFlightPosts.delete(reqKey);
    }).catch(() => {});
  }

  return reqPromise.then(clonePostsArray);
}

const inFlightPostByIdRequests = new Map<string, Promise<NormalizedPost | null>>();

export async function fetchPostById(
  id: string | number,
  signal?: AbortSignal
): Promise<NormalizedPost | null> {
  if (!id) return null;
  const key = String(id).trim();
  if (!key) return null;
  if (signal?.aborted) throw createAbortError();

  if (!signal) {
    const inflight = inFlightPostByIdRequests.get(key);
    if (inflight) return inflight;
  }

  const reqPromise = (async (): Promise<NormalizedPost | null> => {
    const req = createRequestSignal(DEFAULT_AUX_TIMEOUT_MS, signal);
    const url = `https://api.rule34.xxx/index.php?page=dapi&s=post&q=index&id=${encodeURIComponent(key)}&json=1&fields=tag_info`;
    try {
      const response = await fetch(proxyUrl(url), { signal: req.signal, cache: 'no-store' });
      if (isRateLimitResponse(response.status)) return null;
      const text = await response.text();
      if (!text || text.trim() === '') return null;
      const trimmed = text.trim();
      const lowerTrimmed = trimmed.toLowerCase();
      if (
        lowerTrimmed.startsWith('<!doctype') ||
        lowerTrimmed.startsWith('<html') ||
        lowerTrimmed.startsWith('<script')
      ) {
        return null;
      }
      const posts = parsePostsResponse(trimmed);
      return posts.length > 0 ? posts[0] : null;
    } catch (err) {
      if ((err as Error)?.name === 'AbortError' && signal?.aborted) {
        throw err;
      }
      console.error('[Rule34 API] Network error during fetchPostById:', err);
      return null;
    } finally {
      req.cleanup();
      if (!signal) {
        inFlightPostByIdRequests.delete(key);
      }
    }
  })();

  if (!signal) {
    inFlightPostByIdRequests.set(key, reqPromise);
  }
  return reqPromise;
}

export async function fetchVideoDurations(
  items: Array<{ id: string | number; url: string }>,
  signal?: AbortSignal
): Promise<Record<string, number>> {
  if (!Array.isArray(items) || items.length === 0) return {};
  if (signal?.aborted) throw createAbortError();

  const req = createRequestSignal(DEFAULT_AUX_TIMEOUT_MS, signal);
  try {
    const response = await apiFetch('/api/video-durations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      signal: req.signal,
      body: JSON.stringify({
        items: items.map((item) => ({ id: String(item.id), url: item.url })),
      }),
    });
    if (!response.ok) return {};
    const data = (await response.json()) as { durations?: Record<string, unknown> };
    const result: Record<string, number> = {};
    if (data && data.durations && typeof data.durations === 'object') {
      for (const [id, raw] of Object.entries(data.durations)) {
        const num = Number(raw);
        if (Number.isFinite(num) && num > 0) {
          result[id] = num;
        }
      }
    }
    return result;
  } catch (e) {
    if ((e as Error)?.name === 'AbortError' && signal?.aborted) {
      throw e;
    }
    console.warn('[Rule34 API] Video duration batch probe failed, falling back to browser metadata:', e);
    return {};
  } finally {
    req.cleanup();
  }
}

export async function fetchPuzzleCompleted(): Promise<unknown[]> {
  try {
    const response = await apiFetch('/api/puzzle-completed', { cache: 'no-store' });
    if (!response.ok) return [];
    const data = (await response.json()) as { puzzles?: unknown[] };
    return data.puzzles || [];
  } catch (e) {
    console.error('[Puzzle API] Error loading puzzle completed data:', e);
    return [];
  }
}

export async function savePuzzleCompleted(completedPuzzles: unknown[]): Promise<boolean> {
  try {
    const response = await apiFetch('/api/puzzle-completed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({ puzzles: completedPuzzles }),
    });
    return response.ok;
  } catch (e) {
    console.error('[Puzzle API] Error saving puzzle completed data:', e);
    return false;
  }
}
