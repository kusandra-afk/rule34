import {
  ANILIST_URL,
  CLIENT_CLASSIFICATION_BUDGET_MS,
  CLIENT_REQUEST_TIMEOUT_MS,
  DANBOORU_POSTS_URL,
  ITUNES_SEARCH_URL,
  KITSU_ANIME_URL,
  KITSU_MANGA_URL,
  MAX_CLASSIFICATION_TAGS,
  MAX_SOURCE_RESPONSE_CACHE_ENTRIES,
  MAX_WIKIPEDIA_LOOKUPS,
  META_COPYRIGHT_TAGS,
  ORIGINAL_TAGS,
  SOURCE_RESPONSE_CACHE_TTL_MS,
  VNDB_URL,
  WIKIDATA_API,
  WIKIDATA_EXACT_LABELS,
  WIKIDATA_P31_CATEGORIES,
  WIKIPEDIA_SUMMARY_URL,
  characterNameMatches,
  isRecord,
  normalizeTag,
  prioritizeCopyrightTags,
  titleCaseWikipediaName,
  titleIsExact,
  titleMatchesCopyright,
  wikipediaCategory,
  type GuessClassificationResult,
} from './guessClassificationRules';

const wikipediaLookupCache = new Map<string, Promise<GuessClassificationResult | null>>();
const danbooruCopyrightCache = new Map<string, string[]>();
const sourceResponseCache = new Map<string, { savedAt: number; payload: unknown }>();
const sourceWarnings = new Set<string>();
const sourceBlockedUntil = new Map<string, number>();
const DANBOORU_BLOCK_COOLDOWN_MS = 10 * 60 * 1000;

function isSourceInCooldown(source: string): boolean {
  const blockedUntil = sourceBlockedUntil.get(source);
  if (blockedUntil === undefined) return false;
  if (Date.now() < blockedUntil) return true;
  sourceBlockedUntil.delete(source);
  return false;
}

function maybeCooldownSource(source: string, reason: unknown): void {
  if (source !== 'Danbooru') return;
  if (reason instanceof TypeError || reason === 403) {
    sourceBlockedUntil.set(source, Date.now() + DANBOORU_BLOCK_COOLDOWN_MS);
  }
}

function sourceCacheKey(source: string, url: string, init?: RequestInit): string {
  return `${source}:${url}:${typeof init?.body === 'string' ? init.body : ''}`;
}

function warnSourceUnavailable(source: string, detail: unknown): void {
  if (sourceWarnings.has(source)) return;
  sourceWarnings.add(source);
  console.warn(`[GuessGame] Browser ${source} lookup unavailable; Worker fallback remains available.`, detail);
}

async function fetchSourceJson(
  source: string,
  url: string,
  init: RequestInit | undefined,
  deadline: number,
): Promise<unknown | null> {
  if (isSourceInCooldown(source)) return null;

  const key = sourceCacheKey(source, url, init);
  const cached = sourceResponseCache.get(key);
  if (cached && Date.now() - cached.savedAt < SOURCE_RESPONSE_CACHE_TTL_MS) {
    return cached.payload;
  }

  const remainingMs = deadline - Date.now();
  if (remainingMs <= 0) return null;

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    Math.max(100, Math.min(CLIENT_REQUEST_TIMEOUT_MS, remainingMs)),
  );
  let response: Response;
  try {
    response = await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    maybeCooldownSource(source, error);
    warnSourceUnavailable(source, error);
    return null;
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    maybeCooldownSource(source, response.status);
    if (response.status !== 404) {
      warnSourceUnavailable(source, `HTTP ${response.status}`);
    }
    return null;
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch (error) {
    warnSourceUnavailable(source, error);
    return null;
  }

  sourceResponseCache.set(key, { savedAt: Date.now(), payload });
  while (sourceResponseCache.size > MAX_SOURCE_RESPONSE_CACHE_ENTRIES) {
    const oldestKey = sourceResponseCache.keys().next().value;
    if (oldestKey === undefined) break;
    sourceResponseCache.delete(oldestKey);
  }
  return payload;
}

function sourceUrl(base: string, params: Record<string, string>): string {
  const url = new URL(base);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url.toString();
}

async function wikipediaClassifyName(
  rawName: string,
  deadline: number,
): Promise<GuessClassificationResult | null> {
  const normalizedName = normalizeTag(rawName);
  if (!normalizedName) return null;
  const cached = wikipediaLookupCache.get(normalizedName);
  if (cached) return cached;

  const lookup = (async (): Promise<GuessClassificationResult | null> => {
    const titleCase = titleCaseWikipediaName(rawName);
    const initialCase = rawName.replace(/_/g, ' ').trim().replace(/^./, (first) => first.toUpperCase());
    const candidates = Array.from(new Set([titleCase, initialCase].filter(Boolean)));

    for (const candidate of candidates) {
      const slug = encodeURIComponent(candidate.replace(/ /g, '_'));
      const payload = await fetchSourceJson(
        'Wikipedia',
        `${WIKIPEDIA_SUMMARY_URL}${slug}`,
        undefined,
        deadline,
      );
      if (!isRecord(payload)) continue;
      if (payload.type === 'disambiguation') return null;

      const title = typeof payload.title === 'string' ? payload.title.trim() : '';
      const description = typeof payload.description === 'string' ? payload.description.trim() : '';
      const category = wikipediaCategory(description);
      if (category && title) return { type: category, title, source: 'wikipedia' };
      continue;
    }
    return null;
  })();

  wikipediaLookupCache.set(normalizedName, lookup);
  while (wikipediaLookupCache.size > MAX_WIKIPEDIA_LOOKUPS) {
    const oldestKey = wikipediaLookupCache.keys().next().value;
    if (oldestKey === undefined) break;
    wikipediaLookupCache.delete(oldestKey);
  }
  return lookup;
}

async function wikidataClassify(
  name: string,
  deadline: number,
): Promise<GuessClassificationResult | null> {
  const wikipediaResult = await wikipediaClassifyName(name, deadline);
  if (wikipediaResult) return wikipediaResult;

  const searchPayload = await fetchSourceJson(
    'Wikidata',
    sourceUrl(WIKIDATA_API, {
      action: 'wbsearchentities',
      search: name,
      language: 'en',
      format: 'json',
      limit: '5',
      type: 'item',
      origin: '*',
    }),
    undefined,
    deadline,
  );
  if (!isRecord(searchPayload) || !Array.isArray(searchPayload.search)) return null;

  const matchedHits = searchPayload.search
    .filter(isRecord)
    .filter((hit) => {
      const match = isRecord(hit.match) ? hit.match : {};
      return (
        typeof hit.id === 'string' &&
        (titleIsExact(hit.label, name) || titleIsExact(match.text, name))
      );
    })
    .sort((left, right) => {
      const leftDescription = typeof left.description === 'string' ? left.description : '';
      const rightDescription = typeof right.description === 'string' ? right.description : '';
      const mediaOrder = Number(wikipediaCategory(rightDescription) !== null) -
        Number(wikipediaCategory(leftDescription) !== null);
      if (mediaOrder !== 0) return mediaOrder;
      const leftExact = typeof left.label === 'string' && normalizeTag(left.label) === normalizeTag(name);
      const rightExact = typeof right.label === 'string' && normalizeTag(right.label) === normalizeTag(name);
      return Number(rightExact) - Number(leftExact);
    });
  if (!matchedHits.length) return null;

  const topHits = matchedHits.slice(0, 3);
  const qids = topHits.map((hit) => hit.id as string);
  const titles = new Map(qids.map((qid, index) => [qid, topHits[index].label]));
  const descriptions = new Map(
    qids.map((qid, index) => [
      qid,
      typeof topHits[index].description === 'string' ? topHits[index].description : '',
    ]),
  );

  for (const qid of qids) {
    const category = wikipediaCategory(String(descriptions.get(qid) || ''));
    if (category) {
      return {
        type: category,
        title: String(titles.get(qid) || name),
        source: 'wikidata',
      };
    }
  }

  const entityPayload = await fetchSourceJson(
    'Wikidata',
    sourceUrl(WIKIDATA_API, {
      action: 'wbgetentities',
      ids: qids.join('|'),
      props: 'labels|claims',
      languages: 'en',
      format: 'json',
      origin: '*',
    }),
    undefined,
    deadline,
  );
  if (!isRecord(entityPayload) || !isRecord(entityPayload.entities)) return null;

  const candidateP31 = new Map<string, string[]>();
  const candidateTitles = new Map<string, string>();
  const unknownP31Ids = new Set<string>();
  for (const qid of qids) {
    const entity = isRecord(entityPayload.entities[qid]) ? entityPayload.entities[qid] : {};
    const labels = isRecord(entity.labels) ? entity.labels : {};
    const englishLabel = isRecord(labels.en) ? labels.en.value : '';
    candidateTitles.set(qid, String(titles.get(qid) || englishLabel || name));

    const claims = isRecord(entity.claims) ? entity.claims : {};
    const p31Claims = Array.isArray(claims.P31) ? claims.P31 : [];
    const p31Ids: string[] = [];
    for (const claim of p31Claims) {
      if (!isRecord(claim) || !isRecord(claim.mainsnak)) continue;
      const dataValue = isRecord(claim.mainsnak.datavalue) ? claim.mainsnak.datavalue : {};
      const value = isRecord(dataValue.value) ? dataValue.value : {};
      if (typeof value.id !== 'string') continue;
      p31Ids.push(value.id);
      if (!WIKIDATA_P31_CATEGORIES.has(value.id)) unknownP31Ids.add(value.id);
    }
    candidateP31.set(qid, p31Ids);
  }

  for (const qid of qids) {
    for (const p31Id of candidateP31.get(qid) || []) {
      const category = WIKIDATA_P31_CATEGORIES.get(p31Id);
      if (category) {
        return { type: category, title: candidateTitles.get(qid) || name, source: 'wikidata' };
      }
    }
  }

  if (unknownP31Ids.size) {
    const labelsPayload = await fetchSourceJson(
      'Wikidata',
      sourceUrl(WIKIDATA_API, {
        action: 'wbgetentities',
        ids: Array.from(unknownP31Ids).slice(0, 50).join('|'),
        props: 'labels',
        languages: 'en',
        format: 'json',
        origin: '*',
      }),
      undefined,
      deadline,
    );
    if (isRecord(labelsPayload) && isRecord(labelsPayload.entities)) {
      for (const [qid, entity] of Object.entries(labelsPayload.entities)) {
        if (!isRecord(entity) || !isRecord(entity.labels) || !isRecord(entity.labels.en)) continue;
        const label = String(entity.labels.en.value || '').toLowerCase();
        for (const [exactLabel, category] of WIKIDATA_EXACT_LABELS) {
          if (label === exactLabel) WIKIDATA_P31_CATEGORIES.set(qid, category);
        }
      }
    }
  }

  for (const qid of qids) {
    for (const p31Id of candidateP31.get(qid) || []) {
      const category = WIKIDATA_P31_CATEGORIES.get(p31Id);
      if (category) {
        return { type: category, title: candidateTitles.get(qid) || name, source: 'wikidata' };
      }
    }
  }
  return null;
}

async function danbooruCopyrights(characterTag: string, deadline: number): Promise<string[]> {
  const tagKey = characterTag.trim().toLowerCase().replace(/ /g, '_');
  if (!tagKey || ORIGINAL_TAGS.has(normalizeTag(tagKey))) return [];
  const cached = danbooruCopyrightCache.get(tagKey);
  if (cached) return cached;

  const payload = await fetchSourceJson(
    'Danbooru',
    sourceUrl(DANBOORU_POSTS_URL, { tags: tagKey, limit: '6' }),
    undefined,
    deadline,
  );
  if (!Array.isArray(payload)) return [];

  const counts = new Map<string, number>();
  let total = 0;
  for (const post of payload.filter(isRecord)) {
    const copyrightString = typeof post.tag_string_copyright === 'string'
      ? post.tag_string_copyright.trim()
      : '';
    if (!copyrightString) continue;
    const seen = new Set<string>();
    for (const tag of copyrightString.split(/\s+/)) {
      const normalized = normalizeTag(tag);
      if (!normalized || META_COPYRIGHT_TAGS.has(normalized) || seen.has(tag)) continue;
      seen.add(tag);
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
    if (seen.size) total++;
  }

  const minHits = total === 1 ? 1 : Math.max(2, Math.floor(total * 0.6));
  const consensus = Array.from(counts.entries())
    .filter(([, count]) => count >= minHits)
    .sort(([leftTag, leftCount], [rightTag, rightCount]) =>
      rightCount - leftCount || leftTag.length - rightTag.length || leftTag.localeCompare(rightTag),
    )
    .slice(0, 3)
    .map(([tag]) => tag);
  danbooruCopyrightCache.set(tagKey, consensus);
  while (danbooruCopyrightCache.size > MAX_SOURCE_RESPONSE_CACHE_ENTRIES) {
    const oldestKey = danbooruCopyrightCache.keys().next().value;
    if (oldestKey === undefined) break;
    danbooruCopyrightCache.delete(oldestKey);
  }
  return consensus;
}

async function vndbClassify(name: string, deadline: number): Promise<GuessClassificationResult | null> {
  const body = JSON.stringify({
    filters: ['search', '=', name],
    fields: 'title',
    results: 5,
  });
  const payload = await fetchSourceJson(
    'VNDB',
    VNDB_URL,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body },
    deadline,
  );
  if (!isRecord(payload) || !Array.isArray(payload.results)) return null;
  for (const item of payload.results.filter(isRecord)) {
    const title = typeof item.title === 'string' ? item.title : '';
    if (titleIsExact(title, name)) {
      return { type: 'visual_novel', title, source: 'vndb' };
    }
  }
  return null;
}

async function kitsuClassify(name: string, deadline: number): Promise<GuessClassificationResult | null> {
  for (const [baseUrl, category] of [[KITSU_ANIME_URL, 'anime'], [KITSU_MANGA_URL, 'manga']] as const) {
    const payload = await fetchSourceJson(
      'Kitsu',
      sourceUrl(baseUrl, { 'filter[text]': name, 'page[limit]': '5' }),
      undefined,
      deadline,
    );
    if (!isRecord(payload) || !Array.isArray(payload.data)) continue;
    for (const item of payload.data.filter(isRecord)) {
      const attributes = isRecord(item.attributes) ? item.attributes : {};
      const titles = isRecord(attributes.titles) ? attributes.titles : {};
      const candidates = [
        attributes.canonicalTitle,
        titles.en,
        titles.en_jp,
        titles.ja_jp,
      ];
      for (const candidate of candidates) {
        if (typeof candidate === 'string' && titleIsExact(candidate, name)) {
          const title = typeof attributes.canonicalTitle === 'string'
            ? attributes.canonicalTitle
            : candidate;
          return {
            type: category,
            title,
            source: 'kitsu',
          };
        }
      }
    }
  }
  return null;
}

async function itunesGameClassify(
  name: string,
  deadline: number,
): Promise<GuessClassificationResult | null> {
  const payload = await fetchSourceJson(
    'iTunes',
    sourceUrl(ITUNES_SEARCH_URL, {
      term: name,
      entity: 'software',
      country: 'us',
      limit: '5',
    }),
    undefined,
    deadline,
  );
  if (!isRecord(payload) || !Array.isArray(payload.results)) return null;
  for (const item of payload.results.filter(isRecord)) {
    const primaryGenre = typeof item.primaryGenreName === 'string'
      ? item.primaryGenreName.toLowerCase()
      : '';
    const genres = Array.isArray(item.genres)
      ? item.genres.filter((genre): genre is string => typeof genre === 'string').map((genre) => genre.toLowerCase())
      : [];
    if (primaryGenre !== 'games' && !genres.includes('games')) continue;
    const title = typeof item.trackName === 'string' ? item.trackName : '';
    if (titleIsExact(title, name)) {
      return { type: 'game', title, source: 'itunes' };
    }
  }
  return null;
}

async function availableCatalogClassify(
  name: string,
  deadline: number,
): Promise<GuessClassificationResult | null> {
  const results = await Promise.all([
    vndbClassify(name, deadline),
    kitsuClassify(name, deadline),
    itunesGameClassify(name, deadline),
  ]);
  return results.find((result) => result?.source === 'vndb') ||
    results.find((result) => result?.source === 'kitsu') ||
    results.find((result) => result?.source === 'itunes') ||
    null;
}

const ANILIST_CHARACTER_QUERY = `
query ($search: String) {
  Page(perPage: 15) {
    characters(search: $search) {
      name { full native }
      media(perPage: 6) {
        nodes { title { romaji english } type }
      }
    }
  }
}`;

const ANILIST_MEDIA_QUERY = `
query ($search: String) {
  Media(search: $search) {
    type
    title { romaji english }
    synonyms
  }
}`;

async function anilistCharacterClassify(
  characterTag: string,
  copyrightNorms: string[],
  deadline: number,
): Promise<GuessClassificationResult | null> {
  const queryName = characterTag
    .replace(/_?\([^)]*\)\s*$/, '')
    .replace(/_/g, ' ')
    .trim();
  const queryNorm = normalizeTag(queryName);
  if (!queryName || !queryNorm) return null;
  const body = JSON.stringify({
    query: ANILIST_CHARACTER_QUERY,
    variables: { search: queryName },
  });
  const payload = await fetchSourceJson(
    'AniList',
    ANILIST_URL,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body },
    deadline,
  );
  if (!isRecord(payload) || !isRecord(payload.data) || !isRecord(payload.data.Page)) return null;
  const characters = Array.isArray(payload.data.Page.characters) ? payload.data.Page.characters : [];
  const exactCharacters = characters
    .filter(isRecord)
    .filter((character) => characterNameMatches(character, queryNorm));

  for (const character of exactCharacters) {
    const media = isRecord(character.media) && Array.isArray(character.media.nodes)
      ? character.media.nodes.filter(isRecord)
      : [];
    for (const node of media) {
      const title = isRecord(node.title) ? node.title : {};
      if (!titleMatchesCopyright(title, copyrightNorms)) continue;
      const type = typeof node.type === 'string' && node.type ? node.type.toLowerCase() : 'other';
      const mediaTitle = typeof title.english === 'string'
        ? title.english
        : typeof title.romaji === 'string'
          ? title.romaji
          : null;
      return {
        type,
        title: mediaTitle,
        source: 'anilist_character',
      };
    }
  }

  if (!copyrightNorms.length) {
    for (const character of exactCharacters) {
      const media = isRecord(character.media) && Array.isArray(character.media.nodes)
        ? character.media.nodes.filter(isRecord)
        : [];
      for (const node of media) {
        const title = isRecord(node.title) ? node.title : {};
        const name = title.english || title.romaji;
        if (typeof name !== 'string' || !name) continue;
        const type = typeof node.type === 'string' && node.type ? node.type.toLowerCase() : 'other';
        return { type, title: name, source: 'anilist_character_guess' };
      }
    }
  }
  return null;
}

async function anilistMediaClassify(
  name: string,
  deadline: number,
): Promise<GuessClassificationResult | null> {
  const body = JSON.stringify({
    query: ANILIST_MEDIA_QUERY,
    variables: { search: name },
  });
  const payload = await fetchSourceJson(
    'AniList',
    ANILIST_URL,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body },
    deadline,
  );
  if (!isRecord(payload) || !isRecord(payload.data) || !isRecord(payload.data.Media)) return null;
  const media = payload.data.Media;
  const title = isRecord(media.title) ? media.title : {};
  const synonyms = Array.isArray(media.synonyms) ? media.synonyms : [];
  const candidates = [title.english, title.romaji, ...synonyms];
  const matchedTitle = candidates.find((candidate) => titleIsExact(candidate, name));
  if (!matchedTitle) return null;
  const type = typeof media.type === 'string' && media.type ? media.type.toLowerCase() : 'other';
  return {
    type,
    title: title.english || title.romaji || matchedTitle,
    source: 'anilist_media',
  };
}

export async function classifyGuessFromBrowserSources(
  characterTag: string,
  copyrightTags: string[],
): Promise<GuessClassificationResult | null> {
  const deadline = Date.now() + CLIENT_CLASSIFICATION_BUDGET_MS;
  const rawTags = copyrightTags.filter((tag) => typeof tag === 'string' && tag.trim());
  const normalizedCharacter = normalizeTag(characterTag);
  const normalizedTags = rawTags.map((tag) => normalizeTag(tag));
  const onlyOriginal = normalizedTags.length > 0 && normalizedTags.every((tag) => ORIGINAL_TAGS.has(tag));
  if (onlyOriginal || ORIGINAL_TAGS.has(normalizedCharacter)) {
    return { type: 'original', title: null, source: 'tag' };
  }

  const realTags = rawTags.filter((tag) => {
    const normalized = normalizeTag(tag);
    return normalized && !META_COPYRIGHT_TAGS.has(normalized);
  });
  const prioritized = prioritizeCopyrightTags(characterTag, realTags);
  let lookupTags = prioritized.tags;
  const needsCanonicalTag = Boolean(characterTag) &&
    (!lookupTags.length || (lookupTags.length > 1 && !prioritized.hintMatched));
  let unresolvedAmbiguousTags = lookupTags.length > 1 && !prioritized.hintMatched;

  if (needsCanonicalTag) {
    const canonicalTags = await danbooruCopyrights(characterTag, deadline);
    if (canonicalTags.length) {
      const seen = new Set(canonicalTags.map(normalizeTag));
      lookupTags = [
        ...canonicalTags,
        ...lookupTags.filter((tag) => !seen.has(normalizeTag(tag))),
      ];
      unresolvedAmbiguousTags = false;
    }
  }

  const copyrightNorms = lookupTags.map((tag) => normalizeTag(tag)).filter(Boolean);
  if (!unresolvedAmbiguousTags) {
    for (const tag of lookupTags.slice(0, MAX_CLASSIFICATION_TAGS)) {
      const result = await wikidataClassify(tag.replace(/_/g, ' '), deadline);
      if (result) return result;
    }

    for (const tag of lookupTags.slice(0, MAX_CLASSIFICATION_TAGS)) {
      const result = await availableCatalogClassify(tag.replace(/_/g, ' '), deadline);
      if (result) return result;
    }
  }

  if (characterTag) {
    const result = await anilistCharacterClassify(characterTag, copyrightNorms, deadline);
    if (result) return result;
  }

  if (!unresolvedAmbiguousTags) {
    for (const tag of lookupTags.slice(0, MAX_CLASSIFICATION_TAGS)) {
      const result = await anilistMediaClassify(tag.replace(/_/g, ' '), deadline);
      if (result) return result;
    }
  }

  return null;
}
