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

import {
    MAX_ARTS_PER_ENTRY,
    JUNK_COPYRIGHT_TAGS,
    dedupeKey,
    isJunkCharacterTag,
    normalizeTag,
    postImageUrl,
    prettifyTag,
    rankCopyrightTags,
} from './guessTags';

export { MAX_ARTS_PER_ENTRY, JUNK_COPYRIGHT_TAGS, normalizeTag, prettifyTag, postImageUrl };

const BEST_SCORE_KEY = 'r34_guess_best_score';

const COUNT_THRESHOLDS = [4000, 1500, 500, 100, 2];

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
    initialBest: number;
    active: boolean;
    _classifyCache: Map<string, GuessClassificationResult>;
    _warmedKeys: Set<string>;
    _recentTags: string[];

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
        this.initialBest = this.best;
        this.active = false;
        this._classifyCache = new Map();
        this._warmedKeys = new Set();
        this._recentTags = [];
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
                    if (count > existing.count) {
                        existing.count = count;
                    }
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

    async _fetchMore(query: string, page = 0): Promise<number> {
        try {
            const data: any = await fetchPosts(query, false, page);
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
        let fallbackPage = 0;
        while (this._eligible().length < minSize && attempts < 6) {
            attempts++;
            const prevEligible = this._eligible().length;
            const prevPool = this.pool.length;
            const query = fallbackPage > 0 ? 'score:>=20' : 'sort:random';
            const fetched = await this._fetchMore(query, fallbackPage);
            if (!fetched) {
                if (fallbackPage > 0) break;
                fallbackPage = 1;
                continue;
            }
            this._collapseTwins();
            if (this.pool.length === prevPool && this._eligible().length === prevEligible) {
                fallbackPage++;
            }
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
            const targetKey = dedupeKey(entry.tag);
            for (const post of fresh) {
                const tagInfo = post && post.tag_info;
                if (Array.isArray(tagInfo)) {
                    for (const t of tagInfo) {
                        if (!t || t.type !== 'character' || typeof t.tag !== 'string') continue;
                        if (dedupeKey(t.tag) !== targetKey) continue;
                        const cnt = Number(t.count);
                        if (Number.isFinite(cnt) && cnt > entry.count) {
                            entry.count = cnt;
                        }
                    }
                }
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

    _rememberTag(tag: string): void {
        const key = normalizeTag(tag);
        if (!key) return;
        this._recentTags = this._recentTags.filter((item) => item !== key);
        this._recentTags.push(key);
        if (this._recentTags.length > 16) {
            this._recentTags.shift();
        }
    }

    _pickRandom(exclude: GuessEntry | null, extraExcludeTags: string[] = []): GuessEntry | null {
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

        const recentSet = new Set(extraExcludeTags.map((t) => normalizeTag(t)).filter(Boolean));
        const freshCandidates = recentSet.size
            ? notSame.filter((c) => !recentSet.has(normalizeTag(c.tag)))
            : notSame;
        const candidates = freshCandidates.length ? freshCandidates : notSame;

        if (exclude) {
            const excludePrimary = exclude.copyrightTags && exclude.copyrightTags[0];
            const distinctCount = candidates.filter((c) => c.count !== exclude.count);
            if (excludePrimary) {
                const otherFranchiseDistinct = distinctCount.filter(
                    (c) => (c.copyrightTags && c.copyrightTags[0]) !== excludePrimary
                );
                if (otherFranchiseDistinct.length) {
                    return otherFranchiseDistinct[Math.floor(Math.random() * otherFranchiseDistinct.length)];
                }
            }
            if (distinctCount.length) {
                return distinctCount[Math.floor(Math.random() * distinctCount.length)];
            }
            if (excludePrimary) {
                const otherFranchise = candidates.filter(
                    (c) => (c.copyrightTags && c.copyrightTags[0]) !== excludePrimary
                );
                if (otherFranchise.length) {
                    return otherFranchise[Math.floor(Math.random() * otherFranchise.length)];
                }
            }
        }
        return candidates[Math.floor(Math.random() * candidates.length)];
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
        this.initialBest = this.best;
        this._recentTags = [];
        this.active = ok;
        if (!ok) return false;
        this.current = this._pickRandom(null);
        if (this.current) this._rememberTag(this.current.tag);
        this.hidden = this._pickRandom(this.current, this._recentTags);
        if (!this.hidden) {
            await this.ensurePool(this._eligible().length + 4);
            this.hidden = this._pickRandom(this.current, this._recentTags);
        }
        if (this.hidden) this._rememberTag(this.hidden.tag);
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
            this.hidden = this._pickRandom(this.current, this._recentTags);
            if (!this.hidden) {
                await this.ensurePool(this._eligible().length + 4);
                this.hidden = this._pickRandom(this.current, this._recentTags);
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
            this._rememberTag(this.hidden.tag);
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
