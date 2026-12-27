import { buildGalleryQuery, fetchPosts, isGifFileUrl } from '../../../shared/services/api';
import { setForceLoadPosts } from '../../../shared/state/puzzleState';
import { getSavedExcludedTags } from '../../../shared/services/serverSync';
import type { Post } from '../../../shared/types/index';

interface BackgroundPuzzlePoolState {
    key: string;
    page: number;
    posts: Post[];
    reachedEnd: boolean;
    loading: boolean;
}

const backgroundPool: BackgroundPuzzlePoolState = {
    key: '',
    page: 0,
    posts: [],
    reachedEnd: false,
    loading: false,
};

interface RandomPuzzlePoolState {
    key: string;
    posts: Post[];
    exhausted: boolean;
    loading: Promise<boolean> | null;
    lastFailedAt: number;
}

const randomPool: RandomPuzzlePoolState = {
    key: '',
    posts: [],
    exhausted: false,
    loading: null,
    lastFailedAt: 0,
};

const RECENT_PUZZLE_IDS_KEY = 'r34_puzzle_recent_ids';
const MAX_RECENT_PUZZLE_IDS = 150;
const MAX_RANDOM_POOL_SIZE = 240;
const RANDOM_RETRY_COOLDOWN_MS = 15_000;
let memoryRecentIds: string[] = [];

function normalizeQueryFromRefs(gallery?: any, tagSearch?: any, rawQuery?: string): string {
    if (typeof rawQuery === 'string') return rawQuery;
    if (tagSearch && typeof tagSearch.getTagsQuery === 'function') {
        return tagSearch.getTagsQuery() || '';
    }
    if (gallery?.tagSearch && typeof gallery.tagSearch.getTagsQuery === 'function') {
        return gallery.tagSearch.getTagsQuery() || '';
    }
    return '';
}

function getPoolKey(rawQuery: string): string {
    const sortBy = localStorage.getItem('r34_current_sort') || 'new';
    const onlyGifs = localStorage.getItem('r34_only_gifs') === 'true';
    const minLikes =
        sortBy === 'likes' || (sortBy === 'random' && localStorage.getItem('r34_combine_random_likes') === 'true')
            ? localStorage.getItem('r34_min_likes') || '0'
            : '';
    return `${rawQuery}::${sortBy}::${onlyGifs ? '1' : '0'}::${minLikes}`;
}

function getRandomPoolKey(rawQuery: string, excludedTags: string[]): string {
    const sortBy = localStorage.getItem('r34_current_sort') || 'new';
    const onlyGifs = localStorage.getItem('r34_only_gifs') === 'true';
    const allowLong = localStorage.getItem('r34_puzzle_allow_long_images') === 'true';
    const ignoreExcluded = localStorage.getItem('r34_ignore_excluded_tags') === 'true';
    const minLikes =
        sortBy === 'likes' || (sortBy === 'random' && localStorage.getItem('r34_combine_random_likes') === 'true')
            ? localStorage.getItem('r34_min_likes') || '0'
            : '';
    const exclKey = ignoreExcluded ? '' : excludedTags.slice().sort().join(',');
    return `${rawQuery}::${onlyGifs ? '1' : '0'}::${allowLong ? '1' : '0'}::${minLikes}::${exclKey}`;
}

function syncBackgroundPoolKey(rawQuery: string, gallery?: any, galleryController?: any): void {
    const nextKey = getPoolKey(rawQuery);
    if (backgroundPool.key === nextKey) return;
    backgroundPool.key = nextKey;
    backgroundPool.posts = [];
    backgroundPool.reachedEnd = false;
    const hasGalleryPosts = Array.isArray(gallery?.currentPosts) && gallery.currentPosts.length > 0;
    const currentPage = typeof galleryController?.page === 'number' ? galleryController.page : 0;
    backgroundPool.page = hasGalleryPosts ? Math.max(1, currentPage + 1) : 0;
}

function syncRandomPoolKey(nextKey: string): void {
    if (randomPool.key === nextKey) return;
    randomPool.key = nextKey;
    randomPool.posts = [];
    randomPool.exhausted = false;
    randomPool.loading = null;
    randomPool.lastFailedAt = 0;
}

function buildGalleryApiQuery(rawQuery: string): { query: string; onlyGifsEnabled: boolean } {
    const sortBy = localStorage.getItem('r34_current_sort') || 'new';
    return buildGalleryQuery(rawQuery, sortBy);
}

function buildRandomPuzzleQuery(rawQuery: string): { query: string; onlyGifsEnabled: boolean } {
    const sortBy = localStorage.getItem('r34_current_sort') || 'new';
    const combineLikes =
        sortBy === 'likes' || (sortBy === 'random' && localStorage.getItem('r34_combine_random_likes') === 'true');
    const tokens = (rawQuery || '').trim().split(/\s+/).filter(Boolean);
    const lowerTokens = new Set(tokens.map((t) => t.toLowerCase()));
    if (!lowerTokens.has('-video') && !lowerTokens.has('video')) {
        tokens.push('-video');
    }
    const baseQuery = tokens.join(' ');
    const minLikesRaw = parseInt(localStorage.getItem('r34_min_likes') || '0', 10);
    const minLikes = Number.isFinite(minLikesRaw) && minLikesRaw > 0 ? minLikesRaw : 0;
    return buildGalleryQuery(baseQuery, 'random', {
        combineRandomLikes: combineLikes,
        minLikes,
    });
}

function extractPostsFromResponse(data: unknown): Post[] {
    if (Array.isArray(data)) {
        return data.filter((post): post is Post => Boolean(post && (post as Post).file_url));
    }
    const payload = data as { post?: Post | Post[] } | null | undefined;
    if (payload && payload.post) {
        const arr = Array.isArray(payload.post) ? payload.post : [payload.post];
        return arr.filter((post): post is Post => Boolean(post && post.file_url));
    }
    return [];
}

function getCombinedExcludedTags(extraTags: string[] = []): string[] {
    const ignoreExcludedTags = localStorage.getItem('r34_ignore_excluded_tags') === 'true';
    const fromServer = ignoreExcludedTags ? [] : getSavedExcludedTags() || [];
    let fromStorage: string[] = [];
    if (!ignoreExcludedTags) {
        try {
            const raw = localStorage.getItem('r34_excluded_tags');
            if (raw) {
                const parsed = JSON.parse(raw) as unknown;
                if (Array.isArray(parsed)) {
                    fromStorage = parsed.map(String);
                }
            }
        } catch {
            // ignore
        }
    }
    return Array.from(
        new Set([...fromServer, ...fromStorage, ...extraTags].map((t) => String(t).trim().toLowerCase()).filter(Boolean))
    );
}

function getSolvedPuzzleIdSet(): Set<string> {
    try {
        const parsed = JSON.parse(localStorage.getItem('r34_solved_puzzles') || '[]');
        if (Array.isArray(parsed)) {
            return new Set(parsed.filter((id) => id !== null && id !== undefined && id !== '').map(String));
        }
    } catch {
        // ignore
    }
    return new Set();
}

function getRecentPuzzleIds(): string[] {
    try {
        const parsed = JSON.parse(localStorage.getItem(RECENT_PUZZLE_IDS_KEY) || '[]');
        if (Array.isArray(parsed)) {
            const normalized = parsed.filter((id) => id !== null && id !== undefined && id !== '').map(String);
            memoryRecentIds = normalized.slice(-MAX_RECENT_PUZZLE_IDS);
            return memoryRecentIds;
        }
    } catch {
        // ignore
    }
    return memoryRecentIds;
}

export function recordRecentPuzzleId(postId: string | number | null | undefined): void {
    if (postId === null || postId === undefined || postId === '') return;
    const id = String(postId);
    const current = getRecentPuzzleIds().filter((existing) => existing !== id);
    current.push(id);
    const trimmed = current.slice(-MAX_RECENT_PUZZLE_IDS);
    memoryRecentIds = trimmed;
    try {
        localStorage.setItem(RECENT_PUZZLE_IDS_KEY, JSON.stringify(trimmed));
    } catch {
        // ignore
    }
}

function pickRandomItem<T>(items: T[]): T {
    return items[Math.floor(Math.random() * items.length)];
}

function pickBestPuzzlePost(
    eligible: any[],
    excludePostId: string | number | null = null,
    extraExcludedIds?: Iterable<string | number>
): any | null {
    const valid = (Array.isArray(eligible) ? eligible : []).filter((p) => p && p.id);
    if (valid.length === 0) return null;

    const solvedSet = getSolvedPuzzleIdSet();
    const recentList = getRecentPuzzleIds();
    const recentAllSet = new Set(recentList);
    const halfStart = Math.max(0, Math.floor(recentList.length / 2));
    const recentHalfSet = new Set(recentList.slice(halfStart));
    const currentId = excludePostId !== null && excludePostId !== undefined && excludePostId !== '' ? String(excludePostId) : null;
    const extraSet = new Set<string>();
    if (extraExcludedIds) {
        for (const id of extraExcludedIds) {
            if (id !== null && id !== undefined && id !== '') extraSet.add(String(id));
        }
    }

    const notCurrent = (p: any) => !currentId || String(p.id) !== currentId;
    const notExtra = (p: any) => !extraSet.has(String(p.id));
    const notSolved = (p: any) => !solvedSet.has(String(p.id));
    const notRecentAll = (p: any) => !recentAllSet.has(String(p.id));
    const notRecentHalf = (p: any) => !recentHalfSet.has(String(p.id));

    const tiers: Array<any[]> = [
        valid.filter((p) => notCurrent(p) && notExtra(p) && notSolved(p) && notRecentAll(p)),
        valid.filter((p) => notCurrent(p) && notExtra(p) && notSolved(p) && notRecentHalf(p)),
        valid.filter((p) => notCurrent(p) && notExtra(p) && notSolved(p)),
        valid.filter((p) => notCurrent(p) && notSolved(p)),
        valid.filter((p) => notCurrent(p) && notExtra(p) && notRecentAll(p)),
        valid.filter((p) => notCurrent(p) && notRecentHalf(p)),
        valid.filter((p) => notCurrent(p)),
        valid,
    ];

    for (const tier of tiers) {
        if (tier.length > 0) {
            return pickRandomItem(tier);
        }
    }
    return null;
}

function getUnseenCount(posts: any[], excludePostId: string | number | null = null): number {
    const solvedSet = getSolvedPuzzleIdSet();
    const recentSet = new Set(getRecentPuzzleIds());
    const currentId = excludePostId !== null && excludePostId !== undefined && excludePostId !== '' ? String(excludePostId) : null;
    let count = 0;
    for (const p of posts) {
        if (!p || !p.id) continue;
        const id = String(p.id);
        if (id === currentId || solvedSet.has(id) || recentSet.has(id)) continue;
        count++;
    }
    return count;
}

function getActiveAndExcludedFromTagSearch(tagSearch?: any): {
    activeTags: string[];
    inactiveTags: string[];
    excludedTagsSet: Set<string>;
} {
    const activeTags: string[] = tagSearch
        ? tagSearch.activeTags.filter((t: any) => t.active).map((t: any) => String(t.value).toLowerCase())
        : [];
    const inactiveTags: string[] = tagSearch
        ? tagSearch.activeTags.filter((t: any) => !t.active).map((t: any) => String(t.value).toLowerCase())
        : [];
    const excludedTagsSet = new Set(getCombinedExcludedTags(inactiveTags));
    return { activeTags, inactiveTags, excludedTagsSet };
}

function getApiLimit(): number {
    const apiLimit = parseInt(localStorage.getItem('r34_api_limit') || '40', 10);
    return Math.min(Math.max(Number.isFinite(apiLimit) ? apiLimit : 40, 1), 1000);
}

function getLowPoolThreshold(): number {
    return Math.min(10, Math.max(3, Math.floor(getApiLimit() / 3)));
}

function fetchFreshRandomBatch(params: {
    gallery?: any;
    tagSearch?: any;
    rawQuery?: string;
}): Promise<boolean> {
    const { gallery, tagSearch } = params;
    const effectiveTagSearch = tagSearch || gallery?.tagSearch;
    const rawQuery = normalizeQueryFromRefs(gallery, effectiveTagSearch, params.rawQuery);
    const { activeTags, inactiveTags, excludedTagsSet } = getActiveAndExcludedFromTagSearch(effectiveTagSearch);
    const nextKey = getRandomPoolKey(rawQuery, Array.from(excludedTagsSet));
    syncRandomPoolKey(nextKey);

    if (randomPool.loading) {
        return randomPool.loading;
    }
    if (randomPool.exhausted) {
        return Promise.resolve(false);
    }
    if (randomPool.lastFailedAt && Date.now() - randomPool.lastFailedAt < RANDOM_RETRY_COOLDOWN_MS) {
        return Promise.resolve(false);
    }

    const expectedKey = nextKey;
    const task = (async (): Promise<boolean> => {
        try {
            const { query, onlyGifsEnabled } = buildRandomPuzzleQuery(rawQuery);
            const limit = getApiLimit();
            const maxAttempts = 2;
            let addedAny = false;

            for (let attempt = 0; attempt < maxAttempts; attempt++) {
                const data = await fetchPosts(query, false, 0);
                if (randomPool.key !== expectedKey) return false;

                const rawPosts = extractPostsFromResponse(data);
                const rawCount = typeof (data as { rawCount?: number })?.rawCount === 'number'
                    ? (data as { rawCount: number }).rawCount
                    : rawPosts.length;

                let filtered = filterEligiblePuzzlePosts(rawPosts, {
                    activeTags,
                    excludedTags: excludedTagsSet,
                });
                if (onlyGifsEnabled) {
                    filtered = filtered.filter((post) => isGifFileUrl(post.file_url));
                }

                const existingIds = new Set(randomPool.posts.map((p) => String(p.id)));
                const uniqueNew = filtered.filter((p) => p && p.id && !existingIds.has(String(p.id)));
                if (uniqueNew.length > 0) {
                    randomPool.posts.push(...uniqueNew);
                    if (randomPool.posts.length > MAX_RANDOM_POOL_SIZE) {
                        const solvedSet = getSolvedPuzzleIdSet();
                        const recentSet = new Set(getRecentPuzzleIds());
                        const unseen = randomPool.posts.filter((p) => {
                            const id = String(p.id);
                            return !solvedSet.has(id) && !recentSet.has(id);
                        });
                        const seen = randomPool.posts.filter((p) => {
                            const id = String(p.id);
                            return solvedSet.has(id) || recentSet.has(id);
                        });
                        const keep = [...unseen, ...seen.slice(-Math.max(0, MAX_RANDOM_POOL_SIZE - unseen.length))];
                        randomPool.posts = keep.slice(-MAX_RANDOM_POOL_SIZE);
                    }
                    addedAny = true;
                }

                if (rawCount === 0 || rawCount < limit) {
                    randomPool.exhausted = true;
                    break;
                }
                if (getUnseenCount(randomPool.posts) >= getLowPoolThreshold()) {
                    break;
                }
                if (inactiveTags.length === 0 && excludedTagsSet.size === 0 && uniqueNew.length > 0) {
                    break;
                }
            }

            randomPool.lastFailedAt = 0;
            return addedAny;
        } catch (e) {
            console.warn('Failed to fetch random puzzle posts:', e);
            if (randomPool.key === expectedKey) {
                randomPool.lastFailedAt = Date.now();
            }
            return false;
        } finally {
            if (randomPool.key === expectedKey) {
                randomPool.loading = null;
            }
        }
    })();

    randomPool.loading = task;
    return task;
}

function getEligibleRandomPoolPosts(params: { gallery?: any; tagSearch?: any; rawQuery?: string }): any[] {
    const effectiveTagSearch = params.tagSearch || params.gallery?.tagSearch;
    const rawQuery = normalizeQueryFromRefs(params.gallery, effectiveTagSearch, params.rawQuery);
    const { activeTags, excludedTagsSet } = getActiveAndExcludedFromTagSearch(effectiveTagSearch);
    const nextKey = getRandomPoolKey(rawQuery, Array.from(excludedTagsSet));
    syncRandomPoolKey(nextKey);
    if (randomPool.posts.length === 0) return [];
    let posts = filterEligiblePuzzlePosts(randomPool.posts, {
        activeTags,
        excludedTags: excludedTagsSet,
    });
    if (localStorage.getItem('r34_only_gifs') === 'true') {
        posts = posts.filter((post) => isGifFileUrl(post.file_url));
    }
    return posts;
}

export function prefetchRandomPuzzlePool(params: {
    gallery?: any;
    tagSearch?: any;
    excludePostId?: string | number | null;
} = {}): void {
    if (isFavoritesModeActive(params.gallery)) return;
    const eligibleRandom = getEligibleRandomPoolPosts(params);
    if (getUnseenCount(eligibleRandom, params.excludePostId ?? null) < getLowPoolThreshold()) {
        void fetchFreshRandomBatch(params);
    }
}

export async function pickRandomPuzzlePost(params: {
    gallery?: any;
    tagSearch?: any;
    excludePostId?: string | number | null;
    extraExcludedIds?: Iterable<string | number>;
    fallbackEligible?: any[];
} = {}): Promise<any | null> {
    const { gallery, tagSearch, excludePostId = null, extraExcludedIds, fallbackEligible = [] } = params;

    if (!isFavoritesModeActive(gallery)) {
        let randomEligible = getEligibleRandomPoolPosts({ gallery, tagSearch });
        const threshold = getLowPoolThreshold();
        if (getUnseenCount(randomEligible, excludePostId) < threshold && !randomPool.exhausted) {
            await fetchFreshRandomBatch({ gallery, tagSearch });
            randomEligible = getEligibleRandomPoolPosts({ gallery, tagSearch });
        }

        if (randomEligible.length > 0) {
            const seenRandom = new Set(randomEligible.map((p) => String(p.id)));
            const merged = [...randomEligible, ...fallbackEligible.filter((p) => p && !seenRandom.has(String(p.id)))];
            const randomUnseenPick = pickBestPuzzlePost(randomEligible, excludePostId, extraExcludedIds);
            if (randomUnseenPick && getUnseenCount([randomUnseenPick], excludePostId) > 0) {
                return randomUnseenPick;
            }
            return pickBestPuzzlePost(merged, excludePostId, extraExcludedIds);
        }
    }

    return pickBestPuzzlePost(fallbackEligible, excludePostId, extraExcludedIds);
}

export function isFavoritesModeActive(gallery?: any): boolean {
    if (gallery && typeof gallery.isFavoritesActive === 'boolean') {
        return gallery.isFavoritesActive;
    }
    const modeProfileBtn = document.getElementById('modeProfileBtn');
    return Boolean(modeProfileBtn && modeProfileBtn.classList.contains('active'));
}

export function getPuzzleGalleryPosts(gallery?: any, rawQuery?: string): Post[] {
    const basePosts: Post[] = Array.isArray(gallery?.currentPosts) ? gallery.currentPosts : [];
    const effectiveQuery = normalizeQueryFromRefs(gallery, gallery?.tagSearch, rawQuery);
    const activeKey = getPoolKey(effectiveQuery);
    if (backgroundPool.key !== activeKey || backgroundPool.posts.length === 0) {
        return basePosts;
    }
    const seen = new Set(basePosts.map((p) => String(p?.id)));
    const extra = backgroundPool.posts.filter((p) => p && !seen.has(String(p.id)));
    return basePosts.length ? [...basePosts, ...extra] : extra;
}

export function filterEligiblePuzzlePosts(
    posts: any[],
    options: { activeTags?: string[]; excludedTags?: Set<string> } = {}
): any[] {
    const allowLong = localStorage.getItem('r34_puzzle_allow_long_images') === 'true';
    const isVideo = (p: any) => Boolean(p?.file_url && /\.(webm|mp4|mov)(?:[?#]|$)/i.test(String(p.file_url)));
    const isTooTall = (p: any) => {
        if (allowLong) return false;
        return Boolean(p?.width && p?.height && p.height / p.width > 2.8);
    };
    const activeTags = options.activeTags || [];
    const excludedTags = options.excludedTags;

    return (Array.isArray(posts) ? posts : []).filter((p) => {
        if (!p || !p.file_url || isVideo(p) || isTooTall(p)) return false;

        if (activeTags.length > 0 || (excludedTags && excludedTags.size > 0)) {
            if (p.tags) {
                const postTags = String(p.tags)
                    .split(' ')
                    .filter(Boolean)
                    .map((t) => t.toLowerCase());
                const postTagsSet = new Set(postTags);

                for (const t of activeTags) {
                    if (!postTagsSet.has(t)) return false;
                }
                if (excludedTags) {
                    for (const t of postTags) {
                        if (excludedTags.has(t)) return false;
                    }
                }
            } else if (activeTags.length > 0) {
                return false;
            }
        }

        return true;
    });
}

export async function loadMorePuzzleGalleryPosts(
    params: { gallery?: any; galleryController?: any; tagSearch?: any; forceLoad?: boolean } = {}
): Promise<boolean> {
    const { gallery, galleryController, tagSearch, forceLoad = false } = params;
    const rawQuery = normalizeQueryFromRefs(gallery, tagSearch);
    const inFavorites = isFavoritesModeActive(gallery);

    if (!inFavorites) {
        if (!galleryController || galleryController.loading || galleryController.reachedEnd) {
            return false;
        }
        const isAppend = Boolean(gallery?.currentPosts && gallery.currentPosts.length > 0);
        if (isAppend) {
            galleryController.page++;
        } else {
            galleryController.page = 0;
        }
        if (forceLoad) {
            setForceLoadPosts(true);
        }
        const beforeCount = Array.isArray(gallery?.currentPosts) ? gallery.currentPosts.length : 0;
        try {
            await galleryController.loadPosts(rawQuery, isAppend);
            const afterCount = Array.isArray(gallery?.currentPosts) ? gallery.currentPosts.length : 0;
            return afterCount > beforeCount;
        } catch (e) {
            console.error('Failed to load more posts for puzzle:', e);
            return false;
        } finally {
            setForceLoadPosts(false);
        }
    }

    // В избранном подгружаем посты основной галереи в фоновый пул,
    // не трогая #results, #profile-results и наблюдатели видимых карточек.
    syncBackgroundPoolKey(rawQuery, gallery, galleryController);
    if (backgroundPool.loading || backgroundPool.reachedEnd) {
        return false;
    }

    backgroundPool.loading = true;
    try {
        const { query, onlyGifsEnabled } = buildGalleryApiQuery(rawQuery);
        const pageToFetch = backgroundPool.page;
        const data = await fetchPosts(query, false, pageToFetch);
        let posts = extractPostsFromResponse(data);
        const originalLength = posts.length;
        backgroundPool.page = pageToFetch + 1;

        const ignoreExcludedTags = localStorage.getItem('r34_ignore_excluded_tags') === 'true';
        const excludedTags = ignoreExcludedTags ? [] : getCombinedExcludedTags();
        if (excludedTags.length > 0) {
            const excludedSet = new Set(excludedTags.map((t) => t.toLowerCase()));
            posts = posts.filter((post) => {
                if (!post.tags) return true;
                const postTags = String(post.tags).toLowerCase().split(/\s+/);
                return !postTags.some((tag) => excludedSet.has(tag));
            });
        }

        if (onlyGifsEnabled) {
            posts = posts.filter((post) => isGifFileUrl(post.file_url));
        }

        const apiLimit = parseInt(localStorage.getItem('r34_api_limit') || '40', 10);
        const limit = Math.min(Math.max(apiLimit, 1), 1000);
        if (originalLength === 0 || originalLength < limit) {
            backgroundPool.reachedEnd = true;
        }

        const existingIds = new Set<string>([
            ...(Array.isArray(gallery?.currentPosts) ? gallery.currentPosts.map((p: Post) => String(p.id)) : []),
            ...backgroundPool.posts.map((p) => String(p.id)),
        ]);
        const uniqueNew = posts.filter((p) => p && !existingIds.has(String(p.id)));
        backgroundPool.posts.push(...uniqueNew);
        return uniqueNew.length > 0;
    } catch (e) {
        console.error('Failed to load background gallery posts for puzzle:', e);
        return false;
    } finally {
        backgroundPool.loading = false;
    }
}
