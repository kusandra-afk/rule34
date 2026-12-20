/**
 * Онлайн-режим "Больше / Меньше". Раунды host-авторитетные.
 */
import { BaseOnlineEngine } from '../../../shared/services/multiplayer';
import { GuessGame, prettifyTag, postImageUrl, type GuessEntry } from './guessGame';
import { GuessOnlineUI } from './guessOnlineUI';
import { showConfirmModal } from '../../../modals/confirmModal';
import {
    ONLINE_SYNC_TEXT,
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
    _currentEntry: GuessEntry | null = null;
    _hiddenEntry: GuessEntry | null = null;

    constructor(options: { getGallery?: () => any } = {}) {
        super('guess');
        this.playerName =
            localStorage.getItem('r34_puzzle_nickname') || 'Игрок_' + Math.floor(Math.random() * 8999 + 1000);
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
        this.on('playerLeft', (_id: string, player: any) => {
            GuessOnlineUI.onRoomUpdate(this);
            if (player) {
                const toast = formatPlayerEventToast(player.name, 'left', this.inGame);
                GuessOnlineUI.showToast(toast.message, toast.type, toast.iconName);
                this.addSyncLog(`Игрок ${player.name} отключился`);
            }
        });
        this.on('dcClose', (closedId: string) => {
            if (!this.active) return;
            if (this.isHost) {
                const gone = this.roomData?.players?.[closedId] || null;
                if (!gone) return;
                delete this.roomData!.players[closedId];
                this.broadcastRoomData();
                GuessOnlineUI.onRoomUpdate(this);
                const toast = formatPlayerEventToast(gone.name, 'disconnected', this.inGame);
                GuessOnlineUI.showToast(toast.message, toast.type, toast.iconName);
                this.addSyncLog(`Игрок ${gone.name} отключился (соединение закрыто)`);
            } else {
                GuessOnlineUI.showToast(ONLINE_SYNC_TEXT.hostDisconnectedToast, 'danger', 'ban');
                this.addSyncLog('Соединение с хостом закрыто');
            }
        });
        this.on('error', (err: any) => GuessOnlineUI.showToast((err && err.message) || 'Ошибка соединения', 'danger'));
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
        Object.values(this.roomData.players).forEach((p: any) => {
            p.score = 0;
            p.answered = false;
            p.lastCorrect = null;
        });
        this.roomData.status = 'playing';
        this.roomData.winnerId = null;
        this.roundNum = 0;
        await this._hostNextRound();
    }

    async _hostNextRound(): Promise<void> {
        if (!this.roomData) return;
        const ok = await this.pool.ensurePool(6);
        if (!ok) {
            GuessOnlineUI.showToast('Не удалось найти достаточно персонажей', 'danger');
            return;
        }
        const current = this.pool._pickRandom(null);
        let hidden = this.pool._pickRandom(current);
        if (!hidden) {
            await this.pool.ensurePool(this.pool.pool.length + 4);
            hidden = this.pool._pickRandom(current);
        }
        if (!current || !hidden) {
            GuessOnlineUI.showToast('Не удалось подобрать пару персонажей', 'danger');
            return;
        }
        await Promise.all([this.pool.ensureArts(current), this.pool.ensureArts(hidden)]);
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

    async hostRecordAnswer(playerId: string, direction: 'more' | 'less'): Promise<void> {
        if (!this.isHost || !this.roomData || !this.roomData.round) return;
        if (this.pendingAnswers[playerId]) return;
        this.pendingAnswers[playerId] = direction;
        if (this.roomData.players[playerId]) {
            this.roomData.players[playerId].answered = true;
        }
        await this.broadcastRoomData();
        GuessOnlineUI.onRoomUpdate(this);

        const allIds = Object.keys(this.roomData.players);
        const allAnswered = allIds.every((id) => this.roomData!.players[id].answered);
        if (allAnswered) {
            await this._hostRevealRound();
        }
    }

    async _hostRevealRound(): Promise<void> {
        if (!this.roomData || !this._hiddenEntry || !this._currentEntry) return;
        const hiddenCount = this._hiddenEntry.count;
        const currentCount = this._currentEntry.count;
        let winnerId: string | null = null;

        for (const [playerId, direction] of Object.entries(this.pendingAnswers)) {
            const correct = direction === 'more' ? hiddenCount >= currentCount : hiddenCount <= currentCount;
            const player = this.roomData.players[playerId];
            if (!player) continue;
            player.lastCorrect = correct;
            if (correct) {
                player.score = (player.score || 0) + 1;
                if (player.score >= this.roomData.targetScore) winnerId = playerId;
            }
        }

        this.roomData.round.hidden.count = hiddenCount;
        this.roomData.revealAt = Date.now();

        if (winnerId) {
            this.roomData.status = 'finished';
            this.roomData.winnerId = winnerId;
            this.inGame = false;
        }

        await this.broadcastRoomData();
        GuessOnlineUI.onRoundReveal(this);

        if (!winnerId) {
            setTimeout(() => {
                if (this.isHost && this.active) this._hostNextRound();
            }, 2600);
        }
    }

    async submitAnswer(direction: 'more' | 'less'): Promise<void> {
        if (!this.roomData || this.roomData.round?.hidden?.count !== undefined) return;
        if (this.isHost) {
            await this.hostRecordAnswer(this.playerId, direction);
        } else {
            this.sendToHost({ type: 'ANSWER', direction });
            if (this.roomData.players[this.playerId]) {
                this.roomData.players[this.playerId].answered = true;
            }
            GuessOnlineUI.onRoomUpdate(this);
        }
    }

    _onHostMessage(senderId: string, packet: any): void {
        if (packet.type === 'ANSWER') {
            this.hostRecordAnswer(senderId, packet.direction);
        }
    }

    _onClientMessage(packet: any): void {
        if (
            (packet.type === 'LEAVE' || packet.type === 'ROOM_CLOSED') &&
            this.roomData &&
            (packet.playerId === this.roomData.hostId || packet.type === 'ROOM_CLOSED')
        ) {
            if (this.active) {
                GuessOnlineUI.showToast(ONLINE_SYNC_TEXT.hostClosedToast, 'danger', 'ban');
                showConfirmModal(ONLINE_SYNC_TEXT.hostClosedModalTitle, ONLINE_SYNC_TEXT.hostClosedModalBody, {
                    hideCancel: true,
                    confirmLabel: 'Понятно',
                }).then(() => {
                    this.leaveRoom({ silent: true });
                    GuessOnlineUI.renderLobbySetupUI(this);
                });
            }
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

        if (prevRoomId) {
            this.broadcast({ type: 'LEAVE', playerId: this.playerId });
        }

        super.leaveRoom();
        this.inGame = false;
        this._lastStartedRound = 0;
        this._lastRevealedRound = 0;

        if (!opts.silent && prevRoomId) {
            const toast = formatRoomClosedToast(prevRoomId, wasHost);
            GuessOnlineUI.showToast(toast.message, 'info', toast.iconName);
        }
    }
}

export { prettifyTag };
