import type { OnlineGameType } from './onlineGames';

const PENDING_JOIN_TTL_MS = 30_000;

export interface PendingRoomJoin {
    gameType: OnlineGameType;
    id: string;
    hasPassword: boolean;
}

let pendingJoin: (PendingRoomJoin & { expiresAt: number }) | null = null;

export function setPendingRoomJoin(intent: PendingRoomJoin, now = Date.now()): void {
    pendingJoin = { ...intent, expiresAt: now + PENDING_JOIN_TTL_MS };
}

export function consumePendingRoomJoin(
    gameType: OnlineGameType,
    now = Date.now(),
): PendingRoomJoin | null {
    if (!pendingJoin) return null;
    if (now >= pendingJoin.expiresAt) {
        pendingJoin = null;
        return null;
    }
    if (pendingJoin.gameType !== gameType) return null;

    const intent = {
        gameType: pendingJoin.gameType,
        id: pendingJoin.id,
        hasPassword: pendingJoin.hasPassword,
    };
    pendingJoin = null;
    return intent;
}

export function clearPendingRoomJoin(): void {
    pendingJoin = null;
}
