/**
 * Анонсирование комнат в общем каталоге и определение типа WebRTC-соединения (direct/relay).
 */
import { apiCredentials, apiFetch } from './backend';
import type { PeerDataConnection } from './multiplayerTypes';

const ROOM_ANNOUNCE_INTERVAL_MS = 30_000;

export interface RoomAnnouncePayload {
    roomId: string | null;
    hostId: string;
    hostName: string;
    gameType: string;
    mode: string;
    players: number;
    maxPlayers: number;
    hasPassword: boolean;
}

export class RoomAnnouncer {
    private _timer: ReturnType<typeof setInterval> | null = null;
    private _visibilityHandler: (() => void) | null = null;
    private _warningShown = false;

    start(
        shouldContinue: () => boolean,
        getPayload: () => RoomAnnouncePayload,
        onError: (message: string) => void
    ): void {
        this._clearListeners();
        this._warningShown = false;
        let sendInFlight = false;

        const send = async () => {
            if (!shouldContinue()) {
                this._clearListeners();
                return;
            }
            if (sendInFlight) return;
            sendInFlight = true;
            try {
                const announcePath = '/api/rooms/announce';
                const response = await apiFetch(announcePath, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: apiCredentials(announcePath),
                    body: JSON.stringify(getPayload()),
                });
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const result = (await response.json()) as { ok?: unknown };
                if (result.ok !== true) throw new Error('invalid_room_announce_response');
                this._warningShown = false;
            } catch (error) {
                this._reportError(error, onError);
            } finally {
                sendInFlight = false;
            }
        };

        void send();
        this._timer = setInterval(() => void send(), ROOM_ANNOUNCE_INTERVAL_MS);
        this._visibilityHandler = () => {
            if (document.visibilityState === 'visible') void send();
        };
        document.addEventListener('visibilitychange', this._visibilityHandler);
    }

    stop(
        roomId: string | null,
        isHost: boolean,
        hostId: string,
        onError: (message: string) => void
    ): void {
        this._clearListeners();
        if (!roomId || !isHost) return;
        try {
            const unannouncePath = '/api/rooms/unannounce';
            void apiFetch(unannouncePath, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: apiCredentials(unannouncePath),
                body: JSON.stringify({ roomId, hostId }),
            })
                .then((response) => {
                    if (!response.ok) throw new Error(`HTTP ${response.status}`);
                })
                .catch((error: unknown) => this._reportError(error, onError));
        } catch (error) {
            this._reportError(error, onError);
        }
    }

    private _clearListeners(): void {
        if (this._timer) {
            clearInterval(this._timer);
            this._timer = null;
        }
        if (this._visibilityHandler) {
            document.removeEventListener('visibilitychange', this._visibilityHandler);
            this._visibilityHandler = null;
        }
    }

    private _reportError(error: unknown, onError: (message: string) => void): void {
        if (this._warningShown) return;
        this._warningShown = true;
        const reason = error instanceof Error ? error.message : String(error);
        onError(`[Комнаты] Общий список недоступен: ${reason}`);
    }
}

interface CandidatePairReport {
    type?: string;
    nominated?: boolean;
    state?: string;
    localCandidateId?: string;
    remoteCandidateId?: string;
}

interface CandidateReport {
    id?: string;
    candidateType?: string;
}

export async function detectIceConnectionType(conn: PeerDataConnection): Promise<'relay' | 'direct' | null> {
    try {
        const pc = conn && conn.peerConnection;
        if (!pc || typeof pc.getStats !== 'function') return null;
        const stats = await pc.getStats();
        let pair: CandidatePairReport | null = null;
        stats.forEach((report: CandidatePairReport) => {
            if (report.type === 'candidate-pair' && (report.nominated || report.state === 'succeeded')) {
                pair = report;
            }
        });
        if (!pair) return null;
        const activePair = pair as CandidatePairReport;
        let local: CandidateReport | null = null;
        let remote: CandidateReport | null = null;
        stats.forEach((report: CandidateReport) => {
            if (report.id === activePair.localCandidateId) local = report;
            if (report.id === activePair.remoteCandidateId) remote = report;
        });
        const localCandidate = local as CandidateReport | null;
        const remoteCandidate = remote as CandidateReport | null;
        const viaRelay =
            (localCandidate && localCandidate.candidateType === 'relay') ||
            (remoteCandidate && remoteCandidate.candidateType === 'relay');
        return viaRelay ? 'relay' : 'direct';
    } catch {
        return null;
    }
}
