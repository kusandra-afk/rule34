/**
 * Rule34 API & Flask proxy client.
 * 1:1 port of R34/static/js/api.js
 */

import type { Post } from '../types/index';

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
  return '/proxy?url=' + encodeURIComponent(url);
}

const inFlightTagCountRequests = new Map<string, Promise<number | '?'>>();

export async function fetchTagCount(tag: string): Promise<number | '?'> {
  if (!tag) return 0;
  const trimmed = tag.trim();
  if (!trimmed) return 0;

  const reqKey = trimmed.toLowerCase();
  const existing = inFlightTagCountRequests.get(reqKey);
  if (existing) return existing;

  const fetchPromise = (async (): Promise<number | '?'> => {
    try {
      const resp = await fetch(
        proxyUrl(
          `https://api.rule34.xxx/index.php?page=dapi&s=post&q=index&tags=${encodeURIComponent(trimmed)}&limit=1`
        )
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
      console.error(`[Rule34 API] Error fetching count for tag "${trimmed}":`, e);
      return '?';
    } finally {
      inFlightTagCountRequests.delete(reqKey);
    }
  })();

  inFlightTagCountRequests.set(reqKey, fetchPromise);
  return fetchPromise;
}

const autocompleteCache = new Map<string, AutocompleteItem[]>();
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

export async function fetchAutocomplete(query: string, prefix = ''): Promise<AutocompleteItem[]> {
  if (!query) return [];
  const trimmed = query.trim();
  if (!trimmed) return [];

  const words = trimmed.split(/\s+/);
  const key = words[words.length - 1].toLowerCase();
  if (!key) return [];

  const cacheKey = prefix ? `${prefix}:${key}` : key;
  const cached = autocompleteCache.get(cacheKey);
  if (cached) return cached;

  const inflight = inFlightAutocomplete.get(cacheKey);
  if (inflight) return inflight;

  const reqPromise = (async (): Promise<AutocompleteItem[]> => {
    try {
      const searchQuery = prefix ? `${prefix}:${key}` : key;
      const resp = await fetch(
        proxyUrl(`https://api.rule34.xxx/autocomplete.php?q=${encodeURIComponent(searchQuery)}`)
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

      if (Array.isArray(parsed)) {
        const items = parsed as AutocompleteItem[];
        autocompleteCache.set(cacheKey, items);
        if (autocompleteCache.size > 200) {
          const first = autocompleteCache.keys().next().value;
          if (first !== undefined) autocompleteCache.delete(first);
        }
        return items;
      }
      return [];
    } catch (e) {
      console.error('[Rule34 API] Autocomplete load error:', e);
      return [];
    } finally {
      inFlightAutocomplete.delete(cacheKey);
    }
  })();

  inFlightAutocomplete.set(cacheKey, reqPromise);
  return reqPromise;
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

export async function fetchPosts(
  tagsQuery: string,
  popularOnly: boolean,
  page = 0
): Promise<PostsArray> {
  const apiLimit = parseInt(localStorage.getItem('r34_api_limit') || '40', 10);
  const apiTimeout = parseInt(localStorage.getItem('r34_api_timeout') || '15', 10) * 1000;
  const apiRetries = parseInt(localStorage.getItem('r34_api_retries') || '3', 10);
  const apiRetryDelay = parseInt(localStorage.getItem('r34_api_retry_delay') || '2', 10) * 1000;

  const limit = Math.min(Math.max(apiLimit, 1), 1000);
  let tagPart = tagsQuery ? tagsQuery.trim() : '';
  if (popularOnly) {
    tagPart = tagPart ? tagPart + ' score:>=100' : 'score:>=100';
  }

  let url = `https://api.rule34.xxx/index.php?page=dapi&s=post&q=index&tags=${encodeURIComponent(tagPart)}&limit=${limit}&json=1&fields=tag_info&cb=${Date.now()}`;
  if (page > 0) url += `&pid=${page}`;

  const fetchWithRetry = async (attempt = 0): Promise<PostsArray> => {
    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), apiTimeout);
      const attemptUrl = new URL(url);
      attemptUrl.searchParams.set('cb', `${Date.now()}-${attempt}`);

      const response = await fetch(proxyUrl(attemptUrl.toString()), {
        signal: controller.signal,
      });

      window.clearTimeout(timeoutId);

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
          await new Promise((resolve) => window.setTimeout(resolve, apiRetryDelay));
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
          await new Promise((resolve) => window.setTimeout(resolve, apiRetryDelay));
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
          await new Promise((resolve) => window.setTimeout(resolve, apiRetryDelay));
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
          await new Promise((resolve) => window.setTimeout(resolve, apiRetryDelay));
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
          if (!hasPostPayload && isRateLimitResponse(trimmed)) {
            if (attempt < apiRetries - 1) {
              await new Promise((resolve) => window.setTimeout(resolve, apiRetryDelay));
              return fetchWithRetry(attempt + 1);
            }
            const err: Rule34ApiError = new Error('RATE_LIMIT');
            err.isRateLimit = true;
            err.responseText = trimmed.slice(0, 200);
            throw err;
          }
        }
        const data: PostsArray = parsePostsResponse(trimmed);
        data.rawCount = data.length;
        return data;
      } catch (e) {
        if ((e as Rule34ApiError)?.message === 'RATE_LIMIT') {
          throw e;
        }
        if (isRateLimitResponse(trimmed)) {
          if (attempt < apiRetries - 1) {
            await new Promise((resolve) => window.setTimeout(resolve, apiRetryDelay));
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
      const err = rawErr as Rule34ApiError;
      if (err?.name === 'AbortError') {
        if (attempt < apiRetries - 1) {
          await new Promise((resolve) => window.setTimeout(resolve, apiRetryDelay));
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
        await new Promise((resolve) => window.setTimeout(resolve, apiRetryDelay));
        return fetchWithRetry(attempt + 1);
      }

      const netErr: Rule34ApiError = new Error('NETWORK_ERROR');
      netErr.isNetwork = true;
      netErr.originalError = err;
      throw netErr;
    }
  };

  return fetchWithRetry();
}

const postByIdCache = new Map<string, NormalizedPost>();
const inFlightPostByIdRequests = new Map<string, Promise<NormalizedPost | null>>();

export async function fetchPostById(id: string | number): Promise<NormalizedPost | null> {
  if (!id) return null;
  const key = String(id).trim();
  if (!key) return null;

  const cached = postByIdCache.get(key);
  if (cached) return cached;

  const inflight = inFlightPostByIdRequests.get(key);
  if (inflight) return inflight;

  const reqPromise = (async (): Promise<NormalizedPost | null> => {
    const url = `https://api.rule34.xxx/index.php?page=dapi&s=post&q=index&id=${encodeURIComponent(key)}&json=1&fields=tag_info`;
    try {
      const response = await fetch(proxyUrl(url));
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
      const post = posts.length > 0 ? posts[0] : null;
      if (post) {
        postByIdCache.set(key, post);
        if (postByIdCache.size > 100) {
          const oldest = postByIdCache.keys().next().value;
          if (oldest !== undefined) postByIdCache.delete(oldest);
        }
      }
      return post;
    } catch (err) {
      console.error('[Rule34 API] Network error during fetchPostById:', err);
      return null;
    } finally {
      inFlightPostByIdRequests.delete(key);
    }
  })();

  inFlightPostByIdRequests.set(key, reqPromise);
  return reqPromise;
}

export async function fetchPuzzleCompleted(): Promise<unknown[]> {
  try {
    const response = await fetch('/api/puzzle-completed');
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
    const response = await fetch('/api/puzzle-completed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ puzzles: completedPuzzles }),
    });
    return response.ok;
  } catch (e) {
    console.error('[Puzzle API] Error saving puzzle completed data:', e);
    return false;
  }
}
