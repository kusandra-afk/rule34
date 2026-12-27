/**
 * BaseOnlineEngine - Centralized P2P Multiplayer Engine
 * Uses PeerJS (public 0.peerjs.com or a user-configured self-hosted server) for
 * WebRTC signaling, and configurable ICE/STUN/TURN (STUN-only, custom coturn /
 * any TURN server, or an optional legacy relay preset).
 * Designed as a reusable base class for online games (Puzzle, Memory, Quiz, Arcade, etc.).
 */

import { t } from '../i18n/i18n';
import { apiFetch } from './backend';
import {
    buildIceServersFromConfig,
    buildPeerOptions,
    emitNetworkConfigChanged,
    getSignalingConfig,
    RELAY_KEY_STORAGE_KEY,
    saveTurnConfig,
} from '../config/networkConfig';

declare global {
    interface Window {
        Peer?: new (id?: string, options?: Record<string, any>) => PeerInstance;
    }
}

export interface PeerDataConnection {
    peer: string;
    open: boolean;
    peerConnection?: RTCPeerConnection;
    on: (event: string, cb: (...args: any[]) => void) => void;
    off: (event: string, cb: (...args: any[]) => void) => void;
    send: (data: any) => void;
    close: () => void;
}

export interface PeerInstance {
    open: boolean;
    on: (event: string, cb: (...args: any[]) => void) => void;
    off: (event: string, cb: (...args: any[]) => void) => void;
    connect: (peerId: string, options?: Record<string, any>) => PeerDataConnection;
    destroy: () => void;
}

export interface OnlinePlayer {
    id: string;
    name: string;
    isHost?: boolean;
    ready?: boolean;
    joinedAt?: string;
    [key: string]: any;
}

export interface OnlineRoomData {
    id: string;
    hostId: string;
    gameType: string;
    status: string;
    mode?: string;
    maxPlayers?: number;
    players: Record<string, OnlinePlayer>;
    createdAt: string;
    _rev?: number;
    [key: string]: any;
}

export interface OnlinePacket {
    type: string;
    _msgId?: string;
    senderId?: string;
    senderName?: string;
    targetPlayerId?: string;
    playerId?: string;
    player?: OnlinePlayer;
    roomData?: OnlineRoomData;
    message?: string;
    [key: string]: any;
}

type ListenerFn = (...args: any[]) => void;

const PEERJS_SCRIPT_URL = '/static/js/vendor/peerjs.min.js';
const ROOM_ANNOUNCE_INTERVAL_MS = 30_000;
let peerJsLoadPromise: Promise<void> | null = null;

function loadPeerJs(): Promise<void> {
    if (window.Peer) return Promise.resolve();
    if (peerJsLoadPromise) return peerJsLoadPromise;
    peerJsLoadPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = PEERJS_SCRIPT_URL;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('Не удалось загрузить библиотеку PeerJS'));
        document.head.appendChild(script);
    });
    return peerJsLoadPromise;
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
    _announceTimer: ReturnType<typeof setInterval> | null = null;
    _announceVisibilityHandler: (() => void) | null = null;
    _roomDirectoryWarningShown = false;
    _abortPendingPeer: (() => void) | null = null;
    connectionType: string | null = null;
    syncLogs: string[];
    processedPacketIds: Set<string>;
    iceServers: RTCIceServer[];
    listeners: Record<string, ListenerFn[]>;
    syncLogElementId: string;

    constructor(gameType = 'generic') {
        this.gameType = gameType;
        this.syncLogElementId = `${gameType}-sync-logs`;

        // Player credentials
        this.playerId = 'pl_' + Math.random().toString(36).substring(2, 9);
        this.playerName = localStorage.getItem('r34_puzzle_nickname') || 'Игрок_' + Math.floor(1000 + Math.random() * 9000);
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
            quality: []                // (type) => {}
        };

        // Load active ICE/STUN/TURN configuration (STUN-only, custom TURN/coturn, or optional preset).
        this.iceServers = buildIceServersFromConfig();

        if (typeof window !== 'undefined') {
            window.addEventListener('r34:network-config-changed', () => {
                this.iceServers = buildIceServersFromConfig();
            });
        }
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
        const chars = 'BCDFGHJKLMNPQRSTVWXYZ23456789';
        let code = '';
        for (let i = 0; i < 5; i++) {
            code += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return code;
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
        const raw = `r34_${this.gameType}_${roomCode}_${password || ''}`;
        try {
            if (window.crypto && window.crypto.subtle) {
                const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
                const hex = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
                return `r34h${hex.slice(0, 40)}`;
            }
        } catch (_e) {
            // crypto.subtle недоступен вне secure context — падаем на простой хэш.
        }
        let hash = 0;
        for (let i = 0; i < raw.length; i++) {
            hash = ((hash << 5) - hash + raw.charCodeAt(i)) | 0;
        }
        return `r34h${roomCode}${Math.abs(hash)}`;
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
    _roomAnnouncePayload() {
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
        if (this._announceTimer) {
            clearInterval(this._announceTimer);
            this._announceTimer = null;
        }
        if (this._announceVisibilityHandler) {
            document.removeEventListener('visibilitychange', this._announceVisibilityHandler);
            this._announceVisibilityHandler = null;
        }
        this._roomDirectoryWarningShown = false;
        let sendInFlight = false;
        const send = async () => {
            if (!this.active || !this.isHost || !this.roomId) {
                this.stopRoomAnnounce();
                return;
            }
            if (sendInFlight) return;
            sendInFlight = true;
            try {
                const response = await apiFetch('/api/rooms/announce', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'omit',
                    body: JSON.stringify(this._roomAnnouncePayload())
                });
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const result = await response.json() as { ok?: unknown };
                if (result.ok !== true) throw new Error('invalid_room_announce_response');
                this._roomDirectoryWarningShown = false;
            } catch (error) {
                this._reportRoomDirectoryError(error);
            } finally {
                sendInFlight = false;
            }
        };
        void send();
        this._announceTimer = setInterval(() => void send(), ROOM_ANNOUNCE_INTERVAL_MS);
        this._announceVisibilityHandler = () => {
            if (document.visibilityState === 'visible') void send();
        };
        document.addEventListener('visibilitychange', this._announceVisibilityHandler);
    }

    _reportRoomDirectoryError(error: unknown): void {
        if (this._roomDirectoryWarningShown) return;
        this._roomDirectoryWarningShown = true;
        const reason = error instanceof Error ? error.message : String(error);
        this.addSyncLog(`[Комнаты] Общий список недоступен: ${reason}`);
    }

    stopRoomAnnounce(): void {
        if (this._announceTimer) {
            clearInterval(this._announceTimer);
            this._announceTimer = null;
        }
        if (this._announceVisibilityHandler) {
            document.removeEventListener('visibilitychange', this._announceVisibilityHandler);
            this._announceVisibilityHandler = null;
        }
        if (!this.roomId || !this.isHost) return;
        try {
            void apiFetch('/api/rooms/unannounce', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'omit',
                body: JSON.stringify({ roomId: this.roomId, hostId: this.playerId })
            }).then((response) => {
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
            }).catch((error: unknown) => this._reportRoomDirectoryError(error));
        } catch (error) {
            this._reportRoomDirectoryError(error);
        }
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

            const conn = this.peer.connect(hostPeerId, { reliable: false });
            await this._waitForConnOpen(conn, 40000);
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

    _waitForConnOpen(conn: PeerDataConnection, timeoutMs: number): Promise<void> {
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                cleanup();
                try { conn.close(); } catch (_e) {}
                reject(new Error('room_not_responding'));
            }, timeoutMs);
            const onOpen = () => { cleanup(); resolve(); };
            const onError = (err: unknown) => { cleanup(); reject(err instanceof Error ? err : new Error('room_not_responding')); };
            const onClose = () => { cleanup(); reject(new Error('room_not_responding')); };
            const cleanup = () => {
                clearTimeout(timer);
                conn.off('open', onOpen);
                conn.off('error', onError);
                conn.off('close', onClose);
            };
            conn.on('open', onOpen);
            conn.on('error', onError);
            conn.on('close', onClose);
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
            };
            const timer = setTimeout(() => {
                cleanup();
                reject(new Error('room_not_responding'));
            }, timeoutMs);
            const onUpdate = () => {
                cleanup();
                resolve();
            };
            this.on('roomUpdate', onUpdate);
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
        conn.on('open', () => {
            this.addSyncLog('[PeerJS] Соединение открыто, жду JOIN...');
        });
        this._wireDataConnection(conn);
    }

    _wireDataConnection(conn: PeerDataConnection): void {
        conn.on('data', (data: any) => {
            try {
                const packet: OnlinePacket = typeof data === 'string' ? JSON.parse(data) : data;
                if (packet.type === 'PING') return;
                this._registerConnectionForPacket(conn, packet);
                this.handleIncomingPacket(packet, packet.senderId);
            } catch (err) {
                console.error('[BaseOnlineEngine] Error parsing packet:', err);
            }
        });
        conn.on('close', () => {
            const entry = this.connections.find(c => c.conn === conn);
            if (entry) {
                this.connections = this.connections.filter(c => c.conn !== conn);
                this.addSyncLog(`[PeerJS] Соединение с ${entry.playerId} закрыто`);
                this.emit('dcClose', entry.playerId);
            } else if (!this.isHost) {
                this.hostConn = null;
                this.emit('dcClose', conn.peer);
            }
        });
        conn.on('error', (err: any) => {
            console.error('[BaseOnlineEngine] DataConnection error:', err);
        });
        conn.on('open', () => {
            setTimeout(() => this._detectConnectionType(conn), 1500);
        });
    }

    async _detectConnectionType(conn: PeerDataConnection): Promise<void> {
        try {
            const pc = conn && conn.peerConnection;
            if (!pc || typeof pc.getStats !== 'function') return;
            const stats = await pc.getStats();
            let pair: any = null;
            stats.forEach((report: any) => {
                if (report.type === 'candidate-pair' && (report.nominated || report.state === 'succeeded')) {
                    pair = report;
                }
            });
            if (!pair) return;
            let local: any = null;
            let remote: any = null;
            stats.forEach((report: any) => {
                if (report.id === pair.localCandidateId) local = report;
                if (report.id === pair.remoteCandidateId) remote = report;
            });
            const viaRelay = (local && local.candidateType === 'relay') || (remote && remote.candidateType === 'relay');
            const type = viaRelay ? 'relay' : 'direct';
            if (type !== this.connectionType) {
                this.connectionType = type;
                this.addSyncLog(`Соединение: ${type === 'relay' ? 'через релей (TURN)' : 'напрямую (P2P)'}`);
                this.emit('quality', type);
            }
        } catch (_e) {}
    }

    _registerConnectionForPacket(conn: PeerDataConnection, packet: OnlinePacket): void {
        if (!this.isHost || !packet || !packet.playerId) return;
        const already = this.connections.find(c => c.playerId === packet.playerId);
        if (already) {
            already.conn = conn;
            return;
        }
        this.connections.push({ playerId: packet.playerId, conn });
        this.emit('dcOpen', packet.playerId);
    }

    // --- INCOMING PACKET ROUTING ---
    handleIncomingPacket(packet: OnlinePacket, _senderId?: string): void {
        if (!packet || typeof packet !== 'object') return;

        if (packet.senderId === this.playerId) return;

        if (packet.targetPlayerId && packet.targetPlayerId !== this.playerId) return;

        if (packet._msgId) {
            if (this.processedPacketIds.has(packet._msgId)) return;
            this.processedPacketIds.add(packet._msgId);
            if (this.processedPacketIds.size > 2000) {
                const first = this.processedPacketIds.values().next().value;
                if (first !== undefined) this.processedPacketIds.delete(first);
            }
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
            if (this.isHost && this.roomData && packet.playerId && packet.player) {
                if (!this.roomData.players) this.roomData.players = {};
                this.roomData.players[packet.playerId] = packet.player;
                this.emit('playerJoined', packet.player);
                this.broadcastRoomData();
            }
        }

        if (packet.type === 'LEAVE') {
            if (this.isHost && packet.playerId && this.roomData?.players?.[packet.playerId]) {
                const leavingPlayer = this.roomData.players[packet.playerId];
                delete this.roomData.players[packet.playerId];
                const entry = this.connections.find(c => c.playerId === packet.playerId);
                if (entry) {
                    try { entry.conn.close(); } catch (_e) {}
                    this.connections = this.connections.filter(c => c.playerId !== packet.playerId);
                }
                this.emit('playerLeft', packet.playerId, leavingPlayer);
                this.broadcastRoomData();
            }
        }

        if (this.isHost) {
            this.emit('hostReceivedMessage', packet.senderId, packet);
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
        this.roomHeartbeatTimer = setInterval(() => {
            if (this.isHost) {
                const ping = JSON.stringify({ type: 'PING' });
                this.connections.forEach(c => {
                    if (c.conn && c.conn.open) {
                        try { c.conn.send(ping); } catch (_e) {}
                    }
                });
            }
        }, 4000);
    }

    stopHeartbeat(): void {
        if (this.roomHeartbeatTimer) {
            clearInterval(this.roomHeartbeatTimer);
            this.roomHeartbeatTimer = null;
        }
    }

    leaveRoom(): void {
        this.active = false;
        if (typeof this._abortPendingPeer === 'function') {
            this._abortPendingPeer();
        }
        if (!this.roomId && !this.peer) return;

        const targetConns = this.isHost
            ? this.connections.map(c => c.conn).filter(Boolean)
            : (this.hostConn ? [this.hostConn] : []);
        const leavePayload = JSON.stringify(this._stampPacket({ type: 'LEAVE', playerId: this.playerId }));
        for (let i = 0; i < 3; i++) {
            setTimeout(() => {
                targetConns.forEach(conn => {
                    if (conn.open) {
                        try { conn.send(leavePayload); } catch (_e) {}
                    }
                });
            }, i * 120);
        }

        this.stopHeartbeat();
        this.stopRoomAnnounce();

        const peerToDestroy = this.peer;
        this.peer = null;
        setTimeout(() => {
            if (peerToDestroy) {
                try { peerToDestroy.destroy(); } catch (_e) {}
            }
        }, 600);

        this.connections = [];
        this.hostConn = null;

        this.active = false;
        this.roomId = null;
        this.roomData = null;
        this.isHost = false;
        this.emit('closed', 'Вы вышли из комнаты');
    }
}
