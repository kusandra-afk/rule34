/**
 * "Больше / Меньше" — угадай, у какого персонажа больше постов на Rule34.
 * Счёт строится на реальных данных (tag_info.count из уже загруженных постов),
 * классификация франшизы (аниме/игра/манга) — асинхронное украшение поверх,
 * никогда не блокирует саму механику игры.
 */
import { fetchPosts } from '../../../shared/services/api';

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

    _collectFromPosts(posts: any[]): void {
        for (const post of posts || []) {
            const tagInfo = post && post.tag_info;
            if (!Array.isArray(tagInfo)) continue;
            const copyrightTags: string[] = tagInfo
                .filter((x: any) => x && x.type === 'copyright' && typeof x.tag === 'string' && x.tag.trim())
                .map((x: any) => x.tag.trim());
            for (const t of tagInfo) {
                if (!t || t.type !== 'character' || typeof t.tag !== 'string' || !t.tag.trim()) continue;
                const count = Number(t.count);
                if (!Number.isFinite(count) || count < 2) continue;
                const tag = t.tag.trim();
                if (isJunkCharacterTag(tag)) continue;

                const existing = this.byTag.get(tag);
                if (existing) {
                    this._addArt(existing, post);
                    continue;
                }

                const key = dedupeKey(tag);
                const twin = this.byKey.get(key);
                if (twin) {
                    if (count > twin.count) {
                        twin.tag = tag;
                        twin.count = count;
                        twin.copyrightTags = copyrightTags;
                        twin._artsLoaded = false;
                    }
                    this.byTag.set(tag, twin);
                    this._addArt(twin, post);
                    continue;
                }

                const entry: GuessEntry = { tag, count, copyrightTags, posts: [], artIndex: 0 };
                this._addArt(entry, post);
                if (!entry.posts.length) continue;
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
            const copyrights = new Set(entry.copyrightTags || []);
            const twin = siblings.find((s) => (s.copyrightTags || []).some((t) => copyrights.has(t)));
            if (!twin) {
                siblings.push(entry);
                continue;
            }
            const keep = entry.count > twin.count ? entry : twin;
            const drop = keep === entry ? twin : entry;
            for (const post of drop.posts) this._addArt(keep, post);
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
            const excludeCopyrights = new Set(exclude.copyrightTags || []);
            const otherFranchise = notSame.filter(
                (c) => !(c.copyrightTags || []).some((t) => excludeCopyrights.has(t))
            );
            if (otherFranchise.length) {
                return otherFranchise[Math.floor(Math.random() * otherFranchise.length)];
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

    async classify(entry: GuessEntry): Promise<any> {
        try {
            const resp = await fetch('/api/game/classify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ characterTag: entry.tag, copyrightTags: entry.copyrightTags }),
            });
            if (!resp.ok) return null;
            const data = await resp.json();
            return data && data.ok ? data.result : null;
        } catch (e) {
            console.warn('[GuessGame] classify failed:', e);
            return null;
        }
    }

    warmUp(): void {
        const items = [...new Set([this.current, this.hidden].filter(Boolean) as GuessEntry[])].map((e) => ({
            characterTag: e.tag,
            copyrightTags: e.copyrightTags,
        }));
        if (!items.length) return;
        fetch('/api/game/prefetch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items }),
        }).catch(() => {});
    }
}
