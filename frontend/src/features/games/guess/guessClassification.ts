import { apiFetch } from '../../../shared/services/backend';
import { IS_WEB } from '../../../shared/runtime';
import {
  classificationKey,
  isClassificationResult,
  isRecord,
  type GuessClassificationOutcome,
  type GuessClassificationRequest,
  type GuessClassificationResult,
} from './guessClassificationRules';
import { classifyGuessFromBrowserSources } from './guessClassificationSources';

export type {
  GuessClassificationOutcome,
  GuessClassificationRequest,
  GuessClassificationResult,
};
export { classifyGuessFromBrowserSources };

const CLASSIFICATION_CACHE_KEY = 'r34_web_guess_classifications_v1';
const CLASSIFICATION_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_CLASSIFICATION_CACHE_ENTRIES = 200;

interface StoredClassification {
  savedAt: number;
  result: GuessClassificationResult;
}

type StoredClassificationCache = Record<string, StoredClassification>;

const inFlightClassifications = new Map<string, Promise<GuessClassificationOutcome>>();
const inFlightBrowserClassifications = new Map<string, Promise<GuessClassificationResult | null>>();
let storageWarningShown = false;

function warnStorageUnavailable(error: unknown): void {
  if (storageWarningShown) return;
  storageWarningShown = true;
  console.warn('[GuessGame] Classification cache unavailable:', error);
}

function readCache(): StoredClassificationCache {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(CLASSIFICATION_CACHE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return isRecord(parsed) ? (parsed as StoredClassificationCache) : {};
  } catch (error) {
    warnStorageUnavailable(error);
    return {};
  }
}

function writeCache(cache: StoredClassificationCache): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(CLASSIFICATION_CACHE_KEY, JSON.stringify(cache));
  } catch (error) {
    warnStorageUnavailable(error);
  }
}

function cachedClassification(key: string): GuessClassificationResult | null {
  const cache = readCache();
  const entry = cache[key];
  if (
    !entry ||
    !Number.isFinite(entry.savedAt) ||
    !isClassificationResult(entry.result)
  ) {
    return null;
  }

  if (Date.now() - entry.savedAt >= CLASSIFICATION_CACHE_TTL_MS) {
    delete cache[key];
    writeCache(cache);
    return null;
  }

  return entry.result;
}

function saveClassification(key: string, result: GuessClassificationResult): void {
  const cache = readCache();
  const now = Date.now();

  for (const [storedKey, entry] of Object.entries(cache)) {
    if (
      !entry ||
      !Number.isFinite(entry.savedAt) ||
      now - entry.savedAt >= CLASSIFICATION_CACHE_TTL_MS ||
      !isClassificationResult(entry.result)
    ) {
      delete cache[storedKey];
    }
  }

  cache[key] = { savedAt: now, result };
  const oldestFirst = Object.entries(cache).sort(([, left], [, right]) => left.savedAt - right.savedAt);
  while (oldestFirst.length > MAX_CLASSIFICATION_CACHE_ENTRIES) {
    const oldest = oldestFirst.shift();
    if (!oldest) break;
    const [oldestKey] = oldest;
    delete cache[oldestKey];
  }
  writeCache(cache);
}

function isCacheableClassification(result: GuessClassificationResult): boolean {
  return !result.degraded && !result.failed && result.type !== 'unknown' && result.type !== 'original';
}

async function browserClassification(
  key: string,
  characterTag: string,
  copyrightTags: string[],
): Promise<GuessClassificationResult | null> {
  const pending = inFlightBrowserClassifications.get(key);
  if (pending) return pending;

  const request = (async () => {
    const result = await classifyGuessFromBrowserSources(characterTag, copyrightTags);
    if (result && isCacheableClassification(result)) saveClassification(key, result);
    return result;
  })();
  inFlightBrowserClassifications.set(key, request);
  try {
    return await request;
  } finally {
    if (inFlightBrowserClassifications.get(key) === request) {
      inFlightBrowserClassifications.delete(key);
    }
  }
}

export function hasCachedGuessClassification(characterTag: string, copyrightTags: string[]): boolean {
  return cachedClassification(classificationKey(characterTag, copyrightTags)) !== null;
}

export async function prefetchGuessClassifications(items: GuessClassificationRequest[]): Promise<void> {
  if (!items.length) return;
  if (!IS_WEB) {
    const response = await apiFetch('/api/game/prefetch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    });
    if (!response.ok) {
      throw new Error(`Classification prefetch failed with HTTP ${response.status}`);
    }
    return;
  }

  for (const item of items.slice(0, 2)) {
    const key = classificationKey(item.characterTag, item.copyrightTags);
    if (cachedClassification(key)) continue;
    await browserClassification(key, item.characterTag, item.copyrightTags);
  }
}

export async function requestGuessClassification(
  characterTag: string,
  copyrightTags: string[],
): Promise<GuessClassificationOutcome> {
  const key = classificationKey(characterTag, copyrightTags);
  const cached = cachedClassification(key);
  if (cached) return { result: cached, status: null, cached: true };

  const pending = inFlightClassifications.get(key);
  if (pending) return pending;

  const request = (async (): Promise<GuessClassificationOutcome> => {
    if (IS_WEB) {
      const browserResult = await browserClassification(key, characterTag, copyrightTags);
      if (browserResult) return { result: browserResult, status: 200, cached: false };
    }

    const response = await apiFetch('/api/game/classify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ characterTag, copyrightTags }),
    });
    if (!response.ok) return { result: null, status: response.status, cached: false };

    const payload: unknown = await response.json();
    if (!isRecord(payload) || payload.ok !== true || !isClassificationResult(payload.result)) {
      return { result: null, status: response.status, cached: false };
    }

    const result = payload.result;
    if (isCacheableClassification(result)) saveClassification(key, result);
    return { result, status: response.status, cached: false };
  })();

  inFlightClassifications.set(key, request);
  try {
    return await request;
  } finally {
    if (inFlightClassifications.get(key) === request) {
      inFlightClassifications.delete(key);
    }
  }
}
