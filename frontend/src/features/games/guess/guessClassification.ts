import { apiFetch } from '../../../shared/services/backend';
import { IS_WEB } from '../../../shared/runtime';

const CLASSIFICATION_CACHE_KEY = 'r34_web_guess_classifications_v1';
const CLASSIFICATION_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_CLASSIFICATION_CACHE_ENTRIES = 200;
const WIKIPEDIA_SUMMARY_URL = 'https://en.wikipedia.org/api/rest_v1/page/summary/';
const WIKIDATA_API = 'https://www.wikidata.org/w/api.php';
const DANBOORU_POSTS_URL = 'https://danbooru.donmai.us/posts.json';
const KITSU_ANIME_URL = 'https://kitsu.io/api/edge/anime';
const KITSU_MANGA_URL = 'https://kitsu.io/api/edge/manga';
const VNDB_URL = 'https://api.vndb.org/kana/vn';
const ITUNES_SEARCH_URL = 'https://itunes.apple.com/search';
const ANILIST_URL = 'https://graphql.anilist.co';
const CLIENT_CLASSIFICATION_BUDGET_MS = 6000;
const CLIENT_REQUEST_TIMEOUT_MS = 2500;
const SOURCE_RESPONSE_CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_SOURCE_RESPONSE_CACHE_ENTRIES = 200;
const MAX_CLASSIFICATION_TAGS = 2;
const MAX_WIKIPEDIA_LOOKUPS = 200;
const WIKIPEDIA_SMALL_WORDS = new Set([
  'a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'nor',
  'of', 'on', 'or', 'the', 'to', 'up', 'yet', 'no', 'ni', 'wa', 'de',
]);
const ORIGINAL_TAGS = new Set(['original', 'original character', 'original characters', 'oc', 'ocs']);
const META_COPYRIGHT_TAGS = new Set([
  ...ORIGINAL_TAGS,
  'crossover',
  'crossover pairing',
  'parody',
  'fanart',
  'fan art',
  'fanmade',
  'au',
  'alternate universe',
  'meme',
  'memes',
  'nsfw',
  'real life',
  'no copyright',
  'unknown',
  'misc',
  'other',
  'doujinshi',
  'webcomic',
  'comic',
  'manga',
  'anime',
  'video game',
  'video games',
  'game',
  'games',
]);

const WIKIPEDIA_CATEGORY_RULES: Array<[RegExp, string]> = [
  [/\b(?:visual novel|eroge)\b/i, 'visual_novel'],
  [/\banime\b/i, 'anime'],
  [/\b(?:manga|manhwa|manhua)\b/i, 'manga'],
  [/\b(?:webcomic|web comic|webtoon|comic book|comic strip|comic series|graphic novel|marvel comics|dc comics)\b/i, 'comic'],
  [/\b(?:animated (?:television |web |musical |comedy |fantasy |action )?(?:series|sitcom|film|movie|comedy)|adult animated|animation media franchise)\b/i, 'cartoon'],
  [/\b(?:video game|computer game|role-playing game|action game|first-person shooter|shooter|platformer|fighting game|gacha game|mobile game|strategy game|survival horror|battle royale|mo?ba)\b/i, 'game'],
  [/\b(?:light novel|media franchise|entertainment franchise|multimedia franchise)\b/i, 'franchise'],
];

const WIKIPEDIA_REJECT_DESCRIPTION =
  /\b(?:disambiguation|chemical|garment|clothing|soundtrack|album|extended play|ep|song|single|island|city|country|species|actor|actress|singer|author|artist|person|politician|footballer|episode)\b/i;

const WIKIDATA_P31_CATEGORIES = new Map<string, string>([
  ['Q63952888', 'anime'], ['Q20650540', 'anime'], ['Q220898', 'anime'], ['Q1107', 'anime'],
  ['Q21198342', 'manga'], ['Q74262765', 'manga'], ['Q754669', 'manga'], ['Q8274', 'manga'],
  ['Q689445', 'visual_novel'], ['Q1046788', 'visual_novel'],
  ['Q141546978', 'game'], ['Q7058673', 'game'], ['Q7889', 'game'],
  ['Q213369', 'comic'], ['Q7978994', 'comic'], ['Q14406742', 'comic'],
  ['Q1760610', 'comic'], ['Q838795', 'comic'], ['Q1004', 'comic'],
  ['Q117467246', 'cartoon'], ['Q581714', 'cartoon'], ['Q202866', 'cartoon'],
  ['Q196600', 'franchise'], ['Q747381', 'franchise'],
]);

const WIKIDATA_EXACT_LABELS: Array<[string, string]> = [
  ['anime television series', 'anime'],
  ['anime film', 'anime'],
  ['original video animation', 'anime'],
  ['anime', 'anime'],
  ['manga series', 'manga'],
  ['manhwa series', 'manga'],
  ['manhua', 'manga'],
  ['manga', 'manga'],
  ['visual novel', 'visual_novel'],
  ['eroge', 'visual_novel'],
  ['video game franchise', 'game'],
  ['video game series', 'game'],
  ['video game', 'game'],
  ['web comic', 'comic'],
  ['webcomic', 'comic'],
  ['webtoon', 'comic'],
  ['comic book series', 'comic'],
  ['comic book', 'comic'],
  ['comic strip', 'comic'],
  ['comics', 'comic'],
  ['comic', 'comic'],
  ['animated television series', 'cartoon'],
  ['animated series', 'cartoon'],
  ['animated film', 'cartoon'],
  ['animated sitcom', 'cartoon'],
  ['media franchise', 'franchise'],
  ['franchise', 'franchise'],
  ['light novel', 'franchise'],
];

export interface GuessClassificationResult {
  type: string;
  title?: string | null;
  source?: string;
  degraded?: boolean;
  failed?: boolean;
  [key: string]: unknown;
}

export interface GuessClassificationOutcome {
  result: GuessClassificationResult | null;
  status: number | null;
  cached: boolean;
}

export interface GuessClassificationRequest {
  characterTag: string;
  copyrightTags: string[];
}

interface StoredClassification {
  savedAt: number;
  result: GuessClassificationResult;
}

type StoredClassificationCache = Record<string, StoredClassification>;

const inFlightClassifications = new Map<string, Promise<GuessClassificationOutcome>>();
const inFlightBrowserClassifications = new Map<string, Promise<GuessClassificationResult | null>>();
const wikipediaLookupCache = new Map<string, Promise<GuessClassificationResult | null>>();
const danbooruCopyrightCache = new Map<string, string[]>();
const sourceResponseCache = new Map<string, { savedAt: number; payload: unknown }>();
const sourceWarnings = new Set<string>();
let storageWarningShown = false;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isClassificationResult(value: unknown): value is GuessClassificationResult {
  return isRecord(value) && typeof value.type === 'string';
}

function classificationKey(characterTag: string, copyrightTags: string[]): string {
  const normalizedTags = Array.from(
    new Set(copyrightTags.map((tag) => tag.trim().toLowerCase()).filter(Boolean)),
  ).sort();
  return JSON.stringify([characterTag.trim().toLowerCase(), normalizedTags]);
}

function normalizeTag(tag: string): string {
  return tag.toLowerCase().replace(/_/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
}

function titleCaseWikipediaName(rawName: string): string {
  return rawName
    .replace(/_/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
    .split(/([/:])/)
    .map((part) => {
      if (part === '/' || part === ':') return part;
      return part
        .split(' ')
        .filter(Boolean)
        .map((word, index) => {
          const lower = word.toLowerCase();
          if (index > 0 && WIKIPEDIA_SMALL_WORDS.has(lower)) return lower;
          if (word === word.toUpperCase() && word.length <= 4) return word;
          return word
            .split('-')
            .map((segment) => segment.slice(0, 1).toUpperCase() + segment.slice(1))
            .join('-');
        })
        .join(' ');
    })
    .join('');
}

function hintMatchScore(hint: string, normalizedTag: string): number {
  if (!hint || !normalizedTag) return 0;
  if (normalizedTag === hint) return 3;
  const hintWords = hint.split(' ').filter((word) => word.length >= 2);
  const tagWords = normalizedTag.split(' ').filter((word) => word.length >= 2);
  if (!hintWords.length || !tagWords.length) return 0;
  if (normalizedTag.startsWith(`${hint} `) || hint.startsWith(`${normalizedTag} `)) return 2;
  if (hintWords.every((word) => tagWords.includes(word))) return 2;
  if (tagWords.length >= 2 && tagWords.every((word) => hintWords.includes(word))) return 1;
  return 0;
}

function wikipediaCategory(description: string): string | null {
  if (!description || WIKIPEDIA_REJECT_DESCRIPTION.test(description)) return null;
  return WIKIPEDIA_CATEGORY_RULES.find(([pattern]) => pattern.test(description))?.[1] ?? null;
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
    warnSourceUnavailable(source, error);
    return null;
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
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

function titleIsExact(candidate: unknown, query: string): boolean {
  if (typeof candidate !== 'string' || !candidate.trim()) return false;
  const normalizedQuery = normalizeTag(query);
  if (!normalizedQuery) return false;
  const normalizedCandidate = normalizeTag(candidate);
  if (normalizedCandidate === normalizedQuery) return true;
  const head = normalizeTag(candidate.split(/[:–—-]/, 1)[0]);
  return head !== '' && head === normalizedQuery;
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
      return null;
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
      const mediaOrder = Number(wikipediaCategory(leftDescription) !== null) -
        Number(wikipediaCategory(rightDescription) !== null);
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
      if (!normalized || ORIGINAL_TAGS.has(normalized) || seen.has(tag)) continue;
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

function prioritizeCopyrightTags(
  characterTag: string,
  tags: string[],
): { tags: string[]; hintMatched: boolean } {
  const match = characterTag.match(/\(([^)]+)\)\s*$/);
  const hint = match ? normalizeTag(match[1]) : '';
  if (!hint || !tags.length) return { tags, hintMatched: false };

  const ranked = tags
    .map((tag, index) => ({
      tag,
      index,
      score: hintMatchScore(hint, normalizeTag(tag)),
    }))
    .sort((left, right) => right.score - left.score || left.index - right.index);
  return {
    tags: ranked.map(({ tag }) => tag),
    hintMatched: ranked.some(({ score }) => score > 0),
  };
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

function characterNameMatches(character: Record<string, unknown>, queryNorm: string): boolean {
  if (!queryNorm) return false;
  const name = isRecord(character.name) ? character.name : {};
  const queryWords = queryNorm.split(' ');
  return [name.full, name.native].some((candidate) => {
    if (typeof candidate !== 'string') return false;
    const candidateNorm = normalizeTag(candidate);
    return candidateNorm === queryNorm ||
      queryWords.every((word) => candidateNorm.split(' ').includes(word));
  });
}

function titleMatchesCopyright(title: Record<string, unknown>, copyrightNorms: string[]): boolean {
  if (!copyrightNorms.length) return false;
  for (const candidate of [title.romaji, title.english]) {
    if (typeof candidate !== 'string') continue;
    const normalizedTitle = normalizeTag(candidate);
    const titleHead = normalizeTag(candidate.split(/[:–—-]/, 1)[0]);
    const titleWords = new Set(normalizedTitle.split(' '));
    for (const copyrightNorm of copyrightNorms) {
      if (!copyrightNorm) continue;
      if (normalizedTitle === copyrightNorm || titleHead === copyrightNorm) return true;
      if (copyrightNorm.length < 4 || normalizedTitle.length < 4) continue;
      const copyrightWords = copyrightNorm.split(' ');
      const normalizedWords = normalizedTitle.split(' ');
      if (copyrightWords.length >= 2 && copyrightWords.every((word) => titleWords.has(word))) return true;
      if (normalizedWords.length >= 2 && normalizedWords.every((word) => copyrightNorm.split(' ').includes(word))) {
        return true;
      }
    }
  }
  return false;
}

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
