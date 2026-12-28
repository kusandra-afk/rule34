import type { Post } from '../../../shared/types/index';
import type { OnlinePacket } from '../../../shared/services/multiplayer';

export const WATCH_GAME_TYPE = 'watch';
export const WATCH_MAX_PLAYERS = 12;
export const WATCH_DEFAULT_CHUNK_SIZE = 20;
export const WATCH_CHAT_MAX_HISTORY = 80;
export const WATCH_CHAT_MAX_LENGTH = 300;
const WATCH_MAX_POSTS = 200;

export interface WatchPost extends Post {
    file_url: string;
    sample_url?: string;
    preview_url?: string;
    tags?: string;
    rating?: string;
    score?: number;
    source?: string;
    change?: number;
    directory?: string;
    image?: string;
    owner?: string;
    comment_count?: number;
    width?: number;
    height?: number;
}

export interface WatchFullscreenState {
    open: boolean;
    index: number;
    postId: string | number | null;
    infoOpen: boolean;
    videoTime: number;
    videoPaused: boolean;
    updatedAt: number;
    scrollRatio?: number;
    scrollPostIndex?: number;
    scrollOffsetRatio?: number;
    scrollAnchorPostIndex?: number;
    scrollAnchorProgress?: number;
    scrollAnchorMode?: 'top' | 'center';
}

export interface WatchMediaItemState {
    postId: string | number;
    mediaType: 'video' | 'gif';
    playing: boolean;
    currentTime: number;
    isFullscreen: boolean;
    updatedAt: number;
}

export interface WatchMediaPayload extends WatchMediaItemState {
    rev: number;
}

export interface WatchChatMessage {
    id: string;
    senderId: string;
    senderName: string;
    isHost: boolean;
    text: string;
    createdAt: number;
}

export interface WatchSafeScreenItem {
    filename: string;
    url: string;
    type: string;
}

export interface WatchSafeScreenState {
    active: boolean;
    item: WatchSafeScreenItem | null;
    updatedAt?: number;
}

export interface WatchRoomState {
    rev: number;
    postsRev: number;
    query: string;
    isFavorites: boolean;
    totalCount: number;
    postCount: number;
    columnCount?: number;
    scrollRatio: number;
    scrollPostIndex: number;
    scrollOffsetRatio?: number;
    scrollAnchorPostIndex?: number;
    scrollAnchorProgress?: number;
    scrollAnchorMode?: 'top' | 'center';
    inspectorIndex: number | null;
    fullscreen: WatchFullscreenState;
    mediaStates?: Record<string, WatchMediaItemState>;
    chatMessages?: WatchChatMessage[];
    safeScreen?: WatchSafeScreenState;
    sessionActive: boolean;
    updatedAt: number;
}

export interface WatchPostsChunk {
    postsRev: number;
    chunkIndex: number;
    totalChunks: number;
    offset: number;
    posts: WatchPost[];
}

export interface WatchScrollPayload {
    rev: number;
    scrollRatio: number;
    scrollPostIndex: number;
    scrollOffsetRatio?: number;
    scrollAnchorPostIndex?: number;
    scrollAnchorProgress?: number;
    scrollAnchorMode?: 'top' | 'center';
}

export interface WatchVideoPayload {
    rev: number;
    postId: string | number | null;
    videoTime: number;
    videoPaused: boolean;
    updatedAt: number;
}

export interface WatchInspectorPayload {
    rev: number;
    inspectorIndex: number | null;
}

export interface WatchFullscreenPayload {
    rev: number;
    fullscreen: WatchFullscreenState;
}

export interface WatchFullscreenViewerBridge {
    openFullscreen(
        index: number,
        customPostsList?: Post[] | null,
        options?: { allowOverlayFallback?: boolean; onOverlayFallback?: () => void },
    ): void;
    promoteOverlayToFullscreen?(): void;
    _renderFullscreenMedia?(direction?: string): void;
    _exitFullscreen(): void;
    _openFullscreenInfoDrawer(): void;
    _closeFullscreenInfoDrawer(): void;
    _syncFullscreenNavState?(): void;
}

export interface WatchGalleryBridge {
    resultsDiv: HTMLElement | null;
    profileResultsDiv: HTMLElement | null;
    r34ResultsCount?: HTMLElement | null;
    currentPosts: Post[];
    favoritesPosts: Post[] | null;
    realCount: number;
    isFavoritesActive: boolean;
    fullscreenIdx: number | null;
    fullscreenContainer: HTMLDivElement | null;
    fullscreenViewer: WatchFullscreenViewerBridge;
    currentColumns?: number;
    isCustomColumns?: boolean;
    watchViewerColumnOverride?: number | null;
    getDisplayedColumns?(): number;
    applyColumnsStyle?(): void;
    updateAutoSlide?(): void;
    _activeFullscreenPosts?: Post[] | null;
    _fullscreenTransitioning?: boolean;
    _inspectorActiveIndex: number | null;
    displayResults(posts: Post[], realCount: number): void;
    showGalleryView(): void;
    showFavoritesView?(resetPage?: boolean): void;
    renderProfileFavorites?(resetPage?: boolean): void;
    updateCountDisplay?(): void;
    _closeGridInspector?(immediate?: boolean): void;
    toggleExtraInfo?(index: number, targetContainer: HTMLElement | null): Promise<void>;
}

export interface WatchTagSearchBridge {
    getTagsQuery?(): string;
    activeTags?: Array<{ value: string; active: boolean }>;
}

export interface WatchControllerBridge {
    lastTagsQuery?: string;
    getActiveQuery?(): string;
}

export interface WatchServices {
    gallery?: WatchGalleryBridge | null;
    tagSearch?: WatchTagSearchBridge | null;
    galleryController?: WatchControllerBridge | null;
}

export interface WatchStatePacket extends OnlinePacket {
    type: 'WATCH_STATE';
    state: WatchRoomState;
}

export interface WatchPostsStartPacket extends OnlinePacket {
    type: 'WATCH_POSTS_START';
    postsRev: number;
    totalPosts: number;
    totalCount: number;
    totalChunks: number;
    query: string;
    isFavorites: boolean;
}

export interface WatchPostsChunkPacket extends OnlinePacket {
    type: 'WATCH_POSTS_CHUNK';
    chunk: WatchPostsChunk;
}

export interface WatchScrollPacket extends OnlinePacket {
    type: 'WATCH_SCROLL';
    payload: WatchScrollPayload;
}

export interface WatchFullscreenPacket extends OnlinePacket {
    type: 'WATCH_FULLSCREEN';
    payload: WatchFullscreenPayload;
}

export interface WatchVideoPacket extends OnlinePacket {
    type: 'WATCH_VIDEO';
    payload: WatchVideoPayload;
}

export interface WatchInspectorPacket extends OnlinePacket {
    type: 'WATCH_INSPECTOR';
    payload: WatchInspectorPayload;
}

export interface WatchSafeScreenPayload {
    rev: number;
    safeScreen: WatchSafeScreenState;
}

export interface WatchSafeScreenPacket extends OnlinePacket {
    type: 'WATCH_SAFE_SCREEN';
    payload: WatchSafeScreenPayload;
}

export interface WatchMediaPacket extends OnlinePacket {
    type: 'WATCH_MEDIA';
    payload: WatchMediaPayload;
}

export interface WatchRequestSyncPacket extends OnlinePacket {
    type: 'WATCH_REQUEST_SYNC';
}

export interface WatchChatSendPacket extends OnlinePacket {
    type: 'WATCH_CHAT_SEND';
    msgId: string;
    text: string;
}

export interface WatchChatMessagePacket extends OnlinePacket {
    type: 'WATCH_CHAT_MESSAGE';
    chatMessage: WatchChatMessage;
}

export function sanitizeWatchChatText(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    const collapsed = raw.replace(/\s+/g, ' ').trim();
    if (!collapsed) return '';
    return collapsed.length > WATCH_CHAT_MAX_LENGTH
        ? collapsed.slice(0, WATCH_CHAT_MAX_LENGTH)
        : collapsed;
}

function createEmptyFullscreenState(): WatchFullscreenState {
    return {
        open: false,
        index: 0,
        postId: null,
        infoOpen: false,
        videoTime: 0,
        videoPaused: true,
        updatedAt: Date.now(),
    };
}

export function createInitialWatchState(): WatchRoomState {
    return {
        rev: 0,
        postsRev: 0,
        query: '',
        isFavorites: false,
        totalCount: 0,
        postCount: 0,
        columnCount: 0,
        scrollRatio: 0,
        scrollPostIndex: 0,
        inspectorIndex: null,
        fullscreen: createEmptyFullscreenState(),
        mediaStates: {},
        chatMessages: [],
        safeScreen: { active: false, item: null, updatedAt: Date.now() },
        sessionActive: false,
        updatedAt: Date.now(),
    };
}

export function sanitizeWatchUrl(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 2048) return '';
    try {
        const parsed = new URL(trimmed);
        const host = parsed.hostname.toLowerCase();
        if (
            parsed.protocol !== 'https:'
            || (host !== 'rule34.xxx' && !host.endsWith('.rule34.xxx'))
            || parsed.username
            || parsed.password
        ) return '';
        parsed.searchParams.delete('api_key');
        parsed.searchParams.delete('user_id');
        const safeUrl = parsed.toString();
        return safeUrl.length <= 2048 ? safeUrl : '';
    } catch {
        return '';
    }
}

function clampString(raw: unknown, maxLen: number): string | undefined {
    if (typeof raw !== 'string') return undefined;
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

function finiteNumber(raw: unknown): number | undefined {
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    if (typeof raw === 'string' && raw.trim() !== '') {
        const parsed = Number(raw);
        if (Number.isFinite(parsed)) return parsed;
    }
    return undefined;
}

export function sanitizeWatchPost(raw: Post | null | undefined): WatchPost | null {
    if (!raw || typeof raw !== 'object') return null;
    const fileUrl = sanitizeWatchUrl(raw.file_url);
    const sampleUrl = sanitizeWatchUrl(raw.sample_url);
    const previewUrl = sanitizeWatchUrl(raw.preview_url);
    const fallbackUrl = fileUrl || sampleUrl || previewUrl;
    if (!fallbackUrl) return null;

    const rawId = raw.id;
    const id: string | number =
        typeof rawId === 'number' && Number.isFinite(rawId)
            ? rawId
            : typeof rawId === 'string' && rawId.trim()
                ? rawId.trim().slice(0, 64)
                : fallbackUrl.slice(-24);

    const post: WatchPost = {
        id,
        file_url: fileUrl || sampleUrl || previewUrl,
    };

    if (sampleUrl) post.sample_url = sampleUrl;
    if (previewUrl) post.preview_url = previewUrl;
    const tags = clampString(raw.tags, 2000);
    if (tags) post.tags = tags;
    const rating = clampString(raw.rating, 24);
    if (rating) post.rating = rating;
    const source = clampString(raw.source, 500);
    if (source) post.source = source;
    const directory = clampString(raw.directory, 64);
    if (directory) post.directory = directory;
    const image = clampString(raw.image, 160);
    if (image) post.image = image;
    const owner = clampString(raw.owner, 80);
    if (owner) post.owner = owner;

    const score = finiteNumber(raw.score);
    if (score !== undefined) post.score = score;
    const change = finiteNumber(raw.change);
    if (change !== undefined) post.change = change;
    const commentCount = finiteNumber(raw.comment_count);
    if (commentCount !== undefined) post.comment_count = commentCount;
    const width = finiteNumber(raw.width);
    if (width !== undefined) post.width = width;
    const height = finiteNumber(raw.height);
    if (height !== undefined) post.height = height;

    return post;
}

export function sanitizeWatchPosts(rawPosts: Post[] | null | undefined, maxPosts = WATCH_MAX_POSTS): WatchPost[] {
    if (!Array.isArray(rawPosts)) return [];
    const result: WatchPost[] = [];
    const limit = Math.min(rawPosts.length, maxPosts);
    for (let i = 0; i < limit; i++) {
        const sanitized = sanitizeWatchPost(rawPosts[i]);
        if (sanitized) result.push(sanitized);
    }
    return result;
}

export function chunkWatchPosts(
    posts: WatchPost[],
    postsRev: number,
    chunkSize = WATCH_DEFAULT_CHUNK_SIZE,
    priorityIndex = 0,
): WatchPostsChunk[] {
    const safeSize = Math.max(1, Math.min(50, Math.floor(chunkSize)));
    const totalChunks = Math.ceil(posts.length / safeSize);
    if (totalChunks === 0) return [];

    const chunks: WatchPostsChunk[] = [];
    for (let i = 0; i < totalChunks; i++) {
        const offset = i * safeSize;
        chunks.push({
            postsRev,
            chunkIndex: i,
            totalChunks,
            offset,
            posts: posts.slice(offset, offset + safeSize),
        });
    }

    const clampedPriority = Math.max(0, Math.min(posts.length - 1, Math.floor(priorityIndex)));
    const priorityChunk = Math.floor(clampedPriority / safeSize);

    // Order chunks by distance from the active viewport/fullscreen post so late
    // joiners render what the host is currently looking at on the first packet.
    chunks.sort((a, b) => Math.abs(a.chunkIndex - priorityChunk) - Math.abs(b.chunkIndex - priorityChunk));
    return chunks;
}

export function computePostsSignature(posts: Post[] | null | undefined): string {
    if (!Array.isArray(posts) || posts.length === 0) return '0';
    let mediaCount = 0;
    for (let i = 0; i < posts.length; i++) {
        const item = posts[i];
        if (item && (item.file_url || item.sample_url || item.preview_url)) {
            mediaCount++;
        }
    }
    const midIdx = Math.floor(posts.length / 2);
    const describe = (item: Post | undefined): string => {
        if (!item) return '';
        const url = String(item.file_url || item.sample_url || item.preview_url || '');
        return `${String(item.id ?? '')}@${url.slice(-24)}`;
    };
    return `${posts.length}:${mediaCount}:${describe(posts[0])}:${describe(posts[midIdx])}:${describe(posts[posts.length - 1])}`;
}

export function isFreshRevision(incomingRev: number, currentRev: number): boolean {
    return Number.isFinite(incomingRev) && incomingRev > currentRev;
}

function sanitizeSafeScreenItem(raw: unknown): WatchSafeScreenItem | null {
    if (!raw || typeof raw !== 'object') return null;
    const source = raw as Record<string, unknown>;
    const filename = clampString(source.filename, 160) || '';
    const type = source.type === 'video' ? 'video' : 'image';
    let url = typeof source.url === 'string' ? source.url.trim() : '';
    if (url.length > 2048) url = '';
    if (url) {
        const safePath = url.startsWith('/safe_screen/') && !url.includes('..') && !url.includes('\\');
        const safeBlob = url.startsWith('blob:');
        if (!safePath && !safeBlob) url = '';
    }
    if (!filename && !url) return null;
    return { filename: filename.slice(0, 160), url, type };
}

export function sanitizeWatchSafeScreen(raw: unknown): WatchSafeScreenState | null {
    if (!raw || typeof raw !== 'object') return null;
    const source = raw as Record<string, unknown>;
    const active = Boolean(source.active);
    const item = active ? sanitizeSafeScreenItem(source.item) : null;
    const updatedAt = finiteNumber(source.updatedAt);
    return {
        active,
        item,
        updatedAt: updatedAt !== undefined ? updatedAt : Date.now(),
    };
}

export function clampScrollRatio(ratio: number): number {
    if (!Number.isFinite(ratio)) return 0;
    return Math.max(0, Math.min(1, ratio));
}
