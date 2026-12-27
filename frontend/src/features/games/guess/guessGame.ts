/**
 * "Больше / Меньше" — угадай, у какого персонажа больше постов на Rule34.
 * Счёт строится на реальных данных (tag_info.count из уже загруженных постов),
 * классификация франшизы (аниме/игра/манга) — асинхронное украшение поверх,
 * никогда не блокирует саму механику игры.
 */
import { fetchPosts } from '../../../shared/services/api';
import { IS_WEB } from '../../../shared/runtime';
import { showToast } from '../../../shared/utils/toast';
import {
    hasCachedGuessClassification,
    prefetchGuessClassifications,
    requestGuessClassification,
    type GuessClassificationResult,
} from './guessClassification';

const BEST_SCORE_KEY = 'r34_guess_best_score';

export const MAX_ARTS_PER_ENTRY = 15;

const COUNT_THRESHOLDS = [4000, 1500, 500, 100, 2];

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

function isJunkCharacterTag(tag: string): boolean {
    if (typeof tag !== 'string' || !tag.trim()) return true;
    const n = normalizeTag(tag);
    if (!n) return true;
    if (JUNK_CHARACTER_TAGS.has(n)) return true;
    return JUNK_CHARACTER_PATTERNS.some((re) => re.test(n));
}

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
function rankCopyrightTags(characterTag: string, counts: Record<string, number>, rawTags: Set<string>): string[] {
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

/** Приводит тег к сравнимому виду: нижний регистр, только буквы и цифры. */
export function normalizeTag(tag: string): string {
    return typeof tag === 'string'
        ? tag
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, ' ')
              .trim()
        : '';
}

function dedupeKey(tag: string): string {
    return normalizeTag(tag);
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
export function postImageUrl(post: any): string {
    if (!post) return '';
    return post.sample_url || post.preview_url || post.file_url || '';
}

export interface GuessEntry {
    tag: string;
    count: number;
    copyrightTags: string[];
    posts: any[];
    artIndex: number;
    _copyrightCounts?: Record<string, number>;
    _copyrightPostIds?: Set<string>;
    _rawCopyrightTags?: Set<string>;
    _artsLoading?: boolean;
    _artsLoaded?: boolean;
}

export interface GuessResult {
    correct: boolean;
    revealed: GuessEntry;
    gameOver: boolean;
    poolExhausted?: boolean;
    score: number;
    best: number;
}

export class GuessGame {
    private _webClassificationNoticeShown = false;

    getGallery: () => any;
    pool: GuessEntry[];
    byTag: Map<string, GuessEntry>;
    byKey: Map<string, GuessEntry>;
    thresholdIndex: number;
    current: GuessEntry | null;
    hidden: GuessEntry | null;
    score: number;
    best: number;
    active: boolean;
    _classifyCache: Map<string, GuessClassificationResult>;
    _warmedKeys: Set<string>;

    constructor({ getGallery }: { getGallery?: () => any } = {}) {
        this.getGallery = typeof getGallery === 'function' ? getGallery : () => null;
        this.pool = [];
        this.byTag = new Map();
        this.byKey = new Map();
        this.thresholdIndex = 0;
        this.current = null;
        this.hidden = null;
        this.score = 0;
        this.best = parseInt(localStorage.getItem(BEST_SCORE_KEY) || '0', 10) || 0;
        this.active = false;
        this._classifyCache = new Map();
        this._warmedKeys = new Set();
    }

    get threshold(): number {
        return COUNT_THRESHOLDS[this.thresholdIndex];
    }

    _eligible(): GuessEntry[] {
        return this.pool.filter((e) => e.count >= this.threshold);
    }

    _addArt(entry: GuessEntry, post: any): void {
        if (!post || !post.id) return;
        if (!postImageUrl(post)) return;
        if (entry.posts.length >= MAX_ARTS_PER_ENTRY) return;
        if (entry.posts.some((p) => String(p.id) === String(post.id))) return;
        entry.posts.push(post);
    }

    _recordCopyrights(entry: GuessEntry, post: any, copyrightTags: string[]): boolean {
        if (!copyrightTags.length) return false;
        if (!entry._copyrightCounts) entry._copyrightCounts = {};
        if (!entry._copyrightPostIds) entry._copyrightPostIds = new Set();
        if (!entry._rawCopyrightTags) entry._rawCopyrightTags = new Set();

        const pid = post && post.id != null ? String(post.id) : '';
        if (pid && entry._copyrightPostIds.has(pid)) return false;
        if (pid) entry._copyrightPostIds.add(pid);

        const prevPrimary = entry.copyrightTags[0] || '';
        const seenInPost = new Set<string>();
        for (const ct of copyrightTags) {
            if (!ct || seenInPost.has(ct)) continue;
            seenInPost.add(ct);
            entry._rawCopyrightTags.add(ct);
            entry._copyrightCounts[ct] = (entry._copyrightCounts[ct] || 0) + 1;
        }
        entry.copyrightTags = rankCopyrightTags(entry.tag, entry._copyrightCounts, entry._rawCopyrightTags);
        return (entry.copyrightTags[0] || '') !== prevPrimary;
    }

    _extractCopyrightTags(post: any): string[] {
        const tagInfo = post && post.tag_info;
        if (!Array.isArray(tagInfo)) return [];
        return tagInfo
            .filter((x: any) => x && x.type === 'copyright' && typeof x.tag === 'string' && x.tag.trim())
            .map((x: any) => x.tag.trim());
    }

    _collectFromPosts(posts: any[]): void {
        for (const post of posts || []) {
            const tagInfo = post && post.tag_info;
            if (!Array.isArray(tagInfo)) continue;
            const copyrightTags = this._extractCopyrightTags(post);
            for (const t of tagInfo) {
                if (!t || t.type !== 'character' || typeof t.tag !== 'string' || !t.tag.trim()) continue;
                const count = Number(t.count);
                if (!Number.isFinite(count) || count < 2) continue;
                const tag = t.tag.trim();
                if (isJunkCharacterTag(tag)) continue;

                const existing = this.byTag.get(tag);
                if (existing) {
                    this._recordCopyrights(existing, post, copyrightTags);
                    this._addArt(existing, post);
                    continue;
                }

                const key = dedupeKey(tag);
                const twin = this.byKey.get(key);
                if (twin) {
                    if (count > twin.count) {
                        twin.tag = tag;
                        twin.count = count;
                        twin._artsLoaded = false;
                    }
                    this._recordCopyrights(twin, post, copyrightTags);
                    this.byTag.set(tag, twin);
                    this._addArt(twin, post);
                    continue;
                }

                const entry: GuessEntry = { tag, count, copyrightTags: [], posts: [], artIndex: 0 };
                this._addArt(entry, post);
                if (!entry.posts.length) continue;
                this._recordCopyrights(entry, post, copyrightTags);
                this.byTag.set(tag, entry);
                this.byKey.set(key, entry);
                this.pool.push(entry);
            }
        }
    }

    _collapseTwins(): void {
        const byBase = new Map<string, GuessEntry[]>();
        const dropped = new Set<GuessEntry>();

        for (const entry of this.pool) {
            const base = normalizeTag(entry.tag.replace(/_?\([^)]*\)\s*$/, ''));
            if (!base) continue;
            const siblings = byBase.get(base);
            if (!siblings) {
                byBase.set(base, [entry]);
                continue;
            }
            const primary = entry.copyrightTags[0];
            const twin = primary
                ? siblings.find((s) => s.copyrightTags[0] === primary)
                : undefined;
            if (!twin) {
                siblings.push(entry);
                continue;
            }
            const keep = entry.count > twin.count ? entry : twin;
            const drop = keep === entry ? twin : entry;
            for (const post of drop.posts) {
                this._recordCopyrights(keep, post, this._extractCopyrightTags(post));
                this._addArt(keep, post);
            }
            dropped.add(drop);
            if (keep === entry) {
                siblings[siblings.indexOf(twin)] = entry;
            }
        }

        if (dropped.size) {
            this.pool = this.pool.filter((e) => !dropped.has(e));
            for (const [tag, entry] of this.byTag) {
                if (dropped.has(entry)) this.byTag.delete(tag);
            }
            for (const [key, entry] of this.byKey) {
                if (dropped.has(entry)) this.byKey.delete(key);
            }
            console.log('[GuessGame] Схлопнуто тегов-двойников:', dropped.size);
        }
    }

    async _fetchMore(query: string): Promise<number> {
        try {
            const data: any = await fetchPosts(query, false, 0);
            const fresh: any[] = Array.isArray(data)
                ? data
                : Array.isArray(data && data.post)
                ? data.post
                : data && data.post
                ? [data.post]
                : [];
            this._collectFromPosts(fresh);
            return fresh.length;
        } catch (e) {
            console.error('[GuessGame] Failed to fetch posts for', query, e);
            return 0;
        }
    }

    async ensurePool(minSize = 6): Promise<boolean> {
        const gallery = this.getGallery();
        const isFavActive = gallery && gallery.isFavoritesActive;
        const posts: any[] =
            gallery && Array.isArray(isFavActive ? gallery.favoritesPosts : gallery.currentPosts)
                ? isFavActive
                    ? gallery.favoritesPosts
                    : gallery.currentPosts
                : [];
        this._collectFromPosts(posts);

        this._collapseTwins();

        let attempts = 0;
        while (this._eligible().length < minSize && attempts < 6) {
            attempts++;
            if (!(await this._fetchMore('sort:random'))) break;
            this._collapseTwins();
        }

        while (this._eligible().length < 2 && this.thresholdIndex < COUNT_THRESHOLDS.length - 1) {
            this.thresholdIndex++;
            console.warn('[GuessGame] Понижаю порог популярности до', this.threshold);
        }

        return this._eligible().length >= 2;
    }

    async ensureArts(entry: GuessEntry | null): Promise<void> {
        if (!entry || entry.posts.length >= MAX_ARTS_PER_ENTRY || entry._artsLoading || entry._artsLoaded) return;
        entry._artsLoading = true;
        try {
            const data: any = await fetchPosts(entry.tag, false, 0);
            const fresh: any[] = Array.isArray(data)
                ? data
                : Array.isArray(data && data.post)
                ? data.post
                : data && data.post
                ? [data.post]
                : [];
            for (const post of fresh) {
                const postCopyrights = this._extractCopyrightTags(post);
                if (postCopyrights.length) {
                    this._recordCopyrights(entry, post, postCopyrights);
                }
                this._addArt(entry, post);
                if (entry.posts.length >= MAX_ARTS_PER_ENTRY) break;
            }
            entry._artsLoaded = true;
        } catch (e) {
            console.warn('[GuessGame] Failed to load extra arts for', entry.tag, e);
        } finally {
            entry._artsLoading = false;
        }
    }

    _pickRandom(exclude: GuessEntry | null): GuessEntry | null {
        const eligible = this._eligible();
        const excludeBase = exclude ? normalizeTag(exclude.tag.replace(/_?\([^)]*\)\s*$/, '')) : null;
        const notSame = exclude
            ? eligible.filter(
                  (c) =>
                      c.tag !== exclude.tag &&
                      normalizeTag(c.tag.replace(/_?\([^)]*\)\s*$/, '')) !== excludeBase
              )
            : eligible;
        if (!notSame.length) return null;

        if (exclude) {
            const excludePrimary = exclude.copyrightTags && exclude.copyrightTags[0];
            if (excludePrimary) {
                const otherFranchise = notSame.filter(
                    (c) => (c.copyrightTags && c.copyrightTags[0]) !== excludePrimary
                );
                if (otherFranchise.length) {
                    return otherFranchise[Math.floor(Math.random() * otherFranchise.length)];
                }
            }
        }
        return notSame[Math.floor(Math.random() * notSame.length)];
    }

    async _preparePair(): Promise<void> {
        if (!this.current || !this.hidden) return;
        await Promise.all([this.ensureArts(this.current), this.ensureArts(this.hidden)]);
        this.current.artIndex = 0;
        this.hidden.artIndex = 0;
        const leftId = String((this.current.posts[0] || {}).id);
        const rightId = String((this.hidden.posts[0] || {}).id);
        if (leftId === rightId && this.hidden.posts.length > 1) {
            this.hidden.artIndex = 1;
        }
    }

    async startRound(): Promise<boolean> {
        const ok = await this.ensurePool(6);
        this.score = 0;
        this.active = ok;
        if (!ok) return false;
        this.current = this._pickRandom(null);
        this.hidden = this._pickRandom(this.current);
        if (!this.hidden) {
            await this.ensurePool(this._eligible().length + 4);
            this.hidden = this._pickRandom(this.current);
        }
        this.active = !!(this.current && this.hidden);
        if (this.active) {
            this.warmUp();
            await this._preparePair();
        }
        return this.active;
    }

    async guess(direction: 'more' | 'less'): Promise<GuessResult | null> {
        if (!this.active || !this.current || !this.hidden) return null;
        const correct =
            direction === 'more'
                ? this.hidden.count >= this.current.count
                : this.hidden.count <= this.current.count;

        const revealed = this.hidden;

        if (correct) {
            this.score++;
            if (this.score > this.best) {
                this.best = this.score;
                localStorage.setItem(BEST_SCORE_KEY, String(this.best));
            }
            this.current = this.hidden;
            this.hidden = this._pickRandom(this.current);
            if (!this.hidden) {
                await this.ensurePool(this._eligible().length + 4);
                this.hidden = this._pickRandom(this.current);
                if (!this.hidden) {
                    this.active = false;
                    return {
                        correct: true,
                        revealed,
                        gameOver: true,
                        poolExhausted: true,
                        score: this.score,
                        best: this.best,
                    };
                }
            }
            this.warmUp();
        } else {
            this.active = false;
        }

        return { correct, revealed, gameOver: !correct, score: this.score, best: this.best };
    }

    async prepareNext(): Promise<void> {
        await this._preparePair();
    }

    _entryClassifyKey(entry: GuessEntry): string {
        return `${entry.tag}|${(entry.copyrightTags || []).join('|')}`;
    }

    async classify(entry: GuessEntry): Promise<GuessClassificationResult | null> {
        const key = this._entryClassifyKey(entry);
        const cached = this._classifyCache.get(key);
        if (cached) return cached;
        try {
            const outcome = await requestGuessClassification(entry.tag, entry.copyrightTags);
            if (!outcome.result) {
                if (IS_WEB && outcome.status === 503 && !this._webClassificationNoticeShown) {
                    this._webClassificationNoticeShown = true;
                    showToast('Определение франшизы временно недоступно в веб-версии.', 'info');
                }
                return null;
            }
            const result = outcome.result;
            if (result && !result.degraded && !result.failed) {
                this._classifyCache.set(key, result);
            }
            return result;
        } catch (e) {
            console.warn('[GuessGame] classify failed:', e);
            return null;
        }
    }

    warmUp(): void {
        const priority = [this.current, this.hidden].filter(Boolean) as GuessEntry[];
        const extra = this._eligible().filter((e) => !priority.includes(e));
        const candidates = [...new Set([...priority, ...extra])];
        const items: Array<{ characterTag: string; copyrightTags: string[] }> = [];

        for (const e of candidates) {
            const key = this._entryClassifyKey(e);
            if (
                this._classifyCache.has(key) ||
                this._warmedKeys.has(key) ||
                hasCachedGuessClassification(e.tag, e.copyrightTags)
            ) {
                continue;
            }
            this._warmedKeys.add(key);
            items.push({ characterTag: e.tag, copyrightTags: e.copyrightTags });
            if (items.length >= 8) break;
        }

        if (!items.length) return;
        void prefetchGuessClassifications(items).catch((error) => {
            console.warn('[GuessGame] Classification prefetch failed:', error);
        });
    }
}
