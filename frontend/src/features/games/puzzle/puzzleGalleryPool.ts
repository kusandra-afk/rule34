import { fetchPosts } from '../../../shared/services/api';
import { setForceLoadPosts } from '../../../app/state/puzzleState';
import { getSavedExcludedTags } from '../../../app/init/initServerSync';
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

function buildGalleryApiQuery(rawQuery: string): { query: string; onlyGifsEnabled: boolean } {
    const sortBy = localStorage.getItem('r34_current_sort') || 'new';
    let query = typeof rawQuery === 'string' ? rawQuery : '';

    const onlyGifsEnabled = localStorage.getItem('r34_only_gifs') === 'true';
    if (onlyGifsEnabled) {
        const queryTags = query.split(/\s+/).map((t) => t.toLowerCase());
        if (!queryTags.includes('gif')) {
            query = query ? `${query} gif` : 'gif';
        }
    }

    if (sortBy === 'new') {
        query = query ? `${query} sort:id:desc` : 'sort:id:desc';
    } else if (sortBy === 'popular') {
        query = query ? `${query} sort:score:desc` : 'sort:score:desc';
    } else if (sortBy === 'likes') {
        const savedMinLikes = localStorage.getItem('r34_min_likes');
        let minVal = savedMinLikes !== null ? parseInt(savedMinLikes, 10) : 0;
        if (isNaN(minVal)) minVal = 0;
        query = query ? `${query} score:>=${minVal} sort:score:asc` : `score:>=${minVal} sort:score:asc`;
    } else if (sortBy === 'random') {
        const combineEnabled = localStorage.getItem('r34_combine_random_likes') === 'true';
        if (combineEnabled) {
            const savedMinLikes = localStorage.getItem('r34_min_likes');
            let minVal = savedMinLikes !== null ? parseInt(savedMinLikes, 10) : 0;
            if (isNaN(minVal)) minVal = 0;
            query = query ? `${query} score:>=${minVal} sort:random` : `score:>=${minVal} sort:random`;
        } else {
            query = query ? `${query} sort:random` : 'sort:random';
        }
    }

    return { query, onlyGifsEnabled };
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

function getCombinedExcludedTags(): string[] {
    const fromServer = getSavedExcludedTags() || [];
    let fromStorage: string[] = [];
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
    return Array.from(new Set([...fromServer, ...fromStorage].map((t) => String(t).trim()).filter(Boolean)));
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
    const isVideo = (p: any) => Boolean(p?.file_url && /\.(webm|mp4|mov)(\?|$)/i.test(String(p.file_url)));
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
            posts = posts.filter((post) => /\.gif(\?|$)/i.test(String(post.file_url || '')));
        }

        const apiLimit = parseInt(localStorage.getItem('r34_api_limit') || '40', 10);
        const limit = Math.min(Math.max(apiLimit, 1), 1000);
        if (originalLength === 0 || (!onlyGifsEnabled && originalLength < limit)) {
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
