import { isPuzzleGameActive, isForceLoadPosts } from '../../shared/state/puzzleState';
import {
    buildGalleryQuery,
    fetchPosts,
    fetchTotalCount,
    fetchVideoDurations,
    isGifFileUrl,
    type Rule34ApiError,
} from '../../shared/services/api';
import { icon } from '../../shared/utils/icons';
import type { Post } from '../../shared/types/index';
import { IS_WEB } from '../../shared/runtime';

const MAX_EMPTY_GIF_AUTO_SCAN = 3;
const AUTO_SCAN_DELAY_MS = 350;
const MAX_AUTO_VIEWPORT_LOADS = 3;

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface GalleryControllerGalleryRef {
    realCount: number;
    currentPosts: Post[];
    preloadTagTypes?(posts: Post[]): void;
    appendResults(posts: Post[], realCount: number): void;
    displayResults(posts: Post[], realCount: number): void;
}

export interface GalleryControllerTagSearchRef {
    getTagsQuery(): string;
}

export interface GalleryControllerOptions {
    gallery?: GalleryControllerGalleryRef | null;
    tagSearch?: GalleryControllerTagSearchRef | null;
    loader?: HTMLElement | null;
    paginationLoader?: HTMLElement | null;
    resultsDiv?: HTMLElement | null;
    errorEl?: HTMLElement | null;
    arrowButton?: HTMLElement | null;
    getCurrentSort?: () => string;
    isProfileMode?: () => boolean;
}

interface RawPostsPayload {
    '@attributes'?: unknown;
    post?: Post | Post[];
}

/**
 * Gallery Controller - Handles post loading, API communication, filtering and pagination
 */
export class GalleryController {
    gallery: GalleryControllerGalleryRef | null;
    tagSearch: GalleryControllerTagSearchRef | null;
    loader: HTMLElement | null;
    paginationLoader: HTMLElement | null;
    resultsDiv: HTMLElement | null;
    errorEl: HTMLElement | null;
    arrowButton: HTMLElement | null;
    getCurrentSort: () => string;
    isProfileMode: () => boolean;

    page = 0;
    loading = false;
    reachedEnd = false;
    lastTagsQuery = '';
    isInitialLoad = true;
    debounceTimeout: ReturnType<typeof setTimeout> | null = null;
    _scrollResumeTimeout: ReturnType<typeof setTimeout> | null = null;
    _autoLoadTimeout: ReturnType<typeof setTimeout> | null = null;
    _rateLimitInterval: ReturnType<typeof setInterval> | null = null;
    _pendingQuery: string | null = null;
    _scrollObserver: IntersectionObserver | null = null;
    _scrollSentinel: HTMLDivElement | null = null;
    private _sentinelObserver: MutationObserver | null = null;
    private _requestSeq = 0;
    private _activeAbort: AbortController | null = null;
    private _consecutiveAutoLoads = 0;
    private _hasLoadedQuery = false;
    private _destroyed = false;

    getActiveQuery(): string {
        return this._hasLoadedQuery ? this.lastTagsQuery : (this.tagSearch?.getTagsQuery() || '');
    }

    constructor(options: GalleryControllerOptions = {}) {
        this.gallery = options.gallery || null;
        this.tagSearch = options.tagSearch || null;
        this.loader = options.loader || document.getElementById('loader');
        this.paginationLoader = options.paginationLoader || document.getElementById('pagination-loader');
        this.resultsDiv = options.resultsDiv || document.getElementById('results');
        this.errorEl = options.errorEl || document.getElementById('error');
        this.arrowButton = options.arrowButton || document.getElementById('arrowButton');
        this.getCurrentSort = options.getCurrentSort || (() => localStorage.getItem('r34_current_sort') || 'new');
        this.isProfileMode = options.isProfileMode || (() => false);
    }

    init(): void {
        this.bindEvents();
        this.initInfiniteScroll();
    }

    destroy(): void {
        this._destroyed = true;
        this._requestSeq++;
        if (this._activeAbort) {
            this._activeAbort.abort();
            this._activeAbort = null;
        }
        this._pendingQuery = null;
        if (this.debounceTimeout) {
            clearTimeout(this.debounceTimeout);
            this.debounceTimeout = null;
        }
        if (this._scrollResumeTimeout) {
            clearTimeout(this._scrollResumeTimeout);
            this._scrollResumeTimeout = null;
        }
        if (this._autoLoadTimeout) {
            clearTimeout(this._autoLoadTimeout);
            this._autoLoadTimeout = null;
        }
        if (this._rateLimitInterval) {
            clearInterval(this._rateLimitInterval);
            this._rateLimitInterval = null;
        }
        if (this._scrollObserver) {
            this._scrollObserver.disconnect();
            this._scrollObserver = null;
        }
        if (this._sentinelObserver) {
            this._sentinelObserver.disconnect();
            this._sentinelObserver = null;
        }
        if (this._scrollSentinel && this._scrollSentinel.parentNode) {
            this._scrollSentinel.parentNode.removeChild(this._scrollSentinel);
            this._scrollSentinel = null;
        }
    }

    debouncedLoadPosts(tagsQuery: string, append: boolean): void {
        if (this._destroyed) return;
        if (this.debounceTimeout) clearTimeout(this.debounceTimeout);
        this.debounceTimeout = setTimeout(() => {
            void this.loadPosts(tagsQuery, append);
        }, 500);
    }

    immediateLoadPosts(tagsQuery: string, append: boolean): void {
        if (this._destroyed) return;
        if (this.debounceTimeout) {
            clearTimeout(this.debounceTimeout);
            this.debounceTimeout = null;
        }
        void this.loadPosts(tagsQuery, append);
    }

    resetAndLoad(tagsQuery: string): void {
        if (this._destroyed) return;
        this.page = 0;
        this.reachedEnd = false;
        this.lastTagsQuery = tagsQuery;
        this._hasLoadedQuery = true;
        this.isInitialLoad = true;
        this._consecutiveAutoLoads = 0;
        if (this._scrollResumeTimeout) {
            clearTimeout(this._scrollResumeTimeout);
            this._scrollResumeTimeout = null;
        }
        if (this._autoLoadTimeout) {
            clearTimeout(this._autoLoadTimeout);
            this._autoLoadTimeout = null;
        }
        if (this.gallery) this.gallery.realCount = 0;
        this.immediateLoadPosts(tagsQuery, false);
    }

    async loadPosts(tagsQuery = '', append = false): Promise<void> {
        if (this._destroyed) {
            return;
        }
        if (isPuzzleGameActive() && !isForceLoadPosts()) {
            return;
        }

        if (this.isProfileMode()) {
            return;
        }

        if (this.loading || (this.reachedEnd && append)) {
            if (this.loading && !append) {
                this._pendingQuery = tagsQuery;
                if (this._activeAbort) {
                    this._activeAbort.abort();
                }
            }
            return;
        }
        if (!append) {
            this.lastTagsQuery = tagsQuery;
            this._hasLoadedQuery = true;
            this._consecutiveAutoLoads = 0;
            if (this._scrollResumeTimeout) {
                clearTimeout(this._scrollResumeTimeout);
                this._scrollResumeTimeout = null;
            }
            if (this._autoLoadTimeout) {
                clearTimeout(this._autoLoadTimeout);
                this._autoLoadTimeout = null;
            }
        }
        if (this._activeAbort) {
            this._activeAbort.abort();
        }
        const requestAbort = new AbortController();
        this._activeAbort = requestAbort;
        this._pendingQuery = null;
        const requestSeq = ++this._requestSeq;
        this.loading = true;
        let loadSucceeded = false;
        let loadedPostsCount = 0;

        if (append) {
            if (this.paginationLoader) this.paginationLoader.style.display = 'block';
        } else {
            if (this.loader) this.loader.style.display = 'block';
            if (this.arrowButton) {
                this.arrowButton.classList.add('is-searching');
                this.arrowButton.setAttribute('aria-busy', 'true');
            }
        }

        if (!append) {
            if (this.resultsDiv) this.resultsDiv.scrollTop = 0;
            this.reachedEnd = false;
        }

        this._clearError();

        try {
            const sortBy = this.getCurrentSort();
            const { query, onlyGifsEnabled } = buildGalleryQuery(tagsQuery, sortBy);

            const apiLimit = parseInt(localStorage.getItem('r34_api_limit') || '40', 10);
            const limit = Math.min(Math.max(apiLimit, 1), 1000);

            const ignoreExcludedTags = localStorage.getItem('r34_ignore_excluded_tags') === 'true';
            const excludedTagsRaw = localStorage.getItem('r34_excluded_tags');
            let excludedSet: Set<string> | null = null;
            if (!ignoreExcludedTags && excludedTagsRaw) {
                try {
                    const parsed = JSON.parse(excludedTagsRaw) as unknown;
                    const excludedTags = Array.isArray(parsed) ? parsed.map(String) : [];
                    if (excludedTags.length > 0) {
                        excludedSet = new Set(excludedTags.map((t) => t.toLowerCase()));
                    }
                } catch (e) {
                    console.error('Failed to parse excluded tags:', e);
                }
            }

            const isDurationEnabled = localStorage.getItem('r34_min_duration_enabled') === 'true';
            const minDuration = isDurationEnabled ? parseInt(localStorage.getItem('r34_min_duration') || '', 10) || 30 : 0;

            const extractPosts = (raw: Post[] | RawPostsPayload): Post[] => {
                if (Array.isArray(raw)) {
                    return raw.filter((post) => Boolean(post && post.file_url));
                }
                if (raw && raw['@attributes']) {
                    const arr = Array.isArray(raw.post) ? raw.post : raw.post ? [raw.post] : [];
                    return arr.filter((post) => Boolean(post && post.file_url));
                }
                if (raw && Array.isArray(raw.post)) {
                    return raw.post.filter((post) => Boolean(post && post.file_url));
                }
                if (raw && raw.post) {
                    const arr = Array.isArray(raw.post) ? raw.post : [raw.post];
                    return arr.filter((post) => Boolean(post && post.file_url));
                }
                return [];
            };

            const applyClientFilters = async (items: Post[]): Promise<Post[]> => {
                let result = items;
                if (excludedSet) {
                    result = result.filter((post) => {
                        if (post.tags) {
                            const postTags = String(post.tags).toLowerCase().split(/\s+/);
                            for (const tag of postTags) {
                                if (excludedSet!.has(tag)) return false;
                            }
                        }
                        return true;
                    });
                }
                if (onlyGifsEnabled) {
                    result = result.filter((post) => isGifFileUrl(post.file_url));
                }
                if (minDuration > 0) {
                    result = await this.filterByDuration(result, minDuration, requestAbort.signal);
                }
                return result;
            };

            let originalLength = 0;
            let posts: Post[] = [];
            let scanAttempts = 0;

            while (true) {
                const data = (await fetchPosts(query, false, this.page, { signal: requestAbort.signal })) as unknown as Post[] | RawPostsPayload;
                if (this._destroyed || requestSeq !== this._requestSeq) return;

                const rawPosts = extractPosts(data);
                originalLength = rawPosts.length;
                posts = await applyClientFilters(rawPosts);
                if (this._destroyed || requestSeq !== this._requestSeq) return;

                const canScanMore =
                    onlyGifsEnabled &&
                    posts.length === 0 &&
                    originalLength >= limit &&
                    scanAttempts < MAX_EMPTY_GIF_AUTO_SCAN;
                if (!canScanMore) {
                    break;
                }
                scanAttempts++;
                this.page++;
                await sleep(AUTO_SCAN_DELAY_MS);
                if (this._destroyed || requestSeq !== this._requestSeq) return;
            }

            const isLastBatch = originalLength === 0 || originalLength < limit;
            let totalCount = this.gallery?.realCount || 0;
            if (!append && this.page === 0 && originalLength === 0) {
                totalCount = 0;
                if (this.gallery) this.gallery.realCount = 0;
                this.isInitialLoad = false;
            } else if (!append && this.page === 0 && isLastBatch) {
                totalCount = posts.length;
                if (this.gallery) this.gallery.realCount = totalCount;
                this.isInitialLoad = false;
            } else if (!append && (this.isInitialLoad || !totalCount)) {
                const fetchedCount = await fetchTotalCount(query, requestAbort.signal);
                if (this._destroyed || requestSeq !== this._requestSeq) return;
                if (fetchedCount !== null) {
                    totalCount = fetchedCount;
                    if (this.gallery) this.gallery.realCount = totalCount;
                }
                this.isInitialLoad = false;
            }

            let realCount: number;
            if (isLastBatch) {
                realCount = append ? (this.gallery?.currentPosts?.length || 0) + posts.length : posts.length;
            } else {
                realCount = totalCount || (append ? this.gallery?.realCount || posts.length : posts.length);
            }

            loadedPostsCount = posts.length;

            if (this.gallery) {
                if (typeof this.gallery.preloadTagTypes === 'function') {
                    this.gallery.preloadTagTypes(posts);
                }

                if (append) {
                    this.gallery.appendResults(posts, realCount);
                } else {
                    this.gallery.displayResults(posts, realCount);
                }
            }

            const totalRenderedPosts = this.gallery?.currentPosts?.length ?? posts.length;
            const isEmptyInitialResult = !append && isLastBatch && totalRenderedPosts === 0;
            if (isEmptyInitialResult && this.resultsDiv) {
                this.resultsDiv.innerHTML = `
                    <div class="gallery-empty-msg">
                        По этому запросу ничего не найдено. Попробуйте изменить или убрать часть тегов.
                    </div>
                `;
            }

            const endOfResults = document.getElementById('end-of-results');
            const paginationContainer = document.getElementById('pagination-container');
            const scrollMode = localStorage.getItem('r34_scroll_mode') || 'infinite';

            if (isLastBatch) {
                this.reachedEnd = true;
                if (endOfResults) {
                    endOfResults.style.display = totalRenderedPosts > 0 ? 'flex' : 'none';
                }
                if (paginationContainer && scrollMode === 'pagination') {
                    paginationContainer.style.display = 'flex';
                    this.renderPagination(realCount, limit);
                } else if (paginationContainer) {
                    paginationContainer.style.display = 'none';
                }
            } else {
                this.reachedEnd = false;
                if (endOfResults) endOfResults.style.display = 'none';
                if (paginationContainer) {
                    if (scrollMode === 'pagination') {
                        paginationContainer.style.display = 'flex';
                        this.renderPagination(realCount, limit);
                    } else {
                        paginationContainer.style.display = 'none';
                    }
                }
            }
            loadSucceeded = true;

            const shouldAutoFillViewport =
                !this.reachedEnd &&
                (localStorage.getItem('r34_scroll_mode') || 'infinite') === 'infinite' &&
                this._consecutiveAutoLoads < MAX_AUTO_VIEWPORT_LOADS &&
                !(onlyGifsEnabled && posts.length === 0);

            if (shouldAutoFillViewport) {
                requestAnimationFrame(() => {
                    if (this._destroyed || requestSeq !== this._requestSeq) return;
                    const windowHeight = window.innerHeight || document.documentElement.clientHeight;
                    const docHeight = document.documentElement.scrollHeight;
                    if (
                        docHeight < windowHeight + 400 &&
                        !this.loading &&
                        !this.reachedEnd &&
                        (localStorage.getItem('r34_scroll_mode') || 'infinite') === 'infinite'
                    ) {
                        this._consecutiveAutoLoads++;
                        const scheduleNext = () => {
                            if (this._destroyed || this.loading || this.reachedEnd) return;
                            this.page++;
                            this.immediateLoadPosts(this.getActiveQuery(), true);
                        };
                        if (onlyGifsEnabled) {
                            if (this._autoLoadTimeout) clearTimeout(this._autoLoadTimeout);
                            this._autoLoadTimeout = setTimeout(() => {
                                this._autoLoadTimeout = null;
                                scheduleNext();
                            }, AUTO_SCAN_DELAY_MS);
                        } else {
                            scheduleNext();
                        }
                    }
                });
            }
        } catch (rawError) {
            if (requestSeq !== this._requestSeq || (rawError as Error)?.name === 'AbortError') return;
            const error = rawError as Rule34ApiError;
            console.error('[GalleryController] Error during posts load:', error);
            this.handleLoadError(error, append);
        } finally {
            if (requestSeq === this._requestSeq) {
                if (this._activeAbort === requestAbort) {
                    this._activeAbort = null;
                }
                if (this.loader) this.loader.style.display = 'none';
                if (this.paginationLoader) this.paginationLoader.style.display = 'none';
                this.loading = false;

                if (this._pendingQuery !== null) {
                    const pending = this._pendingQuery;
                    this._pendingQuery = null;
                    this.resetAndLoad(pending);
                } else if (this.arrowButton) {
                    this.arrowButton.classList.remove('is-searching');
                    this.arrowButton.removeAttribute('aria-busy');
                }

                if (
                    loadSucceeded &&
                    loadedPostsCount > 0 &&
                    !this.reachedEnd &&
                    !this._pendingQuery &&
                    !this.loading &&
                    localStorage.getItem('r34_only_gifs') === 'true' &&
                    (localStorage.getItem('r34_scroll_mode') || 'infinite') === 'infinite' &&
                    !document.body.classList.contains('modal-open')
                ) {
                    if (this._scrollObserver && this._scrollSentinel) {
                        this._scrollObserver.unobserve(this._scrollSentinel);
                    }
                    if (this._scrollResumeTimeout) clearTimeout(this._scrollResumeTimeout);
                    this._scrollResumeTimeout = setTimeout(() => {
                        this._scrollResumeTimeout = null;
                        if (
                            !this._destroyed &&
                            !this.reachedEnd &&
                            !this.loading &&
                            localStorage.getItem('r34_only_gifs') === 'true' &&
                            (localStorage.getItem('r34_scroll_mode') || 'infinite') === 'infinite' &&
                            !document.body.classList.contains('modal-open')
                        ) {
                            this.resumeInfiniteScroll();
                        }
                    }, 1500);
                }
            }
        }
    }

    async filterByDuration(
        posts: Post[],
        minDuration: number,
        signal?: AbortSignal
    ): Promise<Post[]> {
        const videoUrlRe = /\.(mp4|webm|mov)(?:[?#]|$)/i;
        const isVideoUrl = (url: string | undefined): boolean => Boolean(url && videoUrlRe.test(url));

        const readCachedDuration = (postId: string | number): number => {
            const val = parseFloat(localStorage.getItem(`r34_duration_${postId}`) || '');
            return Number.isFinite(val) && val > 0 ? val : 0;
        };

        let filtered = posts.filter((post) => {
            if (!isVideoUrl(post.file_url)) return true;
            const cachedDuration = readCachedDuration(post.id);
            return cachedDuration > 0 ? cachedDuration >= minDuration : true;
        });

        let unresolvedVideos = filtered.filter(
            (post) => isVideoUrl(post.file_url) && readCachedDuration(post.id) === 0
        );

        if (!IS_WEB && unresolvedVideos.length > 0 && !signal?.aborted) {
            // Local mode probes MP4/WebM headers on Flask (64 KB Range reads, no decoders).
            const probeItems = unresolvedVideos
                .filter((post): post is Post & { file_url: string } => Boolean(post.file_url))
                .map((post) => ({ id: post.id, url: post.file_url }));

            if (probeItems.length > 0) {
                const probed = await fetchVideoDurations(probeItems, signal);
                for (const [id, dur] of Object.entries(probed)) {
                    try {
                        localStorage.setItem(`r34_duration_${id}`, String(dur));
                    } catch {
                        // Ignore storage quota errors.
                    }
                }
            }

            unresolvedVideos = unresolvedVideos.filter((post) => readCachedDuration(post.id) === 0);
        }

        // Fall back to browser <video preload="metadata"> only for containers the header probe missed.
        if (unresolvedVideos.length > 0 && !signal?.aborted) {
            const isMobile = window.innerWidth < 768 || /Mobi|Android/i.test(navigator.userAgent);
            const concurrency = isMobile ? 4 : 6;
            const queue = [...unresolvedVideos];
            const workers = Array(Math.min(concurrency, queue.length))
                .fill(null)
                .map(async () => {
                    while (queue.length > 0 && !signal?.aborted) {
                        const post = queue.shift();
                        if (!post || !post.file_url) break;
                        await new Promise<void>((resolve) => {
                            const video = document.createElement('video');
                            video.preload = 'metadata';
                            video.muted = true;
                            video.playsInline = true;

                            let settled = false;
                            const finish = () => {
                                if (settled) return;
                                settled = true;
                                clearTimeout(timeoutId);
                                if (signal) signal.removeEventListener('abort', finish);
                                video.onloadedmetadata = null;
                                video.onerror = null;
                                video.removeAttribute('src');
                                video.load();
                                video.remove();
                                resolve();
                            };

                            const timeoutId = setTimeout(finish, 2500);
                            if (signal) {
                                signal.addEventListener('abort', finish, { once: true });
                            }

                            video.onloadedmetadata = () => {
                                const d = video.duration;
                                if (!isNaN(d) && d > 0) {
                                    try {
                                        localStorage.setItem(`r34_duration_${post.id}`, d.toString());
                                    } catch {
                                        // Ignore storage quota errors.
                                    }
                                }
                                finish();
                            };

                            video.onerror = finish;
                            video.src = post.file_url!;
                        });
                    }
                });
            await Promise.all(workers);
        }

        filtered = filtered.filter((post) => {
            if (!isVideoUrl(post.file_url)) return true;
            const cachedDuration = readCachedDuration(post.id);
            return cachedDuration > 0 ? cachedDuration >= minDuration : true;
        });

        return filtered;
    }

    _clearError(): void {
        if (this._rateLimitInterval) {
            clearInterval(this._rateLimitInterval);
            this._rateLimitInterval = null;
        }
        if (!this.errorEl) return;
        this.errorEl.textContent = '';
        this.errorEl.classList.remove('active', 'rate-limit');
    }

    handleLoadError(error: Rule34ApiError | null | undefined, append: boolean, retryAction: (() => void) | null = null): void {
        if (!this.errorEl) return;

        if (error && error.message === 'AUTH_REQUIRED') {
            this.errorEl.innerHTML = `
                <div class="rate-limit-box">
                    <span class="rate-limit-msg">${icon('lock', { size: 16 })} Сессия авторизации истекла или недействительна.</span>
                    <a href="${IS_WEB ? 'login.html' : '/login'}" class="r34-btn-primary rate-limit-login-btn">Войти в аккаунт</a>
                </div>
            `;
            this.errorEl.classList.add('active');
            if (append) {
                if (this.gallery) this.gallery.appendResults([], this.gallery.realCount);
            } else {
                if (this.gallery) this.gallery.displayResults([], 0);
                this.reachedEnd = true;
            }
            return;
        }

        if (error && error.message === 'NETWORK_ERROR') {
            this.errorEl.innerHTML = `
                <div class="rate-limit-box">
                    <span class="rate-limit-msg">${icon('warning', { size: 16 })} Сервер недоступен или отсутствует подключение к сети.</span>
                    <button id="retry-now-btn" class="rate-limit-retry-btn">
                        Повторить попытку ${icon('refresh', { size: 14 })}
                    </button>
                </div>
            `;
            this.errorEl.classList.add('active');
            const retryBtn = document.getElementById('retry-now-btn');
            if (retryBtn) {
                retryBtn.onclick = () => {
                    this._clearError();
                    if (retryAction) retryAction();
                    else this.immediateLoadPosts(this.getActiveQuery(), append);
                };
            }
            if (append) {
                if (this.gallery) this.gallery.appendResults([], this.gallery.realCount);
            } else {
                if (this.gallery) this.gallery.displayResults([], 0);
                this.reachedEnd = true;
            }
            return;
        }

        const isRateLimit = Boolean(error && (error.message === 'RATE_LIMIT' || error.isRateLimit === true));
        if (isRateLimit) {
            console.warn('[GalleryController] API Rate Limit encountered. Cooldown started.');
            const retryAfterSeconds = Number.isFinite(error?.retryAfterMs)
                ? Math.ceil((error!.retryAfterMs as number) / 1000)
                : 15;
            const totalSeconds = Math.max(retryAfterSeconds, 1);
            let secondsLeft = totalSeconds;
            this.errorEl.innerHTML = `
                <div class="rate-limit-box">
                    <span class="rate-limit-msg">${icon('warning', { size: 16 })} API Rule34 временно ограничил частоту запросов.</span>
                    <span class="rate-limit-sub">Автоматическая повторная попытка через <b id="rate-limit-timer">${secondsLeft}</b> сек...</span>
                    <div class="rate-limit-bar"><div class="rate-limit-bar-fill" id="rate-limit-bar-fill"></div></div>
                    <button id="retry-now-btn" class="rate-limit-retry-btn">
                        Попробовать сейчас ${icon('refresh', { size: 14 })}
                    </button>
                </div>
            `;
            this.errorEl.classList.add('active', 'rate-limit');

            const retryNow = () => {
                this._clearError();
                if (retryAction) retryAction();
                else this.immediateLoadPosts(this.getActiveQuery(), append);
            };

            if (this._rateLimitInterval) clearInterval(this._rateLimitInterval);
            this._rateLimitInterval = setInterval(() => {
                secondsLeft--;
                const timerEl = document.getElementById('rate-limit-timer');
                if (timerEl) timerEl.textContent = String(secondsLeft);
                const barFill = document.getElementById('rate-limit-bar-fill');
                if (barFill) barFill.style.width = `${Math.max(0, (secondsLeft / totalSeconds) * 100)}%`;
                if (secondsLeft <= 0) {
                    retryNow();
                }
            }, 1000);

            const retryBtn = document.getElementById('retry-now-btn');
            if (retryBtn) {
                retryBtn.onclick = retryNow;
            }
        } else {
            this.errorEl.textContent = 'Ошибка загрузки. Попробуйте позже.';
            this.errorEl.classList.add('active');
        }

        if (append) {
            if (this.gallery) this.gallery.appendResults([], this.gallery.realCount);
        } else {
            if (this.gallery) this.gallery.displayResults([], 0);
            this.reachedEnd = true;
            const endOfResults = document.getElementById('end-of-results');
            if (endOfResults) endOfResults.style.display = 'none';
        }
    }

    renderPagination(totalCount: number, limit: number): void {
        const paginationContainer = document.getElementById('pagination-container');
        if (!paginationContainer || !totalCount || totalCount <= limit) {
            if (paginationContainer) paginationContainer.innerHTML = '';
            return;
        }

        const totalPages = Math.ceil(totalCount / limit);
        const currentPage = this.page;
        paginationContainer.innerHTML = '';

        const createPageBtn = (pageNum: number, label: string, isActive = false, ariaLabel: string | null = null) => {
            const btn = document.createElement('button');
            btn.className = isActive ? 'r34-pagination-btn active' : 'r34-pagination-btn';
            btn.textContent = label;
            btn.type = 'button';
            btn.setAttribute('aria-label', ariaLabel || `Страница ${pageNum + 1}`);
            if (isActive) {
                btn.setAttribute('aria-current', 'page');
            }
            btn.onclick = () => {
                if (this.page === pageNum) return;
                this.page = pageNum;
                const jumpTop = () => window.scrollTo({ top: 0, behavior: 'auto' });
                jumpTop();
                this.immediateLoadPosts(this.getActiveQuery(), false);
                requestAnimationFrame(() => requestAnimationFrame(jumpTop));
            };
            return btn;
        };

        if (currentPage > 0) {
            paginationContainer.appendChild(createPageBtn(currentPage - 1, '«', false, 'Предыдущая страница'));
        }

        const startPage = Math.max(0, currentPage - 2);
        const endPage = Math.min(totalPages - 1, currentPage + 2);

        if (startPage > 0) {
            paginationContainer.appendChild(createPageBtn(0, '1'));
            if (startPage > 1) {
                const dot = document.createElement('span');
                dot.textContent = '...';
                dot.className = 'r34-pagination-dots';
                paginationContainer.appendChild(dot);
            }
        }

        for (let i = startPage; i <= endPage; i++) {
            paginationContainer.appendChild(createPageBtn(i, String(i + 1), i === currentPage));
        }

        if (endPage < totalPages - 1) {
            if (endPage < totalPages - 2) {
                const dot = document.createElement('span');
                dot.textContent = '...';
                dot.className = 'r34-pagination-dots';
                paginationContainer.appendChild(dot);
            }
            paginationContainer.appendChild(createPageBtn(totalPages - 1, String(totalPages)));
        }

        if (currentPage < totalPages - 1) {
            paginationContainer.appendChild(createPageBtn(currentPage + 1, '»', false, 'Следующая страница'));
        }
    }

    initInfiniteScroll(): void {
        const sentinel = document.createElement('div');
        sentinel.id = 'infinite-scroll-sentinel';
        sentinel.style.height = '1px';
        document.body.appendChild(sentinel);

        const scrollObserver = new IntersectionObserver(
            (entries) => {
                if (!entries[0].isIntersecting) return;
                if (this.loading || this.reachedEnd || this.isInitialLoad) return;
                if (this.isProfileMode()) return;
                if (isPuzzleGameActive() && !isForceLoadPosts()) return;
                if ((this.gallery?.currentPosts?.length ?? 0) === 0) return;
                if (document.body.classList.contains('modal-open')) return;
                const scrollMode = localStorage.getItem('r34_scroll_mode') || 'infinite';
                if (scrollMode !== 'infinite') return;
                this._consecutiveAutoLoads = 0;
                this.page++;
                this.immediateLoadPosts(this.getActiveQuery(), true);
            },
            { rootMargin: '800px' }
        );

        this._scrollObserver = scrollObserver;
        this._scrollSentinel = sentinel;
        scrollObserver.observe(sentinel);

        const sentinelObserver = new MutationObserver(() => {
            const results = document.getElementById('results');
            if (results && results.parentElement && sentinel.parentElement !== results.parentElement) {
                results.parentElement.appendChild(sentinel);
            }
        });

        this._sentinelObserver = sentinelObserver;
        if (this.resultsDiv && this.resultsDiv.parentElement) {
            sentinelObserver.observe(this.resultsDiv.parentElement, { childList: true });
        }
    }

    resumeInfiniteScroll(): void {
        if (!this._scrollObserver || !this._scrollSentinel) return;
        this._scrollObserver.unobserve(this._scrollSentinel);
        this._scrollObserver.observe(this._scrollSentinel);
    }

    bindEvents(): void {
        // Search button (arrowButton) is handled in tagSearch.ts
    }
}
