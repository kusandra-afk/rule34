// ============================================================
// Puzzle Online Manager (Modularized with BaseOnlineEngine)
// ============================================================

import { BaseOnlineEngine } from '../../../shared/services/multiplayer';
import { t } from '../../../shared/i18n/i18n';
import { OnlineSync } from './onlineSync';
import { OnlineUI } from './onlineUI';
import { getLoadMorePostsForPuzzle } from '../../../shared/state/puzzleState';
import {
    filterEligiblePuzzlePosts,
    getPuzzleGalleryPosts,
    pickRandomPuzzlePost,
    recordRecentPuzzleId,
} from './puzzleGalleryPool';
import { hideGalleryForPuzzle } from './puzzleLoader';
import { saveRoomSession, loadRoomSession, clearRoomSession } from './session';
import { showConfirmModal } from '../../../modals/confirmModal';
import type { ToastType } from '../../../shared/utils/toast';
import {
    ONLINE_SYNC_TEXT,
    formatIceFailureToast,
    formatOnlineRoomError,
    formatPlayerEventToast,
    formatRoomClosedToast,
} from '../gameShell';

export class PuzzleOnlineManager extends BaseOnlineEngine {
    game: any;
    gameMode: 'race' | 'coop';
    inGame: boolean;
    skippedPuzzleIds: Set<any>;
    currentVote: any;
    _creatingRoom = false;
    _pendingCoopState: any[] | null = null;
    _coopStateTimer: ReturnType<typeof setInterval> | null = null;
    _lastEmoteAt = 0;

    constructor(puzzleGame: any) {
        super('puzzle');
        this.game = puzzleGame;
        this.playerName =
            localStorage.getItem('r34_puzzle_nickname') || t('Игрок_') + Math.floor(Math.random() * 8999 + 1000);
        this.gameMode = 'race';
        this.inGame = false;
        this.skippedPuzzleIds = new Set();
        this.currentVote = null;

        this.on('hostReceivedMessage', (clientPlayerId: string, packet: any) => {
            OnlineSync.handleHostReceivedMessage(this, clientPlayerId, packet);
        });

        this.on('clientReceivedMessage', (packet: any) => {
            OnlineSync.handleClientReceivedMessage(this, packet);
        });

        this.on('playerJoined', (player: any) => {
            if (this.isHost) return;
            const toast = formatPlayerEventToast(player.name, 'joined', this.inGame);
            this.showToast(toast.message, toast.type, toast.iconName);
        });
        this.on('playerLeft', (_id: string, player: any) => {
            if (this.isHost || !player) return;
            const toast = formatPlayerEventToast(player.name, 'left', this.inGame);
            this.showToast(toast.message, toast.type, toast.iconName);
        });

        this.on('dcClose', (closedId: string) => {
            if (!this.active) return;
            if (this.isHost) {
                const gone = this.roomData && this.roomData.players ? this.roomData.players[closedId] : null;
                if (!gone) return;
                delete this.roomData!.players[closedId];
                if (this.game && typeof this.game.clearRemoteDrag === 'function') {
                    this.game.clearRemoteDrag(closedId);
                }
                if (this.currentVote?.votes) {
                    delete this.currentVote.votes[closedId];
                    this.checkVoteResult();
                }
                this.broadcastRoomData();
                if (!this.inGame) this.updateLobbyPlayerList();
                else this.updateOnlineHUD();
                const toast = formatPlayerEventToast(gone.name, 'disconnected', this.inGame);
                this.showToast(toast.message, toast.type, toast.iconName);
                this.addSyncLog(`Игрок ${gone.name} отключился (соединение закрыто)`);
            } else {
                this.showToast(ONLINE_SYNC_TEXT.hostDisconnectedToast, 'danger', 'ban');
                this.addSyncLog('Соединение с хостом закрыто');
            }
        });
        this.on('iceFailed', (info: Parameters<typeof formatIceFailureToast>[0]) => {
            if (!this.active || !info?.isHost) return;
            this.showToast(formatIceFailureToast(info), 'warning', 'warning');
        });
    }

    setPlayerName(name: string) {
        this.playerName = (name || '').trim() || 'Игрок';
        localStorage.setItem('r34_puzzle_nickname', this.playerName);
    }

    showToast(msg: string, type: ToastType = 'info', iconName: string | null = null) {
        OnlineUI.showToast(msg, type, iconName);
    }

    renderLobbySetupUI() {
        OnlineUI.renderLobbySetupUI(this);
    }

    renderLobbyUI() {
        OnlineUI.renderLobbyUI(this);
    }

    renderSyncScreen(title: string, subtitle: string) {
        OnlineUI.renderSyncScreen(this, title, subtitle);
    }

    updateLobbyPlayerList() {
        OnlineUI.updateLobbyPlayerList(this);
    }

    updateLobbyPuzzleIdPill() {
        OnlineUI.updateLobbyPuzzleIdPill(this);
    }

    closeLobbyModal() {
        OnlineUI.closeLobbyModal();
    }

    renderOnlineHUD() {
        OnlineUI.renderOnlineHUD(this);
    }

    updateOnlineHUD() {
        OnlineUI.updateOnlineHUD(this);
    }

    renderLeaderboardModal(winData: any) {
        OnlineUI.renderLeaderboardModal(this, winData);
    }

    get gallery() {
        return this.game ? this.game.gallery : null;
    }

    // @ts-expect-error Subclass overrides createRoom with game-specific options signature
    async createRoom(options: { mode?: 'race' | 'coop'; targetPieces?: number; maxPlayers?: number; password?: string } = {}) {
        if (this._creatingRoom) return;
        this._creatingRoom = true;
        this.renderSyncScreen(ONLINE_SYNC_TEXT.createTitle, ONLINE_SYNC_TEXT.createSubtitle);

        try {
            this.gameMode = options.mode || 'race';
            let initialPost = this.game ? this.game.post : null;

            if (!initialPost) {
                if (this.gallery) {
                    let eligible = filterEligiblePuzzlePosts(getPuzzleGalleryPosts(this.gallery));
                    initialPost = await pickRandomPuzzlePost({
                        gallery: this.gallery,
                        fallbackEligible: eligible,
                    });
                    if (!initialPost) {
                        const loadMore = getLoadMorePostsForPuzzle();
                        if (typeof loadMore === 'function') {
                            await loadMore(true);
                            eligible = filterEligiblePuzzlePosts(getPuzzleGalleryPosts(this.gallery));
                            initialPost = await pickRandomPuzzlePost({
                                gallery: this.gallery,
                                fallbackEligible: eligible,
                            });
                        }
                    }
                    if (initialPost?.id) {
                        recordRecentPuzzleId(initialPost.id);
                    }
                }
            }

            let ratio = 1.0;
            if (initialPost && initialPost.width && initialPost.height && initialPost.width > 0 && initialPost.height > 0) {
                ratio = initialPost.width / initialPost.height;
            }
            const allowLong = localStorage.getItem('r34_puzzle_allow_long_images') === 'true';
            const initialAspectRatio = allowLong ? Math.max(0.05, Math.min(20.0, ratio)) : Math.max(0.4, Math.min(1.8, ratio));
            if (this.game) {
                if (!this.game.post && initialPost) this.game.post = initialPost;
                this.game.aspectRatio = initialAspectRatio;
            }

            const minimalPost = initialPost
                ? {
                      id: initialPost.id,
                      width: initialPost.width,
                      height: initialPost.height,
                      sample_url: initialPost.sample_url,
                      preview_url: initialPost.preview_url,
                      file_url: initialPost.file_url,
                  }
                : null;

            const postUrl = initialPost
                ? /\.gif(\?|$)/i.test(initialPost.file_url || '')
                    ? initialPost.file_url
                    : /\.gif(\?|$)/i.test(initialPost.sample_url || '')
                    ? initialPost.sample_url
                    : initialPost.sample_url || initialPost.preview_url || initialPost.file_url
                : '';

            const roomData = {
                mode: this.gameMode,
                targetPieces: options.targetPieces || 36,
                maxPlayers: options.maxPlayers || 8,
                post: minimalPost,
                postUrl,
                aspectRatio: initialAspectRatio,
                seamsSeed: Math.floor(Math.random() * 1000000000),
            };

            const success = await super.createRoom(roomData, options.password || '');
            if (success) {
                saveRoomSession({
                    roomId: this.roomId!,
                    playerId: this.playerId,
                    playerName: this.playerName,
                    isHost: true,
                    password: options.password || '',
                    roomSetup: roomData,
                });
                this.renderLobbyUI();
            } else if (success === null) {
                return;
            } else {
                this.showToast('Не удалось создать комнату. Попробуйте ещё раз.', 'danger');
                this.renderLobbySetupUI();
            }
        } catch (err: any) {
            console.error('[PuzzleOnline] Room creation failed:', err);
            this.showToast(formatOnlineRoomError(err, 'create'), 'danger');
            this.renderLobbySetupUI();
        } finally {
            this._creatingRoom = false;
        }
    }

    async joinRoom(code: string, password = '') {
        this.renderSyncScreen(ONLINE_SYNC_TEXT.joinTitle, ONLINE_SYNC_TEXT.joinSubtitle(code));
        try {
            const success = await super.joinRoom(code, password);
            if (success === null) {
                return null;
            } else if (!success) {
                this.showToast('Не удалось подключиться к комнате.', 'danger');
                this.renderLobbySetupUI();
                return null;
            } else {
                saveRoomSession({
                    roomId: this.roomId!,
                    playerId: this.playerId,
                    playerName: this.playerName,
                    isHost: false,
                    password: password || '',
                });
                return success;
            }
        } catch (err: any) {
            console.error('[PuzzleOnline] Room join failed:', err);
            this.showToast(formatOnlineRoomError(err, 'join'), 'danger');
            this.renderLobbySetupUI();
            return null;
        }
    }

    hostStartGame() {
        if (!this.isHost || !this.roomData) return;
        this.roomData.status = 'playing';
        this.currentVote = null;
        this.roomData._rev = (this.roomData._rev || 0) + 1;
        const startPacket = { type: 'START_GAME', roomData: this.roomData };
        this.broadcast(startPacket);
        this.startGameFromData(this.roomData);
    }

    hostReturnToLobby() {
        if (!this.isHost || !this.roomData) return;

        this.roomData.status = 'waiting';
        this.currentVote = null;
        if (this.roomData.players) {
            for (const id in this.roomData.players) {
                this.roomData.players[id].won = false;
                this.roomData.players[id].surrendered = false;
                this.roomData.players[id].progressPct = 0;
                this.roomData.players[id].moves = 0;
                this.roomData.players[id].ready = false;
            }
        }
        this.roomData.teamProgress = 0;
        this.roomData._rev = (this.roomData._rev || 0) + 1;

        this.broadcast({
            type: 'RETURN_TO_LOBBY',
            roomData: this.roomData,
        });

        this.handleReturnToLobby(this.roomData);
    }

    handleReturnToLobby(roomData: any) {
        this.roomData = roomData;
        this.inGame = false;
        this.closeLobbyModal();

        if (this.game && this.game.card) {
            this.game.card.style.display = 'none';
        }

        const hud = document.getElementById('puzzle-online-hud');
        if (hud) hud.remove();

        this.renderLobbyUI();
        this.showToast('Вы вернулись в лобби', 'info');
    }

    async startGameFromData(roomData: any, opts: { rejoin?: boolean } = {}) {
        this.inGame = true;
        this.closeLobbyModal();

        if (this.game) {
            this.game.isOnline = true;
            this.game.onlineManager = this;
            this.game.onlineMode = roomData.mode;
            this.game.targetPieces = roomData.targetPieces;

            if (!this.game.card) {
                hideGalleryForPuzzle(this.gallery);
                this.game.createUI();
            } else {
                this.game.card.style.display = '';
            }

            const post = roomData.post;
            const targetPieces = roomData.targetPieces;
            const seamsSeed = roomData.seamsSeed;

            if (!opts.rejoin || this.isHost) {
                if (this.game) this.game._pendingCoopSnapshot = null;
            }
            if (opts.rejoin && !this.isHost && roomData.mode === 'coop') {
                await this.waitForCoopState(3000);
                if (this._pendingCoopState && this.game) {
                    this.game._pendingCoopSnapshot = this._pendingCoopState;
                    this._pendingCoopState = null;
                }
            }

            this.showToast(
                `Игра началась! Режим: ${roomData.mode === 'race' ? 'Гонка на скорость' : 'Совместный сбор'}`,
                'success',
                'play'
            );
            this.game.seamsSeed = seamsSeed;

            if (post) {
                const preferredUrl = /\.gif(\?|$)/i.test(post.file_url || '')
                    ? post.file_url
                    : /\.gif(\?|$)/i.test(post.sample_url || '')
                    ? post.sample_url
                    : post.sample_url || post.file_url || post.preview_url || '';
                const isPostGif = /\.gif(\?|$)/i.test(preferredUrl);
                const effectiveUrl =
                    isPostGif && roomData.postUrl && !/\.gif(\?|$)/i.test(roomData.postUrl)
                        ? preferredUrl
                        : roomData.postUrl || preferredUrl;
                await this.game.loadPostAndStart(post, targetPieces, effectiveUrl);
            } else {
                this.game.initPuzzle();
            }

            this.renderOnlineHUD();

            if (!this.isHost && roomData.mode === 'coop') {
                this.requestCoopState();
            }
        }
    }

    waitForCoopState(timeoutMs = 3000): Promise<void> {
        return new Promise((resolve) => {
            if (!this.active || this._pendingCoopState) return resolve();
            const startedAt = performance.now();
            let lastRequest = 0;
            const tick = setInterval(() => {
                if (!this.active || this._pendingCoopState) {
                    clearInterval(tick);
                    resolve();
                    return;
                }
                if (performance.now() - startedAt >= timeoutMs) {
                    clearInterval(tick);
                    resolve();
                    return;
                }
                if (performance.now() - lastRequest > 900) {
                    lastRequest = performance.now();
                    this.sendToHost({ type: 'COOP_STATE_REQUEST' });
                }
            }, 120);
            this.sendToHost({ type: 'COOP_STATE_REQUEST' });
            lastRequest = performance.now();
        });
    }

    applyCoopStateIfReady(): boolean {
        if (!this._pendingCoopState) return false;
        const game = this.game;
        if (!game || !game.isPlaying || !game.tiles || !game.tiles.length) return false;
        if (game.status !== 'playing') return false;
        if (game.applyBoardSnapshot(this._pendingCoopState)) {
            this._pendingCoopState = null;
            if (this._coopStateTimer) {
                clearInterval(this._coopStateTimer);
                this._coopStateTimer = null;
            }
            this.showToast('Поле восстановлено', 'success', 'check');
            this.addSyncLog('Поле восстановлено по снимку хоста');
            return true;
        }
        return false;
    }

    requestCoopState() {
        if (this.isHost || !this.active) return;
        if (this.applyCoopStateIfReady()) return;
        if (this._coopStateTimer) clearInterval(this._coopStateTimer);
        let attempts = 0;
        const tick = () => {
            if (!this.active || this.isHost || this.applyCoopStateIfReady()) {
                if (this._coopStateTimer) {
                    clearInterval(this._coopStateTimer);
                    this._coopStateTimer = null;
                }
                return;
            }
            if (attempts++ >= 20) {
                if (this._coopStateTimer) {
                    clearInterval(this._coopStateTimer);
                    this._coopStateTimer = null;
                }
                return;
            }
            this.sendToHost({ type: 'COOP_STATE_REQUEST' });
        };
        this._coopStateTimer = setInterval(tick, 1200);
        tick();
    }

    hostRematch() {
        if (!this.isHost || !this.roomData) return;

        let nextPost: any = null;
        if (this.gallery) {
            const currentId = this.roomData.post ? this.roomData.post.id : null;
            const eligible = filterEligiblePuzzlePosts(getPuzzleGalleryPosts(this.gallery));
            const candidates = eligible.filter((p) => p && p.id !== currentId);
            if (candidates.length > 0) {
                const pick = candidates[Math.floor(Math.random() * candidates.length)];
                nextPost = {
                    id: pick.id,
                    width: pick.width,
                    height: pick.height,
                    sample_url: pick.sample_url,
                    preview_url: pick.preview_url,
                    file_url: pick.file_url,
                };
            }
        }

        if (nextPost) {
            this.roomData.post = nextPost;
            this.roomData.postUrl = /\.gif(\?|$)/i.test(nextPost.file_url || '')
                ? nextPost.file_url
                : /\.gif(\?|$)/i.test(nextPost.sample_url || '')
                ? nextPost.sample_url
                : nextPost.sample_url || nextPost.preview_url || nextPost.file_url || '';
            const ratio = nextPost.width && nextPost.height ? nextPost.width / nextPost.height : 1;
            this.roomData.aspectRatio = Math.max(0.4, Math.min(1.8, ratio));
            this.roomData.seamsSeed = Math.floor(Math.random() * 1000000000);
        }

        this.roomData.status = 'playing';
        this.currentVote = null;
        if (this.roomData.players) {
            for (const id in this.roomData.players) {
                Object.assign(this.roomData.players[id], {
                    won: false,
                    surrendered: false,
                    progressPct: 0,
                    moves: 0,
                    placedCount: 0,
                    ready: true,
                });
            }
        }
        this.roomData.teamProgress = 0;
        this.roomData._rev = (this.roomData._rev || 0) + 1;

        this.broadcast({ type: 'START_GAME', roomData: this.roomData });
        this.startGameFromData(this.roomData);
    }

    sendEmote(emoji: string) {
        if (!this.active || !emoji) return;
        if (Date.now() - (this._lastEmoteAt || 0) < 900) return;
        this._lastEmoteAt = Date.now();

        this.showEmote(emoji, this.playerName);
        if (this.isHost) {
            this.broadcast({ type: 'EMOTE', emoji, name: this.playerName, playerId: this.playerId });
        } else {
            this.broadcast({ type: 'EMOTE', emoji });
        }
    }

    showEmote(emoji: string, name?: string) {
        const allowed = ['👍', '👎', '👏', '😂', '🔥', '😮', '🙈'];
        const safe = allowed.includes(emoji) ? emoji : String(emoji || '').slice(0, 4);
        if (!safe) return;

        const el = document.createElement('div');
        el.className = 'pz-emote-float';
        el.textContent = safe;
        if (name) el.title = name;
        el.style.left = `${12 + Math.random() * 62}%`;
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 2400);
    }

    sendRaceProgress(placedCount: number, totalCount: number, moves: number, seconds: number) {
        if (!this.active) return;
        const progressPct = Math.min(100, Math.round((placedCount / totalCount) * 100));
        const packet = {
            type: 'RACE_PROGRESS',
            playerId: this.playerId,
            playerName: this.playerName,
            placedCount,
            totalCount,
            progressPct,
            moves,
            time: seconds,
        };
        if (this.roomData?.players[this.playerId]) {
            Object.assign(this.roomData.players[this.playerId], packet);
        }
        this.broadcast(packet);
        this.updateOnlineHUD();
    }

    sendCoopMove(
        srcTileId: any,
        leftPct: number,
        topPct: number,
        isTrayTarget: boolean,
        targetPos: any,
        groupTileIds: any[]
    ) {
        if (!this.active || this.gameMode !== 'coop') return;
        const packet = {
            type: 'COOP_MOVE',
            playerId: this.playerId,
            playerName: this.playerName,
            srcTileId,
            leftPct,
            topPct,
            isTrayTarget,
            targetPos,
            groupTileIds,
        };
        this.broadcast(packet);
    }

    sendCoopDrag(srcTileId: any, leftPct: number, topPct: number, groupTileIds: any[]) {
        if (!this.active || this.gameMode !== 'coop') return;
        const packet = {
            type: 'COOP_DRAG',
            playerId: this.playerId,
            srcTileId,
            leftPct,
            topPct,
            groupTileIds,
        };
        this.broadcast(packet);
    }

    sendWinEvent(seconds: number, moves: number, isSurrendered = false) {
        if (!this.active) return;
        const selfPlayer = this.roomData?.players?.[this.playerId];
        if (selfPlayer?.won) return;
        const packet = {
            type: 'PLAYER_WIN',
            playerId: this.playerId,
            winnerId: this.playerId,
            winnerName: this.playerName,
            time: seconds,
            moves,
            isSurrendered: !!isSurrendered,
        };
        if (selfPlayer) {
            selfPlayer.won = true;
            selfPlayer.surrendered = !!isSurrendered;
            selfPlayer.moves = moves;
            selfPlayer.time = seconds;
            if (!isSurrendered) selfPlayer.progressPct = 100;
        }
        if (this.roomData && (this.gameMode === 'coop' || !isSurrendered)) {
            this.roomData.status = 'finished';
        }
        this.broadcast(packet);
        this.handlePlayerWin(packet);
    }

    handlePlayerWin(packet: any) {
        const isSelf = packet.winnerId === this.playerId;

        if (this.gameMode === 'race') {
            if (isSelf) {
                if (packet.isSurrendered) {
                    this.showToast(`Вы сдались (использован автосбор)`, 'danger', 'flag');
                } else {
                    this.showToast(
                        `ПОБЕДА! Вы первым собрали пазл за ${this.game.formatTime(packet.time)}!`,
                        'success',
                        'trophy'
                    );
                }
            } else {
                if (packet.isSurrendered) {
                    this.showToast(`Игрок "${packet.winnerName}" сдался (автосбор)`, 'info', 'flag');
                } else {
                    this.showToast(`Игрок "${packet.winnerName}" первым собрал пазл!`, 'info', 'trophy');
                }
            }
        } else {
            this.showToast(`Пазл полностью собран всей командой!`, 'success', 'partyPopper');
        }

        this.renderLeaderboardModal(packet);
    }

    requestAction(actionType: 'RESTART' | 'SOLVE' | string) {
        if (!this.active) return;

        if (actionType === 'RESTART' && this.gameMode === 'race') {
            this.executeAction('RESTART');
            return;
        }

        const actionLabel = actionType === 'RESTART' ? 'перезапуск' : 'автосбор';
        this.addSyncLog(`Запрос на ${actionLabel}...`);
        this.showToast(`⌛ Запрос на ${actionLabel} отправлен команде...`, 'info');
        if (this.isHost) {
            OnlineSync.handleHostReceivedMessage(this, this.playerId, { type: 'ACTION_REQUEST', actionType });
        } else {
            this.broadcast({ type: 'ACTION_REQUEST', actionType });
        }
    }

    checkVoteResult() {
        if (!this.isHost || !this.currentVote || !this.roomData) return;
        const activePlayerIds = new Set(Object.keys(this.roomData.players || {}));
        const totalPlayers = activePlayerIds.size;
        if (!totalPlayers) {
            this.currentVote = null;
            return;
        }
        for (const voterId of Object.keys(this.currentVote.votes || {})) {
            if (!activePlayerIds.has(voterId)) {
                delete this.currentVote.votes[voterId];
            }
        }
        const votes = Object.values(this.currentVote.votes).filter((v) => v === true).length;

        if (votes >= totalPlayers) {
            this.broadcast({ type: 'EXECUTE_ACTION', actionType: this.currentVote.actionType });
            this.showToast(
                `Действие ${this.currentVote.actionType === 'RESTART' ? 'перезапуск' : 'автосбор'} одобрено всеми!`,
                'success',
                'check'
            );
            this.executeAction(this.currentVote.actionType);
            this.currentVote = null;
        } else if (Object.values(this.currentVote.votes).filter((v) => v === false).length > 0) {
            this.broadcast({ type: 'VOTING_REJECTED', actionType: this.currentVote.actionType });
            this.showToast('Голосование отклонено!', 'danger');
            this.currentVote = null;
        }
    }

    showVoteDialog(actionType: string, _requesterId: string, requesterName: string) {
        const actionName = actionType === 'RESTART' ? 'ПЕРЕЗАПУСТИТЬ' : 'АВТОМАТИЧЕСКИ СОБРАТЬ';
        const msg = `Игрок ${requesterName} хочет ${actionName} пазл. Вы согласны?`;

        showConfirmModal('Голосование', msg).then((confirmed) => {
            this.sendVote(actionType, confirmed);
        });
    }

    sendVote(actionType: string, confirmed: boolean) {
        if (this.isHost) {
            OnlineSync.handleHostReceivedMessage(this, this.playerId, {
                type: 'CAST_VOTE',
                actionType,
                vote: confirmed,
            });
        } else {
            this.broadcast({ type: 'CAST_VOTE', actionType, vote: confirmed });
        }
    }

    executeAction(actionType: string) {
        if (!this.game) return;
        if (actionType === 'RESTART') {
            this.game.initPuzzle();
        } else if (actionType === 'SOLVE') {
            this.game.autoSolve();
        }
    }

    async restoreSession(): Promise<boolean> {
        const session = loadRoomSession();
        if (!session) return false;

        this.playerId = session.playerId;
        if (session.playerName) this.setPlayerName(session.playerName);
        this.gameMode = (session.roomSetup && session.roomSetup.mode) || this.gameMode;

        if (session.isHost) {
            this.renderSyncScreen(
                'Восстанавливаем комнату...',
                `Комната ${session.roomId} переоткрывается с тем же кодом.`
            );
            try {
                await super.createRoom(session.roomSetup || {}, session.password || '', session.roomId);
                this.addSyncLog(`Комната ${session.roomId} восстановлена после перезагрузки.`);
                this.renderLobbyUI();
                return true;
            } catch (err) {
                console.error('[PuzzleOnline] Room restore failed:', err);
                clearRoomSession();
                this.showToast('Не удалось восстановить комнату — создайте новую.', 'danger');
                this.renderLobbySetupUI();
                return false;
            }
        }

        await this.joinRoom(session.roomId, session.password || '');
        return true;
    }

    leaveRoom(opts: { keepGame?: boolean } = {}) {
        const keepGame = !!opts.keepGame;
        clearRoomSession();
        if (this._coopStateTimer) {
            clearInterval(this._coopStateTimer);
            this._coopStateTimer = null;
        }
        this._pendingCoopState = null;
        const wasHost = this.isHost;
        const prevRoomId = this.roomId;

        super.leaveRoom();

        this.inGame = false;
        this.closeLobbyModal();

        const hud = document.getElementById('puzzle-online-hud');
        if (hud) hud.remove();

        if (this.game) {
            if (keepGame) {
                this.game.isOnline = false;
            } else {
                const gameRef = this.game;
                this.game.isOnline = false;
                this.game.onlineManager = null;
                this.game = null;

                gameRef.destroy();
            }
        }

        if (prevRoomId) {
            const toast = formatRoomClosedToast(prevRoomId, wasHost);
            this.showToast(toast.message, 'info', toast.iconName);
        }
    }
}
