/**
 * Онлайн-режим "Больше / Меньше". Раунды host-авторитетные.
 */
import { BaseOnlineEngine } from '../../../shared/services/multiplayer';
import { t } from '../../../shared/i18n/i18n';
import { GuessGame, prettifyTag, postImageUrl, type GuessEntry } from './guessGame';
import { GuessOnlineUI } from './guessOnlineUI';
import { showConfirmModal } from '../../../modals/confirmModal';
import {
    ONLINE_SYNC_TEXT,
    formatIceFailureToast,
    formatOnlineRoomError,
    formatPlayerEventToast,
    formatRoomClosedToast,
} from '../gameShell';

export class GuessOnlineManager extends BaseOnlineEngine {
    pool: GuessGame;
    pendingAnswers: Record<string, 'more' | 'less'>;
    roundNum: number;
    inGame = false;
    _lastStartedRound: number;
    _lastRevealedRound: number;
    _lastMatchId = 0;
    _matchId = 0;
    _nextRoundTimer: ReturnType<typeof setTimeout> | null = null;
    _recentTags: string[] = [];
    _currentEntry: GuessEntry | null = null;
    _hiddenEntry: GuessEntry | null = null;

    constructor(options: { getGallery?: () => any } = {}) {
        super('guess');
        this.playerName =
            localStorage.getItem('r34_puzzle_nickname') || t('Игрок_') + Math.floor(Math.random() * 8999 + 1000);
        this.pool = new GuessGame({ getGallery: options.getGallery });
        this.pendingAnswers = {};
        this.roundNum = 0;
        this._lastStartedRound = 0;
        this._lastRevealedRound = 0;

        this.on('hostReceivedMessage', (senderId: string, packet: any) => this._onHostMessage(senderId, packet));
        this.on('clientReceivedMessage', (packet: any) => this._onClientMessage(packet));
        this.on('roomUpdate', () => GuessOnlineUI.onRoomUpdate(this));
        this.on('playerJoined', (player: any) => {
            GuessOnlineUI.onRoomUpdate(this);
            const toast = formatPlayerEventToast(player.name, 'joined', this.inGame);
            GuessOnlineUI.showToast(toast.message, toast.type, toast.iconName);
            this.addSyncLog(`Игрок ${player.name} вошел в лобби`);
        });
        this.on('playerLeft', (id: string, player: any) => {
            GuessOnlineUI.onRoomUpdate(this);
            if (player) {
                const toast = formatPlayerEventToast(player.name, 'left', this.inGame);
                GuessOnlineUI.showToast(toast.message, toast.type, toast.iconName);
                this.addSyncLog(`Игрок ${player.name} отключился`);
            }
            if (this.isHost && this.active && id) {
                delete this.pendingAnswers[id];
                void this._checkAllAnswered();
            }
        });
        this.on('dcClose', (closedId: string) => {
            if (!this.active) return;
            if (this.isHost) {
                const gone = this.roomData?.players?.[closedId] || null;
                if (!gone) return;
                delete this.roomData!.players[closedId];
                delete this.pendingAnswers[closedId];
                this.broadcastRoomData();
                GuessOnlineUI.onRoomUpdate(this);
                const toast = formatPlayerEventToast(gone.name, 'disconnected', this.inGame);
                GuessOnlineUI.showToast(toast.message, toast.type, toast.iconName);
                this.addSyncLog(`Игрок ${gone.name} отключился (соединение закрыто)`);
                void this._checkAllAnswered();
            } else {
                this._handleHostExit('disconnected');
            }
        });
        this.on('closed', () => {
            if (!this.active || this.isHost) return;
            this._handleHostExit('closed');
        });
        this.on('iceFailed', (info: Parameters<typeof formatIceFailureToast>[0]) => {
            if (!this.active || !info?.isHost) return;
            GuessOnlineUI.showToast(formatIceFailureToast(info), 'warning', 'warning');
        });
        this.on('error', (err: any) => {
            const msg = err
                ? formatOnlineRoomError(err, this.isHost ? 'create' : 'join')
                : 'Ошибка соединения';
            GuessOnlineUI.showToast(msg, 'danger');
        });
    }

    _clearNextRoundTimer(): void {
        if (this._nextRoundTimer !== null) {
            clearTimeout(this._nextRoundTimer);
            this._nextRoundTimer = null;
        }
    }

    _handleHostExit(kind: 'closed' | 'disconnected'): void {
        if (!this.active || this.isHost) return;
        const isClosed = kind === 'closed';
        this._clearNextRoundTimer();
        GuessOnlineUI._clearGameOverTimer();
        this.leaveRoom({ silent: true });
        GuessOnlineUI.renderLobbySetupUI(this);
        GuessOnlineUI.showToast(
            isClosed ? ONLINE_SYNC_TEXT.hostClosedToast : ONLINE_SYNC_TEXT.hostDisconnectedToast,
            'danger',
            'ban',
        );
        if (isClosed) {
            void showConfirmModal(ONLINE_SYNC_TEXT.hostClosedModalTitle, ONLINE_SYNC_TEXT.hostClosedModalBody, {
                hideCancel: true,
                confirmLabel: 'Понятно',
            });
        } else {
            this.addSyncLog('Соединение с хостом закрыто');
        }
    }

    setPlayerName(name: string): void {
        this.playerName = (name || '').trim() || 'Игрок';
        localStorage.setItem('r34_puzzle_nickname', this.playerName);
    }

    // @ts-expect-error Subclass overrides createRoom with targetScore signature
    async createRoom(targetScore: number, password = '') {
        const normalizedTarget = Math.max(1, Math.min(999, Math.round(Number(targetScore) || 5)));
        const roomData = {
            gameType: 'guess',
            status: 'waiting',
            targetScore: normalizedTarget,
            round: null,
        };
        const created = await super.createRoom(roomData, password);
        if (created && this.roomData?.players[this.playerId]) {
            this.roomData.players[this.playerId].score = 0;
            this.roomData.players[this.playerId].answered = false;
        }
        return created;
    }

    async joinRoomAs(code: string, password = '') {
        const data: any = await super.joinRoom(code, password);
        if (data && data.players && data.players[this.playerId]) {
            data.players[this.playerId].score = data.players[this.playerId].score || 0;
        }
        return data;
    }

    async hostStartGame(): Promise<void> {
        if (!this.isHost || !this.roomData) return;
        this._clearNextRoundTimer();
        Object.values(this.roomData.players).forEach((p: any) => {
            p.score = 0;
            p.answered = false;
            p.lastCorrect = null;
        });
        this._matchId++;
        this.roomData.matchId = this._matchId;
        this.roomData.status = 'playing';
        this.roomData.winnerId = null;
        this.roomData.winnerIds = [];
        this.roundNum = 0;
        this._recentTags = [];
        this._currentEntry = null;
        this._hiddenEntry = null;
        await this._hostNextRound();
    }

    _rememberRecentTag(tag: string): void {
        const clean = tag.trim().toLowerCase();
        if (!clean) return;
        this._recentTags = this._recentTags.filter((item) => item !== clean);
        this._recentTags.push(clean);
        if (this._recentTags.length > 16) this._recentTags.shift();
    }

    async _hostNextRound(): Promise<void> {
        if (!this.roomData) return;
        this._clearNextRoundTimer();
        const ok = await this.pool.ensurePool(6);
        if (!ok) {
            GuessOnlineUI.showToast('Не удалось найти достаточно персонажей', 'danger');
            return;
        }
        const prevHidden =
            this._hiddenEntry && this.pool.pool.some((e) => e.tag === this._hiddenEntry!.tag)
                ? this._hiddenEntry
                : null;
        const current = prevHidden || this.pool._pickRandom(null, this._recentTags);
        if (current) this._rememberRecentTag(current.tag);
        let hidden = this.pool._pickRandom(current, this._recentTags);
        if (!hidden) {
            await this.pool.ensurePool(this.pool.pool.length + 4);
            hidden = this.pool._pickRandom(current, this._recentTags);
        }
        if (!current || !hidden) {
            GuessOnlineUI.showToast('Не удалось подобрать пару персонажей', 'danger');
            return;
        }
        this._rememberRecentTag(hidden.tag);
        await Promise.all([this.pool.ensureArts(current), this.pool.ensureArts(hidden)]);
        this.pool.current = current;
        this.pool.hidden = hidden;
        this.pool.warmUp();
        this.roundNum++;
        this.pendingAnswers = {};
        Object.values(this.roomData.players).forEach((p: any) => {
            p.answered = false;
            p.lastCorrect = null;
        });

        this._currentEntry = current;
        this._hiddenEntry = hidden;

        const currentImgs = current.posts.map(postImageUrl).filter(Boolean);
        const hiddenImgs = hidden.posts.map(postImageUrl).filter(Boolean);
        this.roomData.round = {
            num: this.roundNum,
            current: {
                tag: current.tag,
                count: current.count,
                img: currentImgs[0] || '',
                imgs: currentImgs,
                copyrightTags: current.copyrightTags,
            },
            hidden: {
                tag: hidden.tag,
                img: hiddenImgs[0] || '',
                imgs: hiddenImgs,
                copyrightTags: hidden.copyrightTags,
            },
        };
        this.inGame = true;
        await this.broadcastRoomData();
        GuessOnlineUI.onRoundStart(this);
    }

    async _checkAllAnswered(): Promise<void> {
        if (!this.isHost || !this.roomData || !this.roomData.round) return;
        if (this.roomData.status !== 'playing') return;
        if (this.roomData.round.hidden?.count !== undefined) return;
        const allIds = Object.keys(this.roomData.players || {});
        if (!allIds.length) return;
        const allAnswered = allIds.every((id) => this.roomData!.players[id]?.answered);
        if (allAnswered) {
            await this._hostRevealRound();
        }
    }

    async hostRecordAnswer(playerId: string, direction: 'more' | 'less', roundNum?: number): Promise<void> {
        if (!this.isHost || !this.roomData || !this.roomData.round) return;
        if (this.roomData.status !== 'playing') return;
        if (this.roomData.round.hidden?.count !== undefined) return;
        if (direction !== 'more' && direction !== 'less') return;
        if (roundNum !== undefined && roundNum !== this.roomData.round.num) return;
        if (!this.roomData.players[playerId]) return;
        if (this.pendingAnswers[playerId]) return;
        this.pendingAnswers[playerId] = direction;
        this.roomData.players[playerId].answered = true;
        await this.broadcastRoomData();
        GuessOnlineUI.onRoomUpdate(this);
        await this._checkAllAnswered();
    }

    async _hostRevealRound(): Promise<void> {
        if (!this.roomData || !this.roomData.round || !this._hiddenEntry || !this._currentEntry) return;
        if (this.roomData.round.hidden?.count !== undefined) return;
        const hiddenCount = this._hiddenEntry.count;
        const currentCount = this._currentEntry.count;
        const targetScore = Number(this.roomData.targetScore) || 5;
        const revealedRound = this.roomData.round.num;
        const revealedMatchId = this.roomData.matchId;

        for (const [playerId, direction] of Object.entries(this.pendingAnswers)) {
            const correct = direction === 'more' ? hiddenCount >= currentCount : hiddenCount <= currentCount;
            const player = this.roomData.players[playerId];
            if (!player) continue;
            player.lastCorrect = correct;
            if (correct) {
                player.score = (player.score || 0) + 1;
            }
        }

        const qualified = Object.values(this.roomData.players)
            .filter((p) => (Number(p.score) || 0) >= targetScore)
            .sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0));
        const winnerIds = qualified.length
            ? qualified
                  .filter((p) => (Number(p.score) || 0) === (Number(qualified[0].score) || 0))
                  .map((p) => p.id)
            : [];

        this.roomData.round.hidden.count = hiddenCount;
        this.roomData.revealAt = Date.now();

        if (winnerIds.length > 0) {
            this.roomData.status = 'finished';
            this.roomData.winnerId = winnerIds[0];
            this.roomData.winnerIds = winnerIds;
            this.inGame = false;
        }

        await this.broadcastRoomData();
        GuessOnlineUI.onRoundReveal(this);

        if (winnerIds.length === 0) {
            this._clearNextRoundTimer();
            this._nextRoundTimer = setTimeout(() => {
                this._nextRoundTimer = null;
                if (
                    this.isHost &&
                    this.active &&
                    this.roomData?.status === 'playing' &&
                    this.roomData?.round?.num === revealedRound &&
                    this.roomData?.matchId === revealedMatchId
                ) {
                    void this._hostNextRound();
                }
            }, 2600);
        }
    }

    async submitAnswer(direction: 'more' | 'less'): Promise<void> {
        if (!this.roomData || !this.roomData.round || this.roomData.round.hidden?.count !== undefined) return;
        if (this.roomData.players[this.playerId]?.answered) return;
        if (this.isHost) {
            await this.hostRecordAnswer(this.playerId, direction, this.roomData.round.num);
        } else {
            this.sendToHost({ type: 'ANSWER', direction, roundNum: this.roomData.round.num });
            if (this.roomData.players[this.playerId]) {
                this.roomData.players[this.playerId].answered = true;
            }
            GuessOnlineUI.onRoomUpdate(this);
        }
    }

    _onHostMessage(senderId: string, packet: any): void {
        if (packet.type === 'ANSWER') {
            void this.hostRecordAnswer(senderId, packet.direction, packet.roundNum);
        }
    }

    _onClientMessage(packet: any): void {
        if (
            (packet.type === 'LEAVE' || packet.type === 'ROOM_CLOSED') &&
            this.roomData &&
            (packet.playerId === this.roomData.hostId || packet.type === 'ROOM_CLOSED')
        ) {
            this._handleHostExit('closed');
            return;
        }
        if (packet.type === 'LEAVE' && this.roomData?.players?.[packet.playerId]) {
            const oldPlayer = this.roomData.players[packet.playerId];
            const toast = formatPlayerEventToast(oldPlayer.name, 'left', this.inGame);
            GuessOnlineUI.showToast(toast.message, toast.type, toast.iconName);
            delete this.roomData.players[packet.playerId];
            GuessOnlineUI.onRoomUpdate(this);
            return;
        }
        if (packet.type !== 'ROOM_DATA' || !packet.roomData) return;
        const round = this.roomData?.round;
        if (!round) {
            this.inGame = false;
            return;
        }
        const incomingMatchId = packet.roomData.matchId;
        if (incomingMatchId !== undefined && incomingMatchId !== this._lastMatchId) {
            this._lastMatchId = incomingMatchId;
            this._lastStartedRound = 0;
            this._lastRevealedRound = 0;
        } else if (round.num < this._lastStartedRound) {
            this._lastStartedRound = 0;
            this._lastRevealedRound = 0;
        }
        const isRevealed = round.hidden && round.hidden.count !== undefined;
        if (isRevealed) {
            if (this.roomData?.status === 'finished') this.inGame = false;
            if (this._lastRevealedRound !== round.num) {
                this._lastRevealedRound = round.num;
                GuessOnlineUI.onRoundReveal(this);
            }
        } else if (this._lastStartedRound !== round.num) {
            this.inGame = true;
            this._lastStartedRound = round.num;
            GuessOnlineUI.onRoundStart(this);
        } else {
            GuessOnlineUI.onRoomUpdate(this);
        }
    }

    leaveRoom(opts: { silent?: boolean } = {}) {
        const wasHost = this.isHost;
        const prevRoomId = this.roomId;

        this._clearNextRoundTimer();

        super.leaveRoom();
        this.inGame = false;
        this._lastStartedRound = 0;
        this._lastRevealedRound = 0;
        this._lastMatchId = 0;
        this._recentTags = [];

        if (!opts.silent && prevRoomId) {
            const toast = formatRoomClosedToast(prevRoomId, wasHost);
            GuessOnlineUI.showToast(toast.message, 'info', toast.iconName);
        }
    }
}

export { prettifyTag };
