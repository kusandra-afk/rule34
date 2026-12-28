export const WIKIPEDIA_SUMMARY_URL = 'https://en.wikipedia.org/api/rest_v1/page/summary/';
export const WIKIDATA_API = 'https://www.wikidata.org/w/api.php';
export const DANBOORU_POSTS_URL = 'https://danbooru.donmai.us/posts.json';
export const KITSU_ANIME_URL = 'https://kitsu.io/api/edge/anime';
export const KITSU_MANGA_URL = 'https://kitsu.io/api/edge/manga';
export const VNDB_URL = 'https://api.vndb.org/kana/vn';
export const ITUNES_SEARCH_URL = 'https://itunes.apple.com/search';
export const ANILIST_URL = 'https://graphql.anilist.co';
export const CLIENT_CLASSIFICATION_BUDGET_MS = 6000;
export const CLIENT_REQUEST_TIMEOUT_MS = 2500;
export const SOURCE_RESPONSE_CACHE_TTL_MS = 15 * 60 * 1000;
export const MAX_SOURCE_RESPONSE_CACHE_ENTRIES = 200;
export const MAX_CLASSIFICATION_TAGS = 2;
export const MAX_WIKIPEDIA_LOOKUPS = 200;

const WIKIPEDIA_SMALL_WORDS = new Set([
  'a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'nor',
  'of', 'on', 'or', 'the', 'to', 'up', 'yet', 'no', 'ni', 'wa', 'de',
]);

export const ORIGINAL_TAGS = new Set([
  'original', 'original character', 'original characters', 'oc', 'ocs',
]);

export const META_COPYRIGHT_TAGS = new Set([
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
  [/\b(?:animated (?:television |web |musical |comedy |fantasy |action )?(?:series|sitcom|film|movie|comedy)|adult animated|animation media franchise|web animation)\b/i, 'cartoon'],
  [/\b(?:video game|computer game|action role-playing(?: game)?|role-playing(?: video)? game|action game|first-person shooter|third-person shooter|shooter|platformer|fighting game|gacha game|mobile game|strategy game|survival horror|battle royale|adventure game|horror game|rhythm game|sandbox game|simulation game|puzzle game|indie game|open-world|metroidvania|roguelike|roguelite|hack and slash|mo?ba)\b/i, 'game'],
  [/\b(?:light novel|media franchise|entertainment franchise|multimedia franchise|multimedia project)\b/i, 'franchise'],
];

const WIKIPEDIA_REJECT_DESCRIPTION =
  /\b(?:disambiguation|chemical|garment|clothing|soundtrack|album|extended play|ep|song|island|city|country|species|actor|actress|singer|author|artist|politician|footballer|episode)\b|\bsingle\b(?!-player|\s+player)|(?<!first-)(?<!third-)(?<!first\s)(?<!third\s)\bperson\b(?!-shooter|\s+(?:shooter|game|perspective|view|action))/i;

export const WIKIDATA_P31_CATEGORIES = new Map<string, string>([
  ['Q63952888', 'anime'], ['Q20650540', 'anime'], ['Q220898', 'anime'], ['Q1107', 'anime'],
  ['Q21198342', 'manga'], ['Q74262765', 'manga'], ['Q754669', 'manga'], ['Q8274', 'manga'],
  ['Q689445', 'visual_novel'], ['Q1046788', 'visual_novel'],
  ['Q141546978', 'game'], ['Q7058673', 'game'], ['Q7889', 'game'],
  ['Q213369', 'comic'], ['Q7978994', 'comic'], ['Q14406742', 'comic'],
  ['Q1760610', 'comic'], ['Q838795', 'comic'], ['Q1004', 'comic'],
  ['Q117467246', 'cartoon'], ['Q581714', 'cartoon'], ['Q202866', 'cartoon'],
  ['Q196600', 'franchise'], ['Q747381', 'franchise'],
]);

export const WIKIDATA_EXACT_LABELS: Array<[string, string]> = [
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

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isClassificationResult(value: unknown): value is GuessClassificationResult {
  return isRecord(value) && typeof value.type === 'string';
}

export function classificationKey(characterTag: string, copyrightTags: string[]): string {
  const normalizedTags = Array.from(
    new Set(copyrightTags.map((tag) => tag.trim().toLowerCase()).filter(Boolean)),
  ).sort();
  return JSON.stringify([characterTag.trim().toLowerCase(), normalizedTags]);
}

export function normalizeTag(tag: string): string {
  return tag.toLowerCase().replace(/_/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
}

export function titleCaseWikipediaName(rawName: string): string {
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

export function hintMatchScore(hint: string, normalizedTag: string): number {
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

export function wikipediaCategory(description: string): string | null {
  if (!description || WIKIPEDIA_REJECT_DESCRIPTION.test(description)) return null;
  let bestCategory: string | null = null;
  let bestIndex = Infinity;
  for (const [pattern, category] of WIKIPEDIA_CATEGORY_RULES) {
    const match = pattern.exec(description);
    if (match && match.index < bestIndex) {
      bestIndex = match.index;
      bestCategory = category;
    }
  }
  return bestCategory;
}

export function titleIsExact(candidate: unknown, query: string): boolean {
  if (typeof candidate !== 'string' || !candidate.trim()) return false;
  const normalizedQuery = normalizeTag(query);
  if (!normalizedQuery) return false;
  const normalizedCandidate = normalizeTag(candidate);
  if (normalizedCandidate === normalizedQuery) return true;
  const head = normalizeTag(candidate.split(/[:–—-]/, 1)[0]);
  return head !== '' && head === normalizedQuery;
}

export function prioritizeCopyrightTags(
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

export function characterNameMatches(character: Record<string, unknown>, queryNorm: string): boolean {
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

export function titleMatchesCopyright(title: Record<string, unknown>, copyrightNorms: string[]): boolean {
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
