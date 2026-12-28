/**
 * BaseOnlineEngine - Centralized P2P Multiplayer Engine
 * Uses PeerJS (public 0.peerjs.com or a user-configured self-hosted server) for
 * WebRTC signaling, and configurable ICE/STUN/TURN (STUN-only, custom coturn /
 * any TURN server, or an optional legacy relay preset).
 * Designed as a reusable base class for online games (Puzzle, Memory, Quiz, Arcade, etc.).
 */

import { t } from '../i18n/i18n';
import {
    buildIceServersFromConfig,
    buildPeerOptions,
    emitNetworkConfigChanged,
    getSignalingConfig,
    RELAY_KEY_STORAGE_KEY,
    saveTurnConfig,
} from '../config/networkConfig';
import {
    computeHostPeerId,
    generateRoomCode,
    loadPeerJs,
    type IceFailureInfo,
    type IceFailureReason,
    type ListenerFn,
    type OnlinePacket,
    type OnlinePlayer,
    type OnlineRoomData,
    type PeerDataConnection,
    type PeerInstance,
} from './multiplayerTypes';
import {
    RoomAnnouncer,
    classifyIceFailure,
    detectIceConnectionType,
    detectIceRelayCandidates,
    hasTurnIceServer,
    type RoomAnnouncePayload,
} from './multiplayerDiscovery';

export type {
    IceFailureInfo,
    IceFailureReason,
    OnlinePacket,
    OnlinePlayer,
    OnlineRoomData,
    PeerDataConnection,
    PeerInstance,
};

const MAX_PEER_MESSAGE_BYTES = 256 * 1024;
const HEARTBEAT_INTERVAL_MS = 5000;
const HEARTBEAT_TIMEOUT_MS = 15_000;
const CONN_OPEN_TIMEOUT_MS = 20_000;

export interface BaseOnlineEngineOptions {
    now?: () => number;
}

function incomingMessageBytes(data: unknown): number {
    try {
        const serialized = typeof data === 'string' ? data : JSON.stringify(data);
        return serialized === undefined ? MAX_PEER_MESSAGE_BYTES + 1 : new TextEncoder().encode(serialized).byteLength;
    } catch {
        return MAX_PEER_MESSAGE_BYTES + 1;
    }
}

function isOnlinePacket(value: unknown): value is OnlinePacket {
    return typeof value === 'object'
        && value !== null
        && !Array.isArray(value)
        && typeof (value as { type?: unknown }).type === 'string';
}

export class BaseOnlineEngine {
    gameType: string;
    playerId: string;
    playerName: string;
    _selfPeerJsId: string;
    roomId: string | null;
    isHost: boolean;
    active: boolean;
    gameMode: string;
    roomData: OnlineRoomData | null;
    roomPassword: string;
    peer: PeerInstance | null;
    connections: Array<{ playerId: string; conn: PeerDataConnection }>;
    hostConn: PeerDataConnection | null;
    roomHeartbeatTimer: ReturnType<typeof setInterval> | null;
    private _roomAnnouncer = new RoomAnnouncer();
    _abortPendingPeer: (() => void) | null = null;
    connectionType: string | null = null;
    connectionTypesByPlayer = new Map<string, 'direct' | 'relay'>();
    syncLogs: string[];
    processedPacketIds: Set<string>;
    iceServers: RTCIceServer[];
    listeners: Record<string, ListenerFn[]>;
    syncLogElementId: string;
    _networkConfigHandler: (() => void) | null = null;
    private readonly _now: () => number;
    private _lastHostHeartbeatAt = 0;
    private readonly _lastHeartbeatAtByPlayer = new Map<string, number>();
    private readonly _heartbeatCapablePlayerIds = new Set<string>();
    private readonly _iceStateListeners = new Map<
        PeerDataConnection,
        { peerConnection: RTCPeerConnection; handler: () => void }
    >();
    private readonly _connectionDetectTimers = new Map<PeerDataConnection, ReturnType<typeof setTimeout>>();

    constructor(gameType = 'generic', options: BaseOnlineEngineOptions = {}) {
        this.gameType = gameType;
        this._now = options.now || Date.now;
        this.syncLogElementId = `${gameType}-sync-logs`;

        // Player credentials
        this.playerId = 'pl_' + Math.random().toString(36).substring(2, 9);
        this.playerName = localStorage.getItem('r34_puzzle_nickname') || t('Игрок_') + Math.floor(1000 + Math.random() * 9000);
        // Собственный адрес на брокере PeerJS — отдельный от playerId и
        // намеренно длинный/случайный, чтобы избежать коллизий в общем
        // публичном пространстве ID (в отличие от playerId у хоста, который
        // должен быть ПРЕДСКАЗУЕМЫМ — см. _computeHostPeerId).
        this._selfPeerJsId = 'r34p' + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);

        this.roomId = null;
        this.isHost = false;
        this.active = false;
        this.gameMode = 'race';
        this.roomData = null;
        this.roomPassword = '';

        // PeerJS
        this.peer = null;
        this.connections = []; // Host: [{ playerId, conn }]
        this.hostConn = null;  // Client: DataConnection to Host

        this.roomHeartbeatTimer = null;
        this.syncLogs = [];
        this.processedPacketIds = new Set();

        this.listeners = {
            message: [],               // (packet) => {}
            roomUpdate: [],            // (roomData) => {}
            playerJoined: [],          // (player) => {}
            playerLeft: [],            // (playerId) => {}
            dcOpen: [],                // (peerId) => {}
            dcClose: [],               // (peerId) => {}
            closed: [],                // (reason) => {}
            error: [],                 // (err) => {}
            hostReceivedMessage: [],   // (senderId, packet) => {}
            clientReceivedMessage: [], // (packet) => {}
            syncLog: [],               // (msg) => {}
            quality: [],               // (type) => {}
            joinRejected: [],          // (reason) => {}
            iceFailed: []              // (info: IceFailureInfo) => {}
        };

        // Load active ICE/STUN/TURN configuration (STUN-only, custom TURN/coturn, or optional preset).
        this.iceServers = buildIceServersFromConfig();

        if (typeof window !== 'undefined') {
            this._networkConfigHandler = () => {
                this.iceServers = buildIceServersFromConfig();
            };
            window.addEventListener('r34:network-config-changed', this._networkConfigHandler);
        }
    }

    destroy(): void {
        if (this._networkConfigHandler && typeof window !== 'undefined') {
            window.removeEventListener('r34:network-config-changed', this._networkConfigHandler);
            this._networkConfigHandler = null;
        }
        this.leaveRoom();
    }

    // --- NICKNAME MANAGEMENT ---
    setPlayerName(name: string): void {
        if (!name) return;
        this.playerName = name.trim();
        localStorage.setItem('r34_puzzle_nickname', this.playerName);
    }

    // --- ICE & TURN SETUP ---
    refreshNetworkConfig(): void {
        this.iceServers = buildIceServersFromConfig();
    }

    setupRelayPresetIce(key: string): void {
        if (!key || typeof key !== 'string') return;
        const cleanKey = key.trim();
        const dotIdx = cleanKey.indexOf('.');
        if (dotIdx === -1) {
            this.addSyncLog('[TURN Preset] Неверный формат ключа — нужно "username.credential"');
            return;
        }
        localStorage.setItem(RELAY_KEY_STORAGE_KEY, cleanKey);
        saveTurnConfig({
            provider: 'metered',
            urls: '',
            username: '',
            credential: '',
        });
        emitNetworkConfigChanged();
        this.iceServers = buildIceServersFromConfig();
    }

    // --- ROOM CODE GENERATOR ---
    generateRoomCode(): string {
        return generateRoomCode();
    }

    // --- EVENT EMITTER API ---
    on(event: string, cb: ListenerFn): void {
        if (this.listeners[event]) {
            this.listeners[event].push(cb);
        }
    }

    off(event: string, cb: ListenerFn): void {
        if (this.listeners[event]) {
            this.listeners[event] = this.listeners[event].filter(x => x !== cb);
        }
    }

    emit(event: string, ...args: any[]): void {
        if (this.listeners[event]) {
            this.listeners[event].forEach(cb => {
                try { cb(...args); } catch (e) { console.error(`[BaseOnlineEngine] Error in '${event}' listener:`, e); }
            });
        }
    }

    // --- LOGGING ---
    addSyncLog(msg: string): void {
        const timestamp = new Date().toLocaleTimeString();
        this.syncLogs.push(`[${timestamp}] ${t(msg)}`);
        if (this.syncLogs.length > 200) {
            this.syncLogs.splice(0, this.syncLogs.length - 200);
        }
        console.log(`[BaseOnlineEngine] ${msg}`);
        const logContainer =
            document.getElementById(this.syncLogElementId) ||
            document.getElementById('puzzle-sync-logs');
        if (logContainer) {
            logContainer.textContent = this.syncLogs.slice(-6).join('\n');
            logContainer.scrollTop = logContainer.scrollHeight;
        }
        this.emit('syncLog', msg);
    }

    // --- HOST PEER ID DERIVATION ---
    async _computeHostPeerId(roomCode: string, password?: string): Promise<string> {
        return computeHostPeerId(this.gameType, roomCode, password);
    }

    _openPeer(desiredId?: string, timeoutMs = 15000): Promise<PeerInstance> {
        return loadPeerJs().then(() => new Promise<PeerInstance>((resolve, reject) => {
            if (!window.Peer) {
                reject(new Error('peer_not_loaded'));
                return;
            }
            this.iceServers = buildIceServersFromConfig();
            const sig = getSignalingConfig();
            if (sig.enabled && sig.host) {
                this.addSyncLog(`[PeerJS] Сигналинг: ${sig.secure ? 'wss' : 'ws'}://${sig.host}${sig.port ? ':' + sig.port : ''}${sig.path}`);
            }
            const peer = new window.Peer(desiredId || this._selfPeerJsId, buildPeerOptions(this.iceServers));
            let settled = false;
            let timer: ReturnType<typeof setTimeout> | null = null;
            const cleanup = () => {
                if (timer) { clearTimeout(timer); timer = null; }
                peer.off('open', onOpen);
                peer.off('error', onError);
                peer.off('close', onClose);
                peer.off('disconnected', onDisconnected);
                if (this._abortPendingPeer === abortFn) {
                    this._abortPendingPeer = null;
                }
            };
            const fail = (err: unknown, destroyPeer = true) => {
                if (settled) return;
                settled = true;
                cleanup();
                if (destroyPeer) {
                    try { peer.destroy(); } catch (_e) {}
                }
                reject(err instanceof Error ? err : new Error(String(err || 'peer_error')));
            };
            const onOpen = () => {
                if (settled) return;
                settled = true;
                cleanup();
                resolve(peer);
            };
            const onError = (err: unknown) => fail(err);
            const onClose = () => fail(new Error('peer_connection_closed'), false);
            const onDisconnected = () => {
                if (!peer.open) fail(new Error('peer_disconnected'));
            };
            const abortFn = () => fail(new Error('peer_aborted'));
            this._abortPendingPeer = abortFn;

            timer = setTimeout(() => fail(new Error('peer_broker_timeout')), timeoutMs);
            peer.on('open', onOpen);
            peer.on('error', onError);
            peer.on('close', onClose);
            peer.on('disconnected', onDisconnected);
        }));
    }

    // --- ПУБЛИЧНЫЙ СПРАВОЧНИК КОМНАТ ---
    _roomAnnouncePayload(): RoomAnnouncePayload {
        const players = this.roomData && this.roomData.players
            ? Object.keys(this.roomData.players).length
            : 1;
        return {
            roomId: this.roomId,
            hostId: this.playerId,
            hostName: this.playerName,
            gameType: this.gameType || 'generic',
            mode: (this.roomData && this.roomData.mode) || '',
            players,
            maxPlayers: (this.roomData && this.roomData.maxPlayers) || 8,
            hasPassword: !!this.roomPassword
        };
    }

    startRoomAnnounce(): void {
        this._roomAnnouncer.start(
            () => this.active && this.isHost && !!this.roomId,
            () => this._roomAnnouncePayload(),
            (msg) => this.addSyncLog(msg)
        );
    }

    stopRoomAnnounce(): void {
        this._roomAnnouncer.stop(
            this.roomId,
            this.isHost,
            this.playerId,
            (msg) => this.addSyncLog(msg)
        );
    }

    // --- ROOM CREATION & JOINING ---
    async createRoom(customInitialData: Record<string, any> = {}, password = '', fixedCode: string | null = null): Promise<OnlineRoomData | null> {
        this.roomId = fixedCode ? String(fixedCode).trim().toUpperCase() : this.generateRoomCode();
        this.isHost = true;
        this.active = true;
        this.roomPassword = (password || '').trim();

        this.roomData = {
            id: this.roomId,
            hostId: this.playerId,
            gameType: this.gameType,
            status: 'waiting',
            players: {
                [this.playerId]: {
                    id: this.playerId,
                    name: this.playerName,
                    isHost: true,
                    ready: true,
                    joinedAt: new Date().toISOString()
                }
            },
            createdAt: new Date().toISOString(),
            ...customInitialData
        };

        try {
            const hostPeerId = await this._computeHostPeerId(this.roomId, this.roomPassword);
            const peer = await this._openPeer(hostPeerId);
            if (!this.active) {
                try { peer.destroy(); } catch (_e) {}
                return null;
            }
            this.peer = peer;
            this.peer.on('connection', (conn: PeerDataConnection) => this._handleIncomingConnection(conn));
            this.peer.on('error', (err: any) => this.addSyncLog(`[PeerJS] Ошибка: ${err.type || err.message}`));
            this.addSyncLog(`Создана комната ${this.roomId}. Режим хоста.`);

            this.startHeartbeat();
            this.startRoomAnnounce();

            return this.roomData;
        } catch (err: any) {
            const wasActive = this.active;
            this.active = false;
            this.isHost = false;
            this.roomId = null;
            this.roomData = null;
            if (this.peer) {
                try { this.peer.destroy(); } catch (_e) {}
                this.peer = null;
            }
            if (err && err.message === 'peer_aborted' && !wasActive) {
                return null;
            }
            this.emit('error', err);
            throw err;
        }
    }

    async joinRoom(code: string, password = ''): Promise<OnlineRoomData | null> {
        this.roomId = code.trim().toUpperCase();
        this.isHost = false;
        this.active = true;
        this.roomPassword = (password || '').trim();

        const myPlayerObj: OnlinePlayer = {
            id: this.playerId,
            name: this.playerName,
            isHost: false,
            ready: true,
            joinedAt: new Date().toISOString()
        };

        try {
            const hostPeerId = await this._computeHostPeerId(this.roomId, this.roomPassword);
            const peer = await this._openPeer();
            if (!this.active) {
                try { peer.destroy(); } catch (_e) {}
                return null;
            }
            this.peer = peer;
            this.peer.on('error', (err: any) => this.addSyncLog(`[PeerJS] Ошибка: ${err.type || err.message}`));
            this.addSyncLog(`Подключение к комнате ${this.roomId}...`);

            const clientHasTurn = hasTurnIceServer(this.iceServers);
            const conn = this.peer.connect(hostPeerId, { reliable: true, metadata: { hasTurn: clientHasTurn } });
            await this._waitForConnOpen(conn, CONN_OPEN_TIMEOUT_MS, peer);
            if (!this.active) {
                try { conn.close(); } catch (_e) {}
                return null;
            }
            this.hostConn = conn;
            this._wireDataConnection(conn);
            this.addSyncLog('Соединение с хостом установлено, отправляю запрос на вход...');

            const joinPacket = this._stampPacket({ type: 'JOIN', playerId: this.playerId, player: myPlayerObj });
            conn.send(JSON.stringify(joinPacket));

            await this._waitForRoomData(10000, conn, joinPacket);
            this._lastHostHeartbeatAt = this._now();
            this.startHeartbeat();

            return this.roomData;
        } catch (err: any) {
            const wasActive = this.active;
            this.active = false;
            this.roomId = null;
            this.roomData = null;
            if (this.peer) {
                try { this.peer.destroy(); } catch (_e) {}
                this.peer = null;
            }
            if (err && err.message === 'peer_aborted' && !wasActive) {
                return null;
            }
            this.emit('error', err);
            throw err;
        }
    }

    async _classifyIceFailure(conn: PeerDataConnection, isHost: boolean): Promise<IceFailureInfo> {
        const localHasTurn = hasTurnIceServer(this.iceServers);
        const relayStats = await detectIceRelayCandidates(conn);
        const metadataHasTurn = isHost && typeof conn.metadata?.hasTurn === 'boolean'
            ? conn.metadata.hasTurn
            : null;
        const remoteHasTurn = metadataHasTurn !== null ? metadataHasTurn : relayStats.remoteHasRelay;
        const hostHasTurn = isHost ? localHasTurn : remoteHasTurn;
        const clientHasTurn = isHost ? remoteHasTurn : localHasTurn;
        const reason = classifyIceFailure(localHasTurn, remoteHasTurn, isHost);
        return {
            reason,
            isHost,
            peerId: conn.peer,
            hostHasTurn,
            clientHasTurn,
        };
    }

    _formatIceFailureLog(info: IceFailureInfo): string {
        if (info.isHost) {
            if (info.reason === 'ice_failed_host_no_turn') {
                return '[ICE] Игрок не смог подключиться: у вас не включён TURN, а у игрока он включён.';
            }
            if (info.reason === 'ice_failed_client_no_turn') {
                return '[ICE] Игрок не смог подключиться: у него не включён TURN (у вас включён).';
            }
            if (info.reason === 'ice_failed_no_turn') {
                return '[ICE] Игрок не смог подключиться напрямую (ICE failed). Включите TURN в настройках сети.';
            }
            return '[ICE] Игрок не смог подключиться (ICE failed). Проверьте настройки TURN и сеть.';
        }
        if (info.reason === 'ice_failed_host_no_turn') {
            return '[ICE] Подключение прервано: у хоста не включён TURN, а у вас он включён.';
        }
        if (info.reason === 'ice_failed_client_no_turn') {
            return '[ICE] Подключение прервано: у вас не включён TURN, а у хоста он включён.';
        }
        if (info.reason === 'ice_failed_no_turn') {
            return '[ICE] Прямое соединение не удалось (ICE failed). Включите TURN в настройках сети.';
        }
        return '[ICE] Соединение через TURN не удалось (ICE failed). Проверьте настройки TURN и сеть.';
    }

    _waitForConnOpen(conn: PeerDataConnection, timeoutMs: number, peer?: PeerInstance): Promise<void> {
        return new Promise((resolve, reject) => {
            let settled = false;
            let iceFailedPending = false;
            const timer = setTimeout(() => {
                if (settled) return;
                settled = true;
                cleanup();
                try { conn.close(); } catch (_e) {}
                reject(new Error('room_not_responding'));
            }, timeoutMs);
            const failImmediately = (err: Error) => {
                if (settled) return;
                settled = true;
                cleanup();
                try { conn.close(); } catch (_e) {}
                reject(err);
            };
            const onOpen = () => {
                if (settled) return;
                settled = true;
                cleanup();
                resolve();
            };
            const onError = (err: unknown) => {
                if (settled) return;
                settled = true;
                cleanup();
                reject(err instanceof Error ? err : new Error('room_not_responding'));
            };
            const onClose = () => {
                if (settled) return;
                settled = true;
                cleanup();
                reject(new Error('room_not_responding'));
            };
            const onPeerError = (err: { type?: string } | null | undefined) => {
                if (err && err.type === 'peer-unavailable') {
                    failImmediately(new Error('peer_unavailable'));
                }
            };
            const handleIceFailed = () => {
                if (settled || iceFailedPending) return;
                iceFailedPending = true;
                clearTimeout(timer);
                void this._classifyIceFailure(conn, false).then((info) => {
                    if (settled) return;
                    this.addSyncLog(this._formatIceFailureLog(info));
                    this.emit('iceFailed', info);
                    failImmediately(new Error(info.reason));
                });
            };
            const onIceState = (state: unknown) => {
                if (state === 'failed') handleIceFailed();
            };
            const pc = conn.peerConnection;
            const onPcIceState = () => {
                if (pc && pc.iceConnectionState === 'failed') handleIceFailed();
            };
            const cleanup = () => {
                clearTimeout(timer);
                conn.off('open', onOpen);
                conn.off('error', onError);
                conn.off('close', onClose);
                conn.off('iceStateChanged', onIceState);
                if (pc && typeof pc.removeEventListener === 'function') {
                    pc.removeEventListener('iceconnectionstatechange', onPcIceState);
                }
                if (peer) peer.off('error', onPeerError);
            };
            conn.on('open', onOpen);
            conn.on('error', onError);
            conn.on('close', onClose);
            conn.on('iceStateChanged', onIceState);
            if (pc && typeof pc.addEventListener === 'function') {
                pc.addEventListener('iceconnectionstatechange', onPcIceState);
            }
            if (peer) peer.on('error', onPeerError);
        });
    }

    _waitForRoomData(timeoutMs: number, conn?: PeerDataConnection, joinPacket?: OnlinePacket): Promise<void> {
        if (this.roomData && this.roomData.hostId) return Promise.resolve();
        return new Promise((resolve, reject) => {
            const retryTimer = (conn && joinPacket) ? setInterval(() => {
                if (conn.open) {
                    try { conn.send(JSON.stringify(joinPacket)); } catch (_e) {}
                }
            }, 1500) : null;
            const cleanup = () => {
                if (retryTimer) clearInterval(retryTimer);
                clearTimeout(timer);
                this.off('roomUpdate', onUpdate);
                this.off('joinRejected', onRejected);
            };
            const timer = setTimeout(() => {
                cleanup();
                reject(new Error('room_not_responding'));
            }, timeoutMs);
            const onUpdate = () => {
                cleanup();
                resolve();
            };
            const onRejected = (reason: string) => {
                cleanup();
                reject(new Error(reason || 'room_full'));
            };
            this.on('roomUpdate', onUpdate);
            this.on('joinRejected', onRejected);
        });
    }

    async updateRoomData(updatedData: Record<string, any>): Promise<void> {
        if (!this.roomId) return;
        this.roomData = {
            ...(this.roomData as OnlineRoomData),
            ...updatedData
        };
        this.roomData._rev = (this.roomData._rev || 0) + 1;
        this.broadcast({ type: 'ROOM_DATA', roomData: this.roomData });
        this.emit('roomUpdate', this.roomData);
    }

    async broadcastRoomData(): Promise<void> {
        if (!this.roomId || !this.roomData) return;
        this.roomData._rev = (this.roomData._rev || 0) + 1;
        this.broadcast({ type: 'ROOM_DATA', roomData: this.roomData });
        this.emit('roomUpdate', this.roomData);
    }

    // --- INCOMING CONNECTIONS (HOST SIDE) ---
    _handleIncomingConnection(conn: PeerDataConnection): void {
        this.addSyncLog(`[PeerJS] Входящее соединение от ${conn.peer}...`);
        let iceReported = false;
        const pc = conn.peerConnection;
        const onHandshakeOpen = () => {
            cleanupHandshake();
            this.addSyncLog('[PeerJS] Соединение открыто, жду JOIN...');
        };
        const onHandshakeClose = () => {
            cleanupHandshake();
        };
        const handleIncomingIceFailed = () => {
            if (iceReported || conn.open) return;
            iceReported = true;
            cleanupHandshake();
            void this._classifyIceFailure(conn, true).then((info) => {
                this.addSyncLog(this._formatIceFailureLog(info));
                this.emit('iceFailed', info);
            });
        };
        const onIceState = (state: unknown) => {
            if (state === 'failed') handleIncomingIceFailed();
        };
        const onPcIceState = () => {
            if (pc && pc.iceConnectionState === 'failed') handleIncomingIceFailed();
        };
        const cleanupHandshake = () => {
            conn.off('open', onHandshakeOpen);
            conn.off('close', onHandshakeClose);
            conn.off('iceStateChanged', onIceState);
            if (pc && typeof pc.removeEventListener === 'function') {
                pc.removeEventListener('iceconnectionstatechange', onPcIceState);
            }
        };
        conn.on('open', onHandshakeOpen);
        conn.on('close', onHandshakeClose);
        conn.on('iceStateChanged', onIceState);
        if (pc && typeof pc.addEventListener === 'function') {
            pc.addEventListener('iceconnectionstatechange', onPcIceState);
        }
        this._wireDataConnection(conn);
    }

    _wireDataConnection(conn: PeerDataConnection): void {
        conn.on('data', (data: unknown) => {
            try {
                if (incomingMessageBytes(data) > MAX_PEER_MESSAGE_BYTES) return;
                const parsed: unknown = typeof data === 'string' ? JSON.parse(data) : data;
                if (!isOnlinePacket(parsed)) return;
                const packet = parsed;
                if (this.isHost && packet.type === 'JOIN' && this.roomData) {
                    const pid = packet.playerId || packet.senderId;
                    const maxPlayers = Number(this.roomData.maxPlayers) || 8;
                    const players = this.roomData.players || {};
                    const isExisting = !!(pid && players[pid]);
                    if (pid && !isExisting && Object.keys(players).length >= maxPlayers) {
                        const rejectPacket = this._stampPacket({ type: 'JOIN_REJECTED', reason: 'room_full' });
                        try { conn.send(JSON.stringify(rejectPacket)); } catch (_e) {}
                        setTimeout(() => {
                            try { conn.close(); } catch (_e) {}
                        }, 150);
                        return;
                    }
                }
                const senderId = this._registerConnectionForPacket(conn, packet);
                if (!senderId) return;
                this.handleIncomingPacket(packet, senderId);
            } catch (err) {
                console.error('[BaseOnlineEngine] Error parsing packet:', err);
            }
        });
        conn.on('close', () => {
            this._handleConnectionDisconnect(conn);
        });
        conn.on('error', (err: any) => {
            console.error('[BaseOnlineEngine] DataConnection error:', err);
        });
        conn.on('open', () => {
            this._monitorIceConnection(conn);
            const timer = setTimeout(() => {
                this._connectionDetectTimers.delete(conn);
                void this._detectConnectionType(conn);
            }, 1500);
            this._connectionDetectTimers.set(conn, timer);
        });
    }

    async _detectConnectionType(conn: PeerDataConnection): Promise<void> {
        const type = await detectIceConnectionType(conn);
        const playerId = this.connections.find(entry => entry.conn === conn)?.playerId
            || (conn === this.hostConn ? this.roomData?.hostId || conn.peer : null);
        if (type && playerId) this.connectionTypesByPlayer.set(playerId, type);
        if (type && type !== this.connectionType) {
            this.connectionType = type;
            const route = type === 'relay' ? t('через релей (TURN)') : t('напрямую (P2P)');
            this.addSyncLog(`${t('Соединение')}: ${route}`);
            this.emit('quality', type);
        }
    }

    _registerConnectionForPacket(conn: PeerDataConnection, packet: OnlinePacket): string | null {
        if (!this.isHost) {
            if (conn !== this.hostConn) return null;
            const hostId = this.roomData?.hostId || packet.roomData?.hostId;
            if (hostId && packet.senderId && packet.senderId !== hostId) return null;
            return hostId || packet.senderId || conn.peer;
        }
        const bound = this.connections.find(entry => entry.conn === conn);
        if (bound) {
            if (packet.senderId !== bound.playerId) return null;
            this._lastHeartbeatAtByPlayer.set(bound.playerId, this._now());
            return bound.playerId;
        }
        if (packet.type !== 'JOIN') return null;
        const pid = packet.playerId;
        if (!pid || packet.senderId !== pid || packet.player?.id !== pid) return null;
        const existingConnection = this.connections.find(entry => entry.playerId === pid);
        if (existingConnection) {
            this._clearConnectionResources(existingConnection.conn);
            this.connections = this.connections.filter(entry => entry !== existingConnection);
            try { existingConnection.conn.close(); } catch (_e) {}
        }
        this.connections.push({ playerId: pid, conn });
        this._lastHeartbeatAtByPlayer.set(pid, this._now());
        this._monitorIceConnection(conn);
        this.emit('dcOpen', pid);
        return pid;
    }

    // --- INCOMING PACKET ROUTING ---
    handleIncomingPacket(packet: OnlinePacket, _senderId?: string): void {
        if (!packet || typeof packet !== 'object') return;

        if (packet.senderId === this.playerId) return;

        if (packet.targetPlayerId && packet.targetPlayerId !== this.playerId) return;

        if (packet.type === 'PING') {
            if (!this.isHost) {
                this._lastHostHeartbeatAt = this._now();
                this.sendToHost({ type: 'PONG' });
            }
            return;
        }
        if (packet.type === 'PONG') {
            if (this.isHost && _senderId && this.connections.some(entry => entry.playerId === _senderId)) {
                this._heartbeatCapablePlayerIds.add(_senderId);
                this._lastHeartbeatAtByPlayer.set(_senderId, this._now());
            }
            return;
        }

        if (packet._msgId) {
            if (this.processedPacketIds.has(packet._msgId)) return;
            this.processedPacketIds.add(packet._msgId);
            if (this.processedPacketIds.size > 2000) {
                const first = this.processedPacketIds.values().next().value;
                if (first !== undefined) this.processedPacketIds.delete(first);
            }
        }

        if (packet.type === 'JOIN_REJECTED') {
            this.emit('joinRejected', packet.reason || 'room_full');
            return;
        }

        if (packet.type === 'ROOM_CLOSED') {
            this.emit('closed', packet.message || 'Комната закрыта организатором');
            return;
        }

        if (packet.type === 'ROOM_DATA') {
            if (packet.roomData) {
                const incomingRev = packet.roomData._rev;
                const currentRev = this.roomData && this.roomData._rev;
                const isStale = incomingRev !== undefined && currentRev != null && incomingRev <= currentRev;
                if (!isStale) {
                    const oldPlayers = this.roomData?.players || {};
                    const newPlayers = packet.roomData.players || {};
                    this.roomData = packet.roomData;
                    for (const id in newPlayers) {
                        if (id !== this.playerId && !oldPlayers[id]) {
                            this.emit('playerJoined', newPlayers[id]);
                        }
                    }
                    for (const id in oldPlayers) {
                        if (id !== this.playerId && !newPlayers[id]) {
                            this.emit('playerLeft', id, oldPlayers[id]);
                        }
                    }
                    this.emit('roomUpdate', this.roomData);
                }
            }
        }

        if (packet.type === 'JOIN') {
            if (this.isHost && packet.playerId !== _senderId) return;
            if (this.isHost && this.roomData && packet.playerId && packet.player) {
                if (!this.roomData.players) this.roomData.players = {};
                if (!this.roomData.players[packet.playerId]) {
                    this.roomData.players[packet.playerId] = packet.player;
                    this.emit('playerJoined', packet.player);
                }
                this.broadcastRoomData();
            }
        }

        if (packet.type === 'LEAVE') {
            if (this.isHost && packet.playerId !== _senderId) return;
            if (this.isHost && packet.playerId && this.roomData?.players?.[packet.playerId]) {
                const leavingPlayer = this.roomData.players[packet.playerId];
                delete this.roomData.players[packet.playerId];
                const entry = this.connections.find(c => c.playerId === packet.playerId);
                if (entry) {
                    this._clearConnectionResources(entry.conn);
                    try { entry.conn.close(); } catch (_e) {}
                    this.connections = this.connections.filter(c => c.playerId !== packet.playerId);
                }
                this._lastHeartbeatAtByPlayer.delete(packet.playerId);
                this._heartbeatCapablePlayerIds.delete(packet.playerId);
                this.emit('playerLeft', packet.playerId, leavingPlayer);
                this.broadcastRoomData();
            }
        }

        if (this.isHost) {
            this.emit('hostReceivedMessage', _senderId || '', packet);
        } else {
            this.emit('clientReceivedMessage', packet);
        }

        this.emit('message', packet);
    }

    _stampPacket(data: OnlinePacket): OnlinePacket {
        if (!data._msgId) {
            data._msgId = `${this.playerId}_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
        }
        data.senderId = this.playerId;
        data.senderName = this.playerName;
        return data;
    }

    // --- DATACHANNEL MESSAGING ---
    broadcast(packet: OnlinePacket | string): void {
        const dataObj: OnlinePacket = typeof packet === 'string' ? JSON.parse(packet) : packet;
        this._stampPacket(dataObj);
        const payload = JSON.stringify(dataObj);
        if (this.isHost) {
            this.connections.forEach(c => {
                if (c.conn && c.conn.open) {
                    try { c.conn.send(payload); } catch (_e) {}
                }
            });
        } else if (this.hostConn && this.hostConn.open) {
            try { this.hostConn.send(payload); } catch (_e) {}
        }
    }

    sendToHost(packet: OnlinePacket | string): void {
        const dataObj: OnlinePacket = typeof packet === 'string' ? JSON.parse(packet) : packet;
        this._stampPacket(dataObj);
        if (this.hostConn && this.hostConn.open) {
            try { this.hostConn.send(JSON.stringify(dataObj)); } catch (_e) {}
        }
    }

    sendToPlayer(targetId: string, packet: OnlinePacket | string): void {
        const dataObj: OnlinePacket = typeof packet === 'string' ? JSON.parse(packet) : packet;
        this._stampPacket(dataObj);
        const conn = this.connections.find(c => c.playerId === targetId);
        if (conn && conn.conn && conn.conn.open) {
            try { conn.conn.send(JSON.stringify(dataObj)); } catch (_e) {}
        }
    }

    // --- HEARTBEAT & CLEANUP ---
    startHeartbeat(): void {
        if (this.roomHeartbeatTimer) clearInterval(this.roomHeartbeatTimer);
        if (!this.isHost && !this._lastHostHeartbeatAt) this._lastHostHeartbeatAt = this._now();
        this.roomHeartbeatTimer = setInterval(() => {
            this._heartbeatTick();
        }, HEARTBEAT_INTERVAL_MS);
    }

    private _heartbeatTick(): void {
        if (!this.active) return;
        const now = this._now();
        if (this.isHost) {
            for (const entry of [...this.connections]) {
                const lastHeartbeat = this._lastHeartbeatAtByPlayer.get(entry.playerId) ?? now;
                const timedOut = this._heartbeatCapablePlayerIds.has(entry.playerId)
                    && now - lastHeartbeat >= HEARTBEAT_TIMEOUT_MS;
                if (!entry.conn.open || timedOut) {
                    this._handleConnectionDisconnect(entry.conn);
                    continue;
                }
                try { entry.conn.send(JSON.stringify({ type: 'PING' })); } catch (_e) {}
            }
            return;
        }
        if (this.hostConn && now - this._lastHostHeartbeatAt >= HEARTBEAT_TIMEOUT_MS) {
            this._handleConnectionDisconnect(this.hostConn);
        }
    }

    stopHeartbeat(): void {
        if (this.roomHeartbeatTimer) {
            clearInterval(this.roomHeartbeatTimer);
            this.roomHeartbeatTimer = null;
        }
        this._lastHeartbeatAtByPlayer.clear();
        this._heartbeatCapablePlayerIds.clear();
        this._lastHostHeartbeatAt = 0;
    }

    private _monitorIceConnection(conn: PeerDataConnection): void {
        const peerConnection = conn.peerConnection;
        if (!peerConnection || this._iceStateListeners.has(conn)) return;
        const handler = () => {
            const state = peerConnection.iceConnectionState;
            if (state === 'failed' || state === 'closed') this._handleConnectionDisconnect(conn);
        };
        peerConnection.addEventListener('iceconnectionstatechange', handler);
        this._iceStateListeners.set(conn, { peerConnection, handler });
        handler();
    }

    private _clearConnectionResources(conn: PeerDataConnection): void {
        const iceListener = this._iceStateListeners.get(conn);
        if (iceListener) {
            iceListener.peerConnection.removeEventListener('iceconnectionstatechange', iceListener.handler);
            this._iceStateListeners.delete(conn);
        }
        const detectTimer = this._connectionDetectTimers.get(conn);
        if (detectTimer) {
            clearTimeout(detectTimer);
            this._connectionDetectTimers.delete(conn);
        }
    }

    private _clearAllConnectionResources(): void {
        for (const conn of new Set([
            ...this.connections.map(entry => entry.conn),
            ...(this.hostConn ? [this.hostConn] : []),
            ...this._iceStateListeners.keys(),
            ...this._connectionDetectTimers.keys(),
        ])) {
            this._clearConnectionResources(conn);
        }
    }

    private _handleConnectionDisconnect(conn: PeerDataConnection): void {
        this._clearConnectionResources(conn);
        if (this.isHost) {
            const entry = this.connections.find(candidate => candidate.conn === conn);
            if (!entry) return;
            this.connections = this.connections.filter(candidate => candidate.conn !== conn);
            this._lastHeartbeatAtByPlayer.delete(entry.playerId);
            this._heartbeatCapablePlayerIds.delete(entry.playerId);
            this.connectionTypesByPlayer.delete(entry.playerId);
            this.addSyncLog(`[PeerJS] Соединение с ${entry.playerId} закрыто`);
            this.emit('dcClose', entry.playerId);
            const remainingPlayer = this.roomData?.players?.[entry.playerId];
            if (remainingPlayer && this.roomData?.players) {
                delete this.roomData.players[entry.playerId];
                this.emit('playerLeft', entry.playerId, remainingPlayer);
                void this.broadcastRoomData();
            }
            try { conn.close(); } catch (_e) {}
            return;
        }
        if (this.hostConn !== conn) return;
        this.hostConn = null;
        this.stopHeartbeat();
        const hostId = this.roomData?.hostId || conn.peer;
        this.connectionTypesByPlayer.delete(hostId);
        this.emit('dcClose', hostId);
    }

    leaveRoom(): void {
        this.active = false;
        if (typeof this._abortPendingPeer === 'function') {
            this._abortPendingPeer();
        }
        this.stopHeartbeat();
        this.stopRoomAnnounce();
        this._clearAllConnectionResources();
        if (!this.roomId && !this.peer) return;

        const targetConns = this.isHost
            ? this.connections.map(c => c.conn).filter(Boolean)
            : (this.hostConn ? [this.hostConn] : []);
        const leavePacket: OnlinePacket = this.isHost
            ? { type: 'ROOM_CLOSED', playerId: this.playerId, message: 'Комната закрыта организатором' }
            : { type: 'LEAVE', playerId: this.playerId };
        const leavePayload = JSON.stringify(this._stampPacket(leavePacket));
        const sendLeavePayload = () => {
            targetConns.forEach(conn => {
                if (conn.open) {
                    try { conn.send(leavePayload); } catch (_e) {}
                }
            });
        };
        sendLeavePayload();
        for (let i = 1; i < 3; i++) {
            setTimeout(sendLeavePayload, i * 120);
        }

        const peerToDestroy = this.peer;
        this.peer = null;
        setTimeout(() => {
            if (peerToDestroy) {
                try { peerToDestroy.destroy(); } catch (_e) {}
            }
        }, 600);

        this.connections = [];
        this.connectionTypesByPlayer.clear();
        this.hostConn = null;

        this.active = false;
        this.roomId = null;
        this.roomData = null;
        this.isHost = false;
        this.emit('closed', 'Вы вышли из комнаты');
    }
}
