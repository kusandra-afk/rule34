import { BaseOnlineEngine, type OnlinePacket, type OnlinePlayer, type OnlineRoomData } from '../../../shared/services/multiplayer';
import { t } from '../../../shared/i18n/i18n';
import {
    WATCH_CHAT_MAX_HISTORY,
    WATCH_DEFAULT_CHUNK_SIZE,
    WATCH_GAME_TYPE,
    WATCH_MAX_PLAYERS,
    chunkWatchPosts,
    clampScrollRatio,
    createInitialWatchState,
    isFreshRevision,
    sanitizeWatchChatText,
    sanitizeWatchPosts,
    sanitizeWatchSafeScreen,
    type WatchChatMessage,
    type WatchFullscreenState,
    type WatchMediaItemState,
    type WatchMediaPayload,
    type WatchPost,
    type WatchPostsChunk,
    type WatchRoomState,
    type WatchSafeScreenPayload,
    type WatchSafeScreenState,
} from './watchTypes';
import type { Post } from '../../../shared/types/index';
import { formatIceFailureToast, formatOnlineRoomError } from '../gameShell';

export interface WatchRoomCallbacks {
    onRoomUpdate?: (roomData: OnlineRoomData | null) => void;
    onPlayerEvent?: (event: 'joined' | 'left' | 'disconnected', player: OnlinePlayer) => void;
    onState?: (state: WatchRoomState) => void;
    onPosts?: (posts: WatchPost[], meta: { postsRev: number; query: string; isFavorites: boolean; totalCount: number; complete: boolean }) => void;
    onScroll?: (
        scrollRatio: number,
        scrollPostIndex: number,
        scrollOffsetRatio?: number,
        scrollAnchorPostIndex?: number,
        scrollAnchorProgress?: number,
        scrollAnchorMode?: 'top' | 'center',
    ) => void;
    onFullscreen?: (fullscreen: WatchFullscreenState) => void;
    onVideo?: (payload: { postId: string | number | null; videoTime: number; videoPaused: boolean; updatedAt: number }) => void;
    onMedia?: (payload: WatchMediaPayload) => void;
    onInspector?: (inspectorIndex: number | null) => void;
    onSafeScreen?: (payload: WatchSafeScreenPayload) => void;
    onChatMessage?: (message: WatchChatMessage, isSelf: boolean) => void;
    onChatHistory?: (messages: WatchChatMessage[]) => void;
    onHostDisconnected?: () => void;
    onClosed?: (reason: string, wasHost: boolean) => void;
    onError?: (message: string) => void;
}

const WATCH_CHAT_RATE_LIMIT_MS = 350;
const WATCH_POSTS_RETRY_MS = 2500;
const WATCH_POSTS_MAX_RETRIES = 3;

interface IncomingPostsBuffer {
    postsRev: number;
    totalPosts: number;
    totalCount: number;
    totalChunks: number;
    receivedChunks: Set<number>;
    query: string;
    isFavorites: boolean;
    posts: Array<WatchPost | null>;
}

export class WatchRoomManager extends BaseOnlineEngine {
    state: WatchRoomState = createInitialWatchState();
    hostPosts: WatchPost[] = [];
    viewerPosts: WatchPost[] = [];
    inSession = false;
    private callbacks: WatchRoomCallbacks;
    private incomingBuffer: IncomingPostsBuffer | null = null;
    private pendingFullSync = false;
    private chunkRetryTimer: ReturnType<typeof setTimeout> | null = null;
    private chunkRetryCount = 0;
    private lastVideoRev = 0;
    private lastScrollRev = 0;
    private lastInspectorRev = 0;
    private lastFullscreenRev = 0;
    private lastSafeScreenRev = 0;
    private lastMediaRevByPost = new Map<string, number>();
    private seenChatIds = new Set<string>();
    private lastChatAtBySender = new Map<string, number>();

    constructor(callbacks: WatchRoomCallbacks = {}) {
        super(WATCH_GAME_TYPE);
        this.callbacks = callbacks;
        this.gameMode = 'watch';

        this.on('hostReceivedMessage', (senderId: string, packet: OnlinePacket) => {
            this.handleHostPacket(senderId, packet);
        });
        this.on('clientReceivedMessage', (packet: OnlinePacket) => {
            this.handleClientPacket(packet);
        });
        this.on('roomUpdate', (roomData: OnlineRoomData | null) => {
            if (roomData && typeof roomData.status === 'string' && roomData.status === 'watching') {
                this.state.sessionActive = true;
            }
            this.callbacks.onRoomUpdate?.(roomData);
        });
        this.on('playerJoined', (player: OnlinePlayer) => {
            this.callbacks.onRoomUpdate?.(this.roomData);
            this.callbacks.onPlayerEvent?.('joined', player);
            this.addSyncLog(`${t('Участник')} ${player.name} ${t('присоединился')}`);
            if (this.isHost && this.active && player.id) {
                // Late joiners receive the full current view right away (even mid-session).
                setTimeout(() => {
                    if (this.isHost && this.active && this.roomData?.players?.[player.id]) {
                        this.sendFullSyncTo(player.id);
                    }
                }, 80);
            }
        });
        this.on('playerLeft', (_id: string, player: OnlinePlayer | undefined) => {
            this.callbacks.onRoomUpdate?.(this.roomData);
            if (player) {
                this.callbacks.onPlayerEvent?.('left', player);
                this.addSyncLog(`${t('Участник')} ${player.name} ${t('вышел')}`);
            }
        });
        this.on('dcClose', (closedId: string) => {
            if (!this.active) return;
            if (this.isHost) {
                const gone = this.roomData?.players?.[closedId];
                if (!gone) return;
                if (this.roomData?.players) {
                    delete this.roomData.players[closedId];
                }
                void this.broadcastRoomData();
                this.callbacks.onRoomUpdate?.(this.roomData);
                this.callbacks.onPlayerEvent?.('disconnected', gone);
                this.addSyncLog(`${t('Участник')} ${gone.name} ${t('отключился')}`);
            } else {
                this.callbacks.onHostDisconnected?.();
                this.addSyncLog(t('Соединение с организатором потеряно.'));
            }
        });
        this.on('closed', (reason: string) => {
            const wasHost = this.isHost;
            this.inSession = false;
            this.callbacks.onClosed?.(reason || 'Комната закрыта', wasHost);
        });
        this.on('iceFailed', (info: Parameters<typeof formatIceFailureToast>[0]) => {
            if (!this.active || !info?.isHost) return;
            this.callbacks.onError?.(formatIceFailureToast(info));
        });
        this.on('error', (err: { message?: string } | undefined) => {
            const msg = err
                ? formatOnlineRoomError(err, this.isHost ? 'create' : 'join')
                : 'Ошибка соединения';
            this.callbacks.onError?.(msg);
        });
    }

    setPlayerName(name: string): void {
        this.playerName = (name || '').trim().slice(0, 20) || 'Зритель';
        try {
            localStorage.setItem('r34_puzzle_nickname', this.playerName);
        } catch {
            // ignore storage errors
        }
    }

    async createWatchRoom(password = ''): Promise<OnlineRoomData | null> {
        this.clearChunkRetryTimer();
        this.state = createInitialWatchState();
        this.hostPosts = [];
        this.viewerPosts = [];
        this.incomingBuffer = null;
        this.pendingFullSync = false;
        this.inSession = false;
        this.lastSafeScreenRev = 0;
        this.lastMediaRevByPost.clear();
        this.seenChatIds.clear();
        this.lastChatAtBySender.clear();
        const created = await super.createRoom(
            {
                gameType: WATCH_GAME_TYPE,
                mode: 'watch',
                status: 'waiting',
                maxPlayers: WATCH_MAX_PLAYERS,
            },
            password,
        );
        return created;
    }

    async joinWatchRoom(code: string, password = ''): Promise<OnlineRoomData | null> {
        this.clearChunkRetryTimer();
        this.state = createInitialWatchState();
        this.viewerPosts = [];
        this.incomingBuffer = null;
        this.pendingFullSync = false;
        this.lastVideoRev = 0;
        this.lastScrollRev = 0;
        this.lastInspectorRev = 0;
        this.lastFullscreenRev = 0;
        this.lastSafeScreenRev = 0;
        this.lastMediaRevByPost.clear();
        this.seenChatIds.clear();
        this.lastChatAtBySender.clear();
        const data = await super.joinRoom(code, password);
        if (data?.status === 'watching') {
            this.state.sessionActive = true;
            this.inSession = true;
        }
        return data;
    }

    getHostName(): string {
        if (!this.roomData?.players) return this.isHost ? this.playerName : 'Хост';
        const host = Object.values(this.roomData.players).find((player) => player.isHost);
        return host?.name || (this.isHost ? this.playerName : 'Хост');
    }

    getPlayerCount(): number {
        if (!this.roomData?.players) return 1;
        return Math.max(1, Object.keys(this.roomData.players).length);
    }

    startHostSession(): void {
        if (!this.isHost || !this.roomData) return;
        this.inSession = true;
        this.state.sessionActive = true;
        this.state.rev += 1;
        this.state.updatedAt = Date.now();
        void this.updateRoomData({ status: 'watching', mode: 'watch' });
        this.sendFullSyncTo();
    }

    requestSyncFromHost(): void {
        if (this.isHost || !this.active) return;
        this.pendingFullSync = true;
        this.sendToHost({ type: 'WATCH_REQUEST_SYNC' });
    }

    private clearChunkRetryTimer(): void {
        if (this.chunkRetryTimer !== null) {
            clearTimeout(this.chunkRetryTimer);
            this.chunkRetryTimer = null;
        }
        this.chunkRetryCount = 0;
    }

    private scheduleChunkRecovery(expectedPostsRev: number): void {
        if (this.isHost || !this.active) return;
        if (this.chunkRetryTimer !== null) {
            clearTimeout(this.chunkRetryTimer);
            this.chunkRetryTimer = null;
        }
        if (this.chunkRetryCount >= WATCH_POSTS_MAX_RETRIES) return;
        this.chunkRetryTimer = setTimeout(() => {
            this.chunkRetryTimer = null;
            if (this.isHost || !this.active) return;
            const buf = this.incomingBuffer;
            if (!buf || buf.postsRev !== expectedPostsRev) return;
            if (buf.receivedChunks.size >= buf.totalChunks) return;
            this.chunkRetryCount += 1;
            const missingIndices: number[] = [];
            for (let i = 0; i < buf.totalChunks; i++) {
                if (!buf.receivedChunks.has(i)) missingIndices.push(i);
            }
            if (missingIndices.length === 0 || this.chunkRetryCount >= WATCH_POSTS_MAX_RETRIES) {
                this.requestSyncFromHost();
                return;
            }
            this.sendToHost({
                type: 'WATCH_POSTS_MISSING',
                postsRev: buf.postsRev,
                missingIndices,
            });
            this.scheduleChunkRecovery(buf.postsRev);
        }, WATCH_POSTS_RETRY_MS);
    }

    leaveRoom(): void {
        this.clearChunkRetryTimer();
        this.pendingFullSync = false;
        this.incomingBuffer = null;
        this.inSession = false;
        super.leaveRoom();
    }

    getChatMessages(): WatchChatMessage[] {
        return Array.isArray(this.state.chatMessages) ? this.state.chatMessages : [];
    }

    sendChatMessage(rawText: string): WatchChatMessage | null {
        if (!this.active) return null;
        const text = sanitizeWatchChatText(rawText);
        if (!text) return null;

        const now = Date.now();
        const msgId = `chat_${this.playerId}_${now}_${Math.random().toString(36).slice(2, 6)}`;
        const localMessage: WatchChatMessage = {
            id: msgId,
            senderId: this.playerId,
            senderName: this.playerName,
            isHost: this.isHost,
            text,
            createdAt: now,
        };

        this.appendChatMessage(localMessage);

        if (this.isHost) {
            this.state.rev += 1;
            this.state.updatedAt = now;
            if (this.inSession) {
                this.broadcast({
                    type: 'WATCH_CHAT_MESSAGE',
                    chatMessage: localMessage,
                });
            }
            this.callbacks.onChatMessage?.(localMessage, true);
            return localMessage;
        }

        this.callbacks.onChatMessage?.(localMessage, true);
        this.sendToHost({
            type: 'WATCH_CHAT_SEND',
            msgId,
            text,
        });
        return localMessage;
    }

    private appendChatMessage(message: WatchChatMessage): boolean {
        if (!message.id || this.seenChatIds.has(message.id)) return false;
        this.seenChatIds.add(message.id);
        if (!Array.isArray(this.state.chatMessages)) {
            this.state.chatMessages = [];
        }
        this.state.chatMessages.push(message);
        if (this.state.chatMessages.length > WATCH_CHAT_MAX_HISTORY) {
            const dropped = this.state.chatMessages.splice(
                0,
                this.state.chatMessages.length - WATCH_CHAT_MAX_HISTORY,
            );
            dropped.forEach((old) => this.seenChatIds.delete(old.id));
        }
        return true;
    }

    hostSetPosts(
        rawPosts: Post[] | null | undefined,
        meta: { query: string; isFavorites: boolean; totalCount: number },
    ): void {
        if (!this.isHost) return;
        const sanitized = sanitizeWatchPosts(rawPosts);
        this.hostPosts = sanitized;
        this.state.postsRev += 1;
        this.state.rev += 1;
        this.state.query = meta.query.trim().slice(0, 200);
        this.state.isFavorites = Boolean(meta.isFavorites);
        this.state.totalCount = Math.max(sanitized.length, Math.floor(meta.totalCount || 0));
        this.state.postCount = sanitized.length;
        this.state.updatedAt = Date.now();
        if (this.active && this.inSession) {
            this.sendPostsSnapshot();
            this.broadcastState();
        }
    }

    hostUpdateScroll(
        scrollRatio: number,
        scrollPostIndex: number,
        scrollOffsetRatio?: number,
        scrollAnchorPostIndex?: number,
        scrollAnchorProgress?: number,
        scrollAnchorMode?: 'top' | 'center',
    ): void {
        if (!this.isHost) return;
        const clampedRatio = clampScrollRatio(scrollRatio);
        const safeIdx = Math.max(0, Math.floor(scrollPostIndex || 0));
        const safeOffset = typeof scrollOffsetRatio === 'number' && Number.isFinite(scrollOffsetRatio)
            ? Math.max(-3, Math.min(3, scrollOffsetRatio))
            : undefined;
        const safeAnchorIdx = typeof scrollAnchorPostIndex === 'number' && Number.isFinite(scrollAnchorPostIndex)
            ? Math.max(0, Math.floor(scrollAnchorPostIndex))
            : undefined;
        const safeAnchorProgress = typeof scrollAnchorProgress === 'number' && Number.isFinite(scrollAnchorProgress)
            ? Math.max(-3, Math.min(3, scrollAnchorProgress))
            : undefined;
        const safeAnchorMode = scrollAnchorMode === 'center' || scrollAnchorMode === 'top' ? scrollAnchorMode : undefined;
        this.state.scrollRatio = clampedRatio;
        this.state.scrollPostIndex = safeIdx;
        this.state.scrollOffsetRatio = safeOffset;
        this.state.scrollAnchorPostIndex = safeAnchorIdx;
        this.state.scrollAnchorProgress = safeAnchorProgress;
        this.state.scrollAnchorMode = safeAnchorMode;
        this.state.rev += 1;
        this.state.updatedAt = Date.now();
        if (this.active && this.inSession) {
            this.broadcast({
                type: 'WATCH_SCROLL',
                payload: {
                    rev: this.state.rev,
                    scrollRatio: clampedRatio,
                    scrollPostIndex: safeIdx,
                    scrollOffsetRatio: safeOffset,
                    scrollAnchorPostIndex: safeAnchorIdx,
                    scrollAnchorProgress: safeAnchorProgress,
                    scrollAnchorMode: safeAnchorMode,
                },
            });
        }
    }

    hostUpdateColumns(columnCount: number): void {
        if (!this.isHost || !Number.isInteger(columnCount) || columnCount < 1 || columnCount > 12) return;
        if (this.state.columnCount === columnCount) return;
        this.state.columnCount = columnCount;
        this.state.rev += 1;
        this.state.updatedAt = Date.now();
        if (this.active && this.inSession) this.broadcastState();
    }

    hostUpdateFullscreen(fullscreen: WatchFullscreenState): void {
        if (!this.isHost) return;
        const now = Date.now();
        this.state.fullscreen = { ...fullscreen, updatedAt: now };
        if (!fullscreen.open && typeof fullscreen.scrollRatio === 'number') {
            this.state.scrollRatio = clampScrollRatio(fullscreen.scrollRatio);
            this.state.scrollPostIndex = Math.max(0, Math.floor(fullscreen.scrollPostIndex || 0));
            if (typeof fullscreen.scrollOffsetRatio === 'number') {
                this.state.scrollOffsetRatio = Math.max(-3, Math.min(3, fullscreen.scrollOffsetRatio));
            }
            if (typeof fullscreen.scrollAnchorPostIndex === 'number') {
                this.state.scrollAnchorPostIndex = Math.max(0, Math.floor(fullscreen.scrollAnchorPostIndex));
            }
            if (typeof fullscreen.scrollAnchorProgress === 'number') {
                this.state.scrollAnchorProgress = Math.max(-3, Math.min(3, fullscreen.scrollAnchorProgress));
            }
            if (fullscreen.scrollAnchorMode === 'center' || fullscreen.scrollAnchorMode === 'top') {
                this.state.scrollAnchorMode = fullscreen.scrollAnchorMode;
            }
        }
        this.state.rev += 1;
        this.state.updatedAt = now;
        if (this.active && this.inSession) {
            this.broadcast({
                type: 'WATCH_FULLSCREEN',
                payload: {
                    rev: this.state.rev,
                    fullscreen: this.state.fullscreen,
                },
            });
        }
    }

    hostUpdateVideo(videoTime: number, videoPaused: boolean, postId: string | number | null): void {
        if (!this.isHost) return;
        const now = Date.now();
        const safeTime = Number.isFinite(videoTime) ? Math.max(0, videoTime) : 0;
        this.state.fullscreen = {
            ...this.state.fullscreen,
            postId,
            videoTime: safeTime,
            videoPaused: Boolean(videoPaused),
            updatedAt: now,
        };
        this.state.rev += 1;
        this.state.updatedAt = now;
        if (this.active && this.inSession) {
            this.broadcast({
                type: 'WATCH_VIDEO',
                payload: {
                    rev: this.state.rev,
                    postId,
                    videoTime: safeTime,
                    videoPaused: Boolean(videoPaused),
                    updatedAt: now,
                },
            });
        }
    }

    hostUpdateMedia(media: Omit<WatchMediaItemState, 'updatedAt'>): void {
        if (!this.isHost) return;
        if (media.postId === null || media.postId === undefined || media.postId === '') return;
        const now = Date.now();
        const safeTime = Number.isFinite(media.currentTime) ? Math.max(0, media.currentTime) : 0;
        this.state.rev += 1;
        this.state.updatedAt = now;

        const itemState: WatchMediaItemState = {
            postId: media.postId,
            mediaType: media.mediaType,
            playing: Boolean(media.playing),
            currentTime: safeTime,
            isFullscreen: Boolean(media.isFullscreen),
            updatedAt: now,
        };
        if (!this.state.mediaStates) {
            this.state.mediaStates = {};
        }
        const key = String(media.postId);
        if (itemState.isFullscreen) {
            this.state.fullscreen = {
                ...this.state.fullscreen,
                postId: media.postId,
                videoTime: safeTime,
                videoPaused: !itemState.playing,
                updatedAt: now,
            };
        } else {
            this.state.mediaStates[key] = itemState;
            const keys = Object.keys(this.state.mediaStates);
            if (keys.length > 24) {
                delete this.state.mediaStates[keys[0]];
            }
        }

        if (this.active && this.inSession) {
            const payload: WatchMediaPayload = {
                rev: this.state.rev,
                ...itemState,
            };
            this.broadcast({
                type: 'WATCH_MEDIA',
                payload,
            });
        }
    }

    hostUpdateSafeScreen(rawSafeScreen: WatchSafeScreenState): void {
        if (!this.isHost) return;
        const safeScreen = sanitizeWatchSafeScreen(rawSafeScreen);
        if (!safeScreen) return;
        const prev = this.state.safeScreen;
        if (
            prev
            && prev.active === safeScreen.active
            && (prev.item?.filename || '') === (safeScreen.item?.filename || '')
            && (prev.item?.url || '') === (safeScreen.item?.url || '')
            && (prev.item?.type || '') === (safeScreen.item?.type || '')
        ) {
            return;
        }
        const now = Date.now();
        this.state.safeScreen = { ...safeScreen, updatedAt: now };
        this.state.rev += 1;
        this.state.updatedAt = now;
        if (this.active && this.inSession) {
            this.broadcast({
                type: 'WATCH_SAFE_SCREEN',
                payload: {
                    rev: this.state.rev,
                    safeScreen: this.state.safeScreen,
                },
            });
        }
    }

    hostUpdateInspector(inspectorIndex: number | null): void {
        if (!this.isHost) return;
        const normalized = inspectorIndex !== null && Number.isInteger(inspectorIndex) && inspectorIndex >= 0
            ? inspectorIndex
            : null;
        this.state.inspectorIndex = normalized;
        this.state.rev += 1;
        this.state.updatedAt = Date.now();
        if (this.active && this.inSession) {
            this.broadcast({
                type: 'WATCH_INSPECTOR',
                payload: {
                    rev: this.state.rev,
                    inspectorIndex: normalized,
                },
            });
        }
    }

    sendFullSyncTo(targetPlayerId?: string): void {
        if (!this.isHost || !this.active) return;
        const statePacket: OnlinePacket = {
            type: 'WATCH_STATE',
            state: this.state,
        };
        if (targetPlayerId) {
            this.sendToPlayer(targetPlayerId, statePacket);
        } else {
            this.broadcast(statePacket);
        }
        this.sendPostsSnapshot(targetPlayerId);
    }

    private broadcastState(): void {
        this.broadcast({
            type: 'WATCH_STATE',
            state: this.state,
        });
    }

    private sendPostsSnapshot(targetPlayerId?: string): void {
        const focusIdx = this.state.fullscreen.open
            ? this.state.fullscreen.index
            : this.state.scrollPostIndex;
        const chunks = chunkWatchPosts(
            this.hostPosts,
            this.state.postsRev,
            WATCH_DEFAULT_CHUNK_SIZE,
            focusIdx,
        );
        const startPacket: OnlinePacket = {
            type: 'WATCH_POSTS_START',
            postsRev: this.state.postsRev,
            totalPosts: this.hostPosts.length,
            totalCount: this.state.totalCount,
            totalChunks: chunks.length,
            query: this.state.query,
            isFavorites: this.state.isFavorites,
        };
        if (targetPlayerId) {
            this.sendToPlayer(targetPlayerId, startPacket);
            chunks.forEach((chunk) => {
                this.sendToPlayer(targetPlayerId, { type: 'WATCH_POSTS_CHUNK', chunk });
            });
        } else {
            this.broadcast(startPacket);
            chunks.forEach((chunk) => {
                this.broadcast({ type: 'WATCH_POSTS_CHUNK', chunk });
            });
        }
    }

    private handleHostPacket(senderId: string, packet: OnlinePacket): void {
        if (!this.isHost || !senderId) return;
        if (packet.type === 'WATCH_REQUEST_SYNC') {
            this.sendFullSyncTo(senderId);
            return;
        }
        if (packet.type === 'WATCH_POSTS_MISSING') {
            const requestedRev = Number(packet.postsRev);
            const rawMissing = Array.isArray(packet.missingIndices) ? packet.missingIndices : [];
            if (!Number.isFinite(requestedRev) || requestedRev !== this.state.postsRev) {
                this.sendFullSyncTo(senderId);
                return;
            }
            const focusIdx = this.state.fullscreen.open
                ? this.state.fullscreen.index
                : this.state.scrollPostIndex;
            const chunks = chunkWatchPosts(
                this.hostPosts,
                this.state.postsRev,
                WATCH_DEFAULT_CHUNK_SIZE,
                focusIdx,
            );
            const missingSet = new Set(
                rawMissing
                    .map((n) => Math.floor(Number(n)))
                    .filter((n) => Number.isFinite(n) && n >= 0 && n < chunks.length)
                    .slice(0, 64),
            );
            if (missingSet.size === 0) {
                this.sendPostsSnapshot(senderId);
                return;
            }
            chunks.forEach((chunk) => {
                if (missingSet.has(chunk.chunkIndex)) {
                    this.sendToPlayer(senderId, { type: 'WATCH_POSTS_CHUNK', chunk });
                }
            });
            return;
        }
        if (packet.type === 'WATCH_CHAT_SEND') {
            const sender = this.roomData?.players?.[senderId];
            if (!sender) return;
            const text = sanitizeWatchChatText(packet.text);
            if (!text) return;
            const now = Date.now();
            const lastAt = this.lastChatAtBySender.get(senderId) ?? 0;
            if (now - lastAt < WATCH_CHAT_RATE_LIMIT_MS) return;
            this.lastChatAtBySender.set(senderId, now);

            const rawId = typeof packet.msgId === 'string' && packet.msgId.trim()
                ? packet.msgId.trim().slice(0, 64)
                : `chat_${senderId}_${now}_${Math.random().toString(36).slice(2, 6)}`;
            const canonical: WatchChatMessage = {
                id: rawId,
                senderId,
                senderName: String(sender.name || 'Зритель').slice(0, 20),
                isHost: Boolean(sender.isHost),
                text,
                createdAt: now,
            };
            if (!this.appendChatMessage(canonical)) return;
            this.state.rev += 1;
            this.state.updatedAt = now;
            this.broadcast({
                type: 'WATCH_CHAT_MESSAGE',
                chatMessage: canonical,
            });
            this.callbacks.onChatMessage?.(canonical, false);
        }
    }

    private handleClientPacket(packet: OnlinePacket): void {
        if (this.isHost) return;
        switch (packet.type) {
            case 'WATCH_STATE': {
                const incoming = packet.state as WatchRoomState | undefined;
                if (!incoming || typeof incoming !== 'object') return;
                const allowResync = this.pendingFullSync
                    && (incoming.rev >= this.state.rev || incoming.postsRev !== this.state.postsRev);
                if (!allowResync && !isFreshRevision(incoming.rev, this.state.rev) && this.state.rev !== 0) return;
                this.pendingFullSync = false;
                const localOptimistic = (this.state.chatMessages || []).filter(
                    (m) => m.senderId === this.playerId,
                );
                this.seenChatIds.clear();
                const mergedChat: WatchChatMessage[] = [];
                const incomingChat = Array.isArray(incoming.chatMessages) ? incoming.chatMessages : [];
                incomingChat.forEach((rawMsg) => {
                    if (!rawMsg || typeof rawMsg !== 'object') return;
                    const text = sanitizeWatchChatText(rawMsg.text);
                    const id = typeof rawMsg.id === 'string' ? rawMsg.id : '';
                    if (!text || !id || this.seenChatIds.has(id)) return;
                    this.seenChatIds.add(id);
                    mergedChat.push({
                        id,
                        senderId: String(rawMsg.senderId || ''),
                        senderName: String(rawMsg.senderName || 'Участник').slice(0, 20),
                        isHost: Boolean(rawMsg.isHost),
                        text,
                        createdAt: Number.isFinite(rawMsg.createdAt) ? Number(rawMsg.createdAt) : Date.now(),
                    });
                });
                localOptimistic.forEach((own) => {
                    if (!this.seenChatIds.has(own.id)) {
                        this.seenChatIds.add(own.id);
                        mergedChat.push(own);
                    }
                });
                if (mergedChat.length > WATCH_CHAT_MAX_HISTORY) {
                    mergedChat.splice(0, mergedChat.length - WATCH_CHAT_MAX_HISTORY);
                }

                this.state = {
                    ...incoming,
                    columnCount: Number.isInteger(incoming.columnCount) && Number(incoming.columnCount) > 0
                        ? Number(incoming.columnCount)
                        : this.state.columnCount || 0,
                    fullscreen: { ...incoming.fullscreen },
                    mediaStates: incoming.mediaStates ? { ...incoming.mediaStates } : {},
                    chatMessages: mergedChat,
                    safeScreen: sanitizeWatchSafeScreen(incoming.safeScreen) || { active: false, item: null },
                };
                if (incoming.sessionActive) {
                    this.inSession = true;
                }
                this.callbacks.onState?.(this.state);
                if (mergedChat.length > 0) {
                    this.callbacks.onChatHistory?.(mergedChat);
                }
                if (incoming.fullscreen) {
                    this.lastFullscreenRev = Math.max(this.lastFullscreenRev, incoming.rev);
                    this.callbacks.onFullscreen?.(incoming.fullscreen);
                }
                break;
            }
            case 'WATCH_POSTS_START': {
                const postsRev = Number(packet.postsRev);
                if (!Number.isFinite(postsRev)) return;
                if (this.incomingBuffer && postsRev < this.incomingBuffer.postsRev) return;
                const totalPosts = Math.max(0, Math.floor(Number(packet.totalPosts) || 0));
                const totalChunks = Math.max(0, Math.floor(Number(packet.totalChunks) || 0));
                const totalCount = Math.max(totalPosts, Math.floor(Number(packet.totalCount) || 0));
                const query = typeof packet.query === 'string' ? packet.query : '';
                const isFavorites = Boolean(packet.isFavorites);
                this.incomingBuffer = {
                    postsRev,
                    totalPosts,
                    totalCount,
                    totalChunks,
                    receivedChunks: new Set<number>(),
                    query,
                    isFavorites,
                    posts: new Array<WatchPost | null>(totalPosts).fill(null),
                };
                this.state.query = query;
                this.state.isFavorites = isFavorites;
                this.state.totalCount = totalCount;
                this.state.postCount = totalPosts;
                if (totalPosts === 0 || totalChunks === 0) {
                    this.clearChunkRetryTimer();
                    this.viewerPosts = [];
                    this.callbacks.onPosts?.([], {
                        postsRev,
                        query,
                        isFavorites,
                        totalCount,
                        complete: true,
                    });
                } else {
                    this.clearChunkRetryTimer();
                    this.scheduleChunkRecovery(postsRev);
                }
                break;
            }
            case 'WATCH_POSTS_CHUNK': {
                const chunk = packet.chunk as WatchPostsChunk | undefined;
                if (!chunk || !this.incomingBuffer) return;
                if (chunk.postsRev !== this.incomingBuffer.postsRev) return;
                if (!Array.isArray(chunk.posts)) return;
                const buf = this.incomingBuffer;
                for (let i = 0; i < chunk.posts.length; i++) {
                    const targetIdx = chunk.offset + i;
                    if (targetIdx >= 0 && targetIdx < buf.posts.length) {
                        buf.posts[targetIdx] = chunk.posts[i];
                    }
                }
                buf.receivedChunks.add(chunk.chunkIndex);
                const complete = buf.receivedChunks.size >= buf.totalChunks;
                if (complete) {
                    this.clearChunkRetryTimer();
                    this.viewerPosts = buf.posts.filter((item): item is WatchPost => item !== null);
                    this.callbacks.onPosts?.(this.viewerPosts, {
                        postsRev: buf.postsRev,
                        query: buf.query,
                        isFavorites: buf.isFavorites,
                        totalCount: buf.totalCount,
                        complete: true,
                    });
                } else {
                    this.scheduleChunkRecovery(buf.postsRev);
                    const partial = buf.posts.filter((item): item is WatchPost => item !== null);
                    this.callbacks.onPosts?.(partial, {
                        postsRev: buf.postsRev,
                        query: buf.query,
                        isFavorites: buf.isFavorites,
                        totalCount: buf.totalCount,
                        complete: false,
                    });
                }
                break;
            }
            case 'WATCH_SCROLL': {
                const payload = packet.payload as {
                    rev?: number;
                    scrollRatio?: number;
                    scrollPostIndex?: number;
                    scrollOffsetRatio?: number;
                    scrollAnchorPostIndex?: number;
                    scrollAnchorProgress?: number;
                    scrollAnchorMode?: 'top' | 'center';
                } | undefined;
                if (!payload || typeof payload.rev !== 'number') return;
                if (!isFreshRevision(payload.rev, this.lastScrollRev)) return;
                this.lastScrollRev = payload.rev;
                const ratio = clampScrollRatio(Number(payload.scrollRatio));
                const postIndex = Math.max(0, Math.floor(Number(payload.scrollPostIndex) || 0));
                const offsetRatio = typeof payload.scrollOffsetRatio === 'number' && Number.isFinite(payload.scrollOffsetRatio)
                    ? payload.scrollOffsetRatio
                    : undefined;
                const anchorPostIndex = typeof payload.scrollAnchorPostIndex === 'number' && Number.isFinite(payload.scrollAnchorPostIndex)
                    ? Math.max(0, Math.floor(payload.scrollAnchorPostIndex))
                    : undefined;
                const anchorProgress = typeof payload.scrollAnchorProgress === 'number' && Number.isFinite(payload.scrollAnchorProgress)
                    ? Math.max(-3, Math.min(3, payload.scrollAnchorProgress))
                    : undefined;
                const anchorMode = payload.scrollAnchorMode === 'center' || payload.scrollAnchorMode === 'top'
                    ? payload.scrollAnchorMode
                    : undefined;
                this.state.scrollRatio = ratio;
                this.state.scrollPostIndex = postIndex;
                this.state.scrollOffsetRatio = offsetRatio;
                this.state.scrollAnchorPostIndex = anchorPostIndex;
                this.state.scrollAnchorProgress = anchorProgress;
                this.state.scrollAnchorMode = anchorMode;
                this.state.rev = Math.max(this.state.rev, payload.rev);
                this.callbacks.onScroll?.(ratio, postIndex, offsetRatio, anchorPostIndex, anchorProgress, anchorMode);
                break;
            }
            case 'WATCH_FULLSCREEN': {
                const payload = packet.payload as { rev?: number; fullscreen?: WatchFullscreenState } | undefined;
                if (!payload || !payload.fullscreen || typeof payload.rev !== 'number') return;
                if (!isFreshRevision(payload.rev, this.lastFullscreenRev)) return;
                this.lastFullscreenRev = payload.rev;
                this.state.fullscreen = { ...payload.fullscreen };
                if (!payload.fullscreen.open && typeof payload.fullscreen.scrollRatio === 'number') {
                    if (payload.rev >= this.lastScrollRev) {
                        this.lastScrollRev = payload.rev;
                        this.state.scrollRatio = clampScrollRatio(payload.fullscreen.scrollRatio);
                        this.state.scrollPostIndex = Math.max(0, Math.floor(payload.fullscreen.scrollPostIndex || 0));
                        if (typeof payload.fullscreen.scrollOffsetRatio === 'number') {
                            this.state.scrollOffsetRatio = payload.fullscreen.scrollOffsetRatio;
                        }
                        if (typeof payload.fullscreen.scrollAnchorPostIndex === 'number') {
                            this.state.scrollAnchorPostIndex = Math.max(0, Math.floor(payload.fullscreen.scrollAnchorPostIndex));
                        }
                        if (typeof payload.fullscreen.scrollAnchorProgress === 'number') {
                            this.state.scrollAnchorProgress = Math.max(-3, Math.min(3, payload.fullscreen.scrollAnchorProgress));
                        }
                        if (payload.fullscreen.scrollAnchorMode === 'center' || payload.fullscreen.scrollAnchorMode === 'top') {
                            this.state.scrollAnchorMode = payload.fullscreen.scrollAnchorMode;
                        }
                    }
                }
                this.state.rev = Math.max(this.state.rev, payload.rev);
                this.callbacks.onFullscreen?.(this.state.fullscreen);
                break;
            }
            case 'WATCH_VIDEO': {
                const payload = packet.payload as {
                    rev?: number;
                    postId?: string | number | null;
                    videoTime?: number;
                    videoPaused?: boolean;
                    updatedAt?: number;
                } | undefined;
                if (!payload || typeof payload.rev !== 'number') return;
                if (!isFreshRevision(payload.rev, this.lastVideoRev)) return;
                this.lastVideoRev = payload.rev;
                const videoTime = Number.isFinite(payload.videoTime) ? Math.max(0, Number(payload.videoTime)) : 0;
                const videoPaused = Boolean(payload.videoPaused);
                const postId = payload.postId ?? null;
                const updatedAt = Number.isFinite(payload.updatedAt) ? Number(payload.updatedAt) : Date.now();
                this.state.fullscreen = {
                    ...this.state.fullscreen,
                    postId,
                    videoTime,
                    videoPaused,
                    updatedAt,
                };
                this.state.rev = Math.max(this.state.rev, payload.rev);
                this.callbacks.onVideo?.({ postId, videoTime, videoPaused, updatedAt });
                break;
            }
            case 'WATCH_MEDIA': {
                const payload = packet.payload as Partial<WatchMediaPayload> | undefined;
                if (!payload || typeof payload.rev !== 'number' || payload.postId === undefined || payload.postId === null) {
                    return;
                }
                const key = String(payload.postId);
                const prevPostRev = this.lastMediaRevByPost.get(key) ?? 0;
                if (!isFreshRevision(payload.rev, prevPostRev)) return;
                this.lastMediaRevByPost.set(key, payload.rev);
                const normalized: WatchMediaPayload = {
                    rev: payload.rev,
                    postId: payload.postId,
                    mediaType: payload.mediaType === 'gif' ? 'gif' : 'video',
                    playing: Boolean(payload.playing),
                    currentTime: Number.isFinite(payload.currentTime) ? Math.max(0, Number(payload.currentTime)) : 0,
                    isFullscreen: Boolean(payload.isFullscreen),
                    updatedAt: Number.isFinite(payload.updatedAt) ? Number(payload.updatedAt) : Date.now(),
                };
                if (!this.state.mediaStates) this.state.mediaStates = {};
                if (normalized.isFullscreen) {
                    this.state.fullscreen = {
                        ...this.state.fullscreen,
                        postId: normalized.postId,
                        videoTime: normalized.currentTime,
                        videoPaused: !normalized.playing,
                        updatedAt: normalized.updatedAt,
                    };
                } else {
                    this.state.mediaStates[key] = normalized;
                }
                this.state.rev = Math.max(this.state.rev, payload.rev);
                this.callbacks.onMedia?.(normalized);
                break;
            }
            case 'WATCH_SAFE_SCREEN': {
                const payload = packet.payload as Partial<WatchSafeScreenPayload> | undefined;
                if (!payload || typeof payload.rev !== 'number') return;
                if (!isFreshRevision(payload.rev, this.lastSafeScreenRev)) return;
                const safeScreen = sanitizeWatchSafeScreen(payload.safeScreen);
                if (!safeScreen) return;
                this.lastSafeScreenRev = payload.rev;
                this.state.safeScreen = safeScreen;
                this.state.rev = Math.max(this.state.rev, payload.rev);
                this.callbacks.onSafeScreen?.({
                    rev: payload.rev,
                    safeScreen,
                });
                break;
            }
            case 'WATCH_INSPECTOR': {
                const payload = packet.payload as { rev?: number; inspectorIndex?: number | null } | undefined;
                if (!payload || typeof payload.rev !== 'number') return;
                if (!isFreshRevision(payload.rev, this.lastInspectorRev)) return;
                this.lastInspectorRev = payload.rev;
                const normalized = typeof payload.inspectorIndex === 'number' && Number.isInteger(payload.inspectorIndex) && payload.inspectorIndex >= 0
                    ? payload.inspectorIndex
                    : null;
                this.state.inspectorIndex = normalized;
                this.state.rev = Math.max(this.state.rev, payload.rev);
                this.callbacks.onInspector?.(normalized);
                break;
            }
            case 'WATCH_CHAT_MESSAGE': {
                const rawMsg = packet.chatMessage as Partial<WatchChatMessage> | undefined;
                if (!rawMsg || typeof rawMsg !== 'object') return;
                const id = typeof rawMsg.id === 'string' ? rawMsg.id : '';
                const text = sanitizeWatchChatText(rawMsg.text);
                if (!id || !text) return;
                const normalized: WatchChatMessage = {
                    id,
                    senderId: String(rawMsg.senderId || ''),
                    senderName: String(rawMsg.senderName || 'Участник').slice(0, 20),
                    isHost: Boolean(rawMsg.isHost),
                    text,
                    createdAt: Number.isFinite(rawMsg.createdAt) ? Number(rawMsg.createdAt) : Date.now(),
                };
                if (!this.appendChatMessage(normalized)) return;
                this.callbacks.onChatMessage?.(normalized, normalized.senderId === this.playerId);
                break;
            }
            default:
                break;
        }
    }
}
