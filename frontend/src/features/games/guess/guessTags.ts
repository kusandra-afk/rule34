/**
 * Чистые утилиты нормализации, фильтрации и ранжирования тегов для «Больше / Меньше».
 */

export const MAX_ARTS_PER_ENTRY = 15;

const JUNK_CHARACTER_TAGS = new Set([
    'fan character',
    'fan characters',
    'fanmade character',
    'original character',
    'original characters',
    'original',
    'oc',
    'ocs',
    'unknown character',
    'unknown',
    'character request',
    'no character',
    'self insert',
    'reader',
    'you',
    'viewer',
    'male protagonist',
    'female protagonist',
    'protagonist',
    'player character',
    'player',
    'nameless character',
    'character',
    'characters',
    'persona',
    'personas',
    'generic character',
    'unidentified character',
    'character placeholder',
    'character tag',
]);

const JUNK_CHARACTER_PATTERNS = [
    /\bfan[_ ]?character\b/,
    /\boriginal[_ ]?character\b/,
    /\bcharacter[_ ]?request\b/,
    /\bunknown\b/,
    /\bnameless\b/,
    /\bunnamed\b/,
    /\bbackground[_ ]character\b/,
    /\bnpc\b/,
    /^characters?(?:\s+\d+)?$/,
    /^personas?(?:\s+\d+)?$/,
    /\b(?:generic|unnamed|unidentified)\s+(?:character|persona)\b/,
    /^(generation|gen)[_ ]?\d+\b/,
    /\bgeneration[_ ]?\d+\b/,
    /\bpokemon$/,
    /\beeveelution(s)?\b/,
    /\bspecies\b/,
    /\bcrossover\b/,
];

export const JUNK_COPYRIGHT_TAGS = new Set([
    'original',
    'original character',
    'original characters',
    'oc',
    'ocs',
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
    'character',
    'characters',
    'unknown character',
    'generic character',
    'unnamed character',
    'unidentified character',
    'character placeholder',
    'character tag',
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

const ORIGINAL_ONLY_TAGS = new Set(['original', 'original character', 'original characters', 'oc', 'ocs']);

/** Приводит тег к сравнимому виду: нижний регистр, только буквы и цифры. */
export function normalizeTag(tag: string): string {
    return typeof tag === 'string'
        ? tag
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, ' ')
              .trim()
        : '';
}

export function dedupeKey(tag: string): string {
    return normalizeTag(tag);
}

export function isJunkCharacterTag(tag: string): boolean {
    if (typeof tag !== 'string' || !tag.trim()) return true;
    const n = normalizeTag(tag);
    if (!n) return true;
    if (JUNK_CHARACTER_TAGS.has(n)) return true;
    return JUNK_CHARACTER_PATTERNS.some((re) => re.test(n));
}

/** Достаёт подсказку франшизы из скобок тега персонажа: "2b_(nier:automata)" -> "nier automata". */
function extractParenHint(tag: string): string {
    if (typeof tag !== 'string') return '';
    const m = tag.match(/\(([^)]+)\)\s*$/);
    if (!m) return '';
    return normalizeTag(m[1].replace(/_/g, ' '));
}

function hintMatchesCopyright(hint: string, normCopyright: string): number {
    if (!hint || !normCopyright) return 0;
    if (normCopyright === hint) return 3;
    const hintTokens = hint.split(' ').filter((w) => w.length >= 2);
    const copyTokens = normCopyright.split(' ').filter((w) => w.length >= 2);
    if (!hintTokens.length || !copyTokens.length) return 0;
    if (normCopyright.startsWith(hint + ' ') || hint.startsWith(normCopyright + ' ')) return 2;
    const copySet = new Set(copyTokens);
    if (hintTokens.every((w) => copySet.has(w))) return 2;
    const hintSet = new Set(hintTokens);
    if (copyTokens.every((w) => hintSet.has(w)) && copyTokens.length >= 2) return 1;
    return 0;
}

/**
 * Ранжирует copyright-теги персонажа:
 * 1) совпадение со скобками в теге персонажа (защищает от кроссоверов),
 * 2) частота совместного появления на постах этого персонажа,
 * 3) более конкретный тег при равенстве (без суффикса "_(series)").
 * Редкие кроссовер-теги отбрасываются, если есть явная доминирующая франшиза.
 */
export function rankCopyrightTags(characterTag: string, counts: Record<string, number>, rawTags: Set<string>): string[] {
    const hint = extractParenHint(characterTag);
    const items: Array<{ tag: string; norm: string; count: number; hintScore: number; isSeries: boolean }> = [];
    let hasOriginal = false;

    for (const tag of rawTags) {
        const norm = normalizeTag(tag.replace(/_/g, ' '));
        if (!norm) continue;
        if (ORIGINAL_ONLY_TAGS.has(norm)) {
            hasOriginal = true;
            continue;
        }
        if (JUNK_COPYRIGHT_TAGS.has(norm)) continue;
        const count = counts[tag] || 1;
        const hintScore = hintMatchesCopyright(hint, norm);
        const isSeries = /_\(series\)$/i.test(tag) || /\bseries$/.test(norm);
        items.push({ tag, norm, count, hintScore, isSeries });
    }

    if (!items.length) {
        return hasOriginal ? ['original'] : [];
    }

    items.sort((a, b) => {
        if (b.hintScore !== a.hintScore) return b.hintScore - a.hintScore;
        if (b.count !== a.count) return b.count - a.count;
        if (a.isSeries !== b.isSeries) return a.isSeries ? 1 : -1;
        return a.norm.length - b.norm.length;
    });

    const maxCount = Math.max(...items.map((x) => x.count));
    const filtered = items.filter((item) => {
        if (item.hintScore > 0) return true;
        if (maxCount >= 2 && item.count === 1 && item.count < maxCount * 0.45) return false;
        return true;
    });

    return (filtered.length ? filtered : items).slice(0, 4).map((x) => x.tag);
}

export function prettifyTag(tag: string): string {
    if (typeof tag !== 'string') return '';
    return tag
        .replace(/_/g, ' ')
        .replace(/\s*\([^)]*\)\s*$/, '')
        .replace(/[\u0000-\u001f\u007f-\u009f]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu, '')
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** URL картинки поста в порядке предпочтения — одинаково нужен и офлайну, и онлайну. */
export function postImageUrl(post: { sample_url?: string; preview_url?: string; file_url?: string } | null | undefined): string {
    if (!post) return '';
    return post.sample_url || post.preview_url || post.file_url || '';
}
