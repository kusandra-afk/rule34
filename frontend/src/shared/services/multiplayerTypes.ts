/**
 * Типы, загрузка PeerJS и генерация идентификаторов для BaseOnlineEngine.
 */

declare global {
    interface Window {
        Peer?: new (id?: string, options?: Record<string, any>) => PeerInstance;
    }
}

export type IceFailureReason =
    | 'ice_failed_host_no_turn'
    | 'ice_failed_client_no_turn'
    | 'ice_failed_no_turn'
    | 'ice_failed_with_turn';

export interface IceFailureInfo {
    reason: IceFailureReason;
    isHost: boolean;
    peerId: string;
    hostHasTurn: boolean;
    clientHasTurn: boolean;
}

export interface PeerDataConnection {
    peer: string;
    open: boolean;
    metadata?: Record<string, unknown>;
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

export type ListenerFn = (...args: any[]) => void;

const PEERJS_SCRIPT_URL = '/static/js/vendor/peerjs.min.js';
let peerJsLoadPromise: Promise<void> | null = null;

export function loadPeerJs(): Promise<void> {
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

export function generateRoomCode(): string {
    const chars = 'BCDFGHJKLMNPQRSTVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 5; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
}

export async function computeHostPeerId(gameType: string, roomCode: string, password?: string): Promise<string> {
    const raw = `r34_${gameType}_${roomCode}_${password || ''}`;
    try {
        if (window.crypto && window.crypto.subtle) {
            const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
            const hex = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
            return `r34h${hex.slice(0, 40)}`;
        }
    } catch {
        // crypto.subtle недоступен вне secure context — падаем на простой хэш.
    }
    let hash = 0;
    for (let i = 0; i < raw.length; i++) {
        hash = ((hash << 5) - hash + raw.charCodeAt(i)) | 0;
    }
    return `r34h${roomCode}${Math.abs(hash)}`;
}
