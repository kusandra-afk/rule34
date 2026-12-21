/**
 * Configurable WebRTC NAT traversal (STUN/TURN) and PeerJS signaling config.
 * Supports:
 *  - 'none'    : public/default STUN only (zero third-party accounts)
 *  - 'custom'  : any user-supplied STUN/TURN servers (self-hosted coturn, Cloudflare, Twilio, etc.)
 *  - 'metered' : optional legacy preset using a username.credential pair
 * Plus an optional self-hosted PeerJS signaling server (host/port/path/secure).
 */

export type TurnProvider = 'none' | 'metered' | 'custom';

export interface CustomTurnConfig {
    provider: TurnProvider;
    urls: string;
    username: string;
    credential: string;
    iceServers?: RTCIceServer[];
}

export type ParsedTurnJsonResult =
    | {
          ok: true;
          urls: string[];
          username: string;
          credential: string;
          iceServers: RTCIceServer[];
          hasMixedCredentials: boolean;
          ttlSeconds: number | null;
      }
    | {
          ok: false;
          error: string;
      };

export interface SignalingConfig {
    enabled: boolean;
    host: string;
    port: string;
    path: string;
    secure: boolean;
}

const DEFAULT_STUN_SERVERS: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
    { urls: 'stun:stun.services.mozilla.com' },
    { urls: 'stun:stun.sipgate.net:3478' },
];

const TURN_CONFIG_STORAGE_KEY = 'r34_turn_config';
const SIGNALING_CONFIG_STORAGE_KEY = 'r34_signaling_config';
export const RELAY_KEY_STORAGE_KEY = 'r34_relay_key';
export const NETWORK_CONFIG_CHANGED_EVENT = 'r34:network-config-changed';

export function emitNetworkConfigChanged(): void {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new Event(NETWORK_CONFIG_CHANGED_EVENT));
}

export function getSavedRelayKey(): string {
    try {
        return (
            localStorage.getItem(RELAY_KEY_STORAGE_KEY) ||
            localStorage.getItem('r34_metered_key') ||
            localStorage.getItem('gameMeteredKey') ||
            localStorage.getItem('hlMeteredKey') ||
            ''
        ).trim();
    } catch {
        return '';
    }
}

export function parseIceUrls(raw: string): string[] {
    if (!raw || typeof raw !== 'string') return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const part of raw.split(/[\n,;]+/)) {
        const cleaned = part.trim();
        if (!cleaned) continue;
        if (!/^(?:stuns?|turns?):/i.test(cleaned)) continue;
        if (!seen.has(cleaned)) {
            seen.add(cleaned);
            out.push(cleaned);
        }
    }
    return out;
}

export function hasInvalidIceUrl(raw: string): string | null {
    if (!raw || typeof raw !== 'string') return null;
    for (const part of raw.split(/[\n,;]+/)) {
        const cleaned = part.trim();
        if (!cleaned) continue;
        if (!/^(?:stuns?|turns?):/i.test(cleaned)) {
            return cleaned;
        }
    }
    return null;
}

export function looksLikeJsonInput(raw: string): boolean {
    if (!raw || typeof raw !== 'string') return false;
    let cleaned = raw.trim();
    if (cleaned.startsWith('```')) {
        cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').trim();
    }
    return (
        cleaned.startsWith('{') ||
        cleaned.startsWith('[') ||
        /^["']?iceServers["']?\s*:/i.test(cleaned)
    );
}

function sanitizeIceServerList(raw: unknown): RTCIceServer[] {
    if (!Array.isArray(raw)) return [];
    const out: RTCIceServer[] = [];
    for (const item of raw) {
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        const rawUrls = Array.isArray(rec.urls)
            ? rec.urls
            : typeof rec.urls === 'string'
              ? [rec.urls]
              : [];
        const validUrls = rawUrls
            .map((u) => (typeof u === 'string' ? u.trim() : ''))
            .filter((u) => /^(?:stuns?|turns?):/i.test(u));
        if (validUrls.length === 0) continue;
        const entry: RTCIceServer = {
            urls: validUrls.length === 1 ? validUrls[0] : validUrls,
        };
        if (typeof rec.username === 'string' && rec.username.trim()) {
            entry.username = rec.username.trim();
        }
        if (typeof rec.credential === 'string' && rec.credential.trim()) {
            entry.credential = rec.credential.trim();
        }
        out.push(entry);
    }
    return out;
}

export function parseTurnJsonInput(raw: string): ParsedTurnJsonResult {
    if (!raw || typeof raw !== 'string') {
        return {
            ok: false,
            error: 'JSON не распознан — проверьте, что скопирован весь блок от { до } или [ до ].',
        };
    }

    let cleaned = raw.trim();
    if (cleaned.endsWith(';')) {
        cleaned = cleaned.slice(0, -1).trim();
    }
    if (cleaned.startsWith('```')) {
        cleaned = cleaned
            .replace(/^```(?:json)?\s*/i, '')
            .replace(/\s*```$/i, '')
            .trim();
    }
    if (/^["']?iceServers["']?\s*:/i.test(cleaned)) {
        const normalizedKey = cleaned.replace(/^(?:["']?iceServers["']?)\s*:/i, '"iceServers":');
        cleaned = `{${normalizedKey.replace(/,\s*$/, '')}}`;
    }
    if (cleaned.endsWith(';')) {
        cleaned = cleaned.slice(0, -1).trim();
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(cleaned);
        if (typeof parsed === 'string') {
            parsed = JSON.parse(parsed);
        }
    } catch {
        return {
            ok: false,
            error: 'JSON не распознан — проверьте, что скопирован весь блок от { до } или [ до ].',
        };
    }

    let ttlSeconds: number | null = null;
    const captureTtl = (obj: Record<string, unknown>) => {
        const rawTtl = obj.ttl ?? obj.TTL;
        if (typeof rawTtl === 'number' && Number.isFinite(rawTtl) && rawTtl > 0) {
            ttlSeconds = rawTtl;
        }
    };

    // Unwrap common provider response envelopes:
    // { iceServers: ... }, { v: { iceServers: ... } }, { data: ... }, { turn: ... }
    let target: unknown = parsed;
    for (let depth = 0; depth < 4; depth++) {
        if (!target || typeof target !== 'object' || Array.isArray(target)) break;
        const obj = target as Record<string, unknown>;
        captureTtl(obj);
        if ('iceServers' in obj && obj.iceServers !== undefined) {
            target = obj.iceServers;
            continue;
        }
        if (
            'v' in obj &&
            obj.v &&
            typeof obj.v === 'object' &&
            !('urls' in obj) &&
            !('url' in obj)
        ) {
            target = obj.v;
            continue;
        }
        if (
            'data' in obj &&
            obj.data &&
            typeof obj.data === 'object' &&
            !('urls' in obj) &&
            !('url' in obj)
        ) {
            target = obj.data;
            continue;
        }
        if (
            'turn' in obj &&
            obj.turn &&
            typeof obj.turn === 'object' &&
            !('urls' in obj) &&
            !('url' in obj)
        ) {
            target = obj.turn;
            continue;
        }
        break;
    }

    const items = Array.isArray(target) ? target : [target];
    const iceServers: RTCIceServer[] = [];
    const seenUrls = new Set<string>();
    const allUrls: string[] = [];

    for (const item of items) {
        if (typeof item === 'string') {
            const url = item.trim();
            if (/^(?:stuns?|turns?):/i.test(url)) {
                iceServers.push({ urls: url });
                if (!seenUrls.has(url)) {
                    seenUrls.add(url);
                    allUrls.push(url);
                }
            }
            continue;
        }
        if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
        const rec = item as Record<string, unknown>;
        captureTtl(rec);

        const rawField = rec.urls ?? rec.url;
        const rawList = Array.isArray(rawField)
            ? rawField
            : typeof rawField === 'string'
              ? rawField.split(/[\n,;]+/)
              : [];

        const validUrls: string[] = [];
        for (const u of rawList) {
            if (typeof u !== 'string') continue;
            const trimmed = u.trim();
            if (!/^(?:stuns?|turns?):/i.test(trimmed)) continue;
            validUrls.push(trimmed);
            if (!seenUrls.has(trimmed)) {
                seenUrls.add(trimmed);
                allUrls.push(trimmed);
            }
        }
        if (validUrls.length === 0) continue;

        const username = typeof rec.username === 'string' ? rec.username.trim() : '';
        const credential =
            typeof rec.credential === 'string'
                ? rec.credential.trim()
                : typeof rec.password === 'string'
                  ? rec.password.trim()
                  : '';

        const entry: RTCIceServer = {
            urls: validUrls.length === 1 ? validUrls[0] : validUrls,
        };
        if (username) entry.username = username;
        if (credential) entry.credential = credential;
        iceServers.push(entry);
    }

    if (allUrls.length === 0 || iceServers.length === 0) {
        return {
            ok: false,
            error: 'В JSON не найдено корректных адресов stun:, stuns:, turn: или turns:.',
        };
    }

    const turnEntries = iceServers.filter((entry) => {
        const list = Array.isArray(entry.urls) ? entry.urls : [entry.urls];
        return list.some((u) => /^turns?:/i.test(u));
    });

    const credPairs = new Set<string>();
    let primaryUser = '';
    let primaryCred = '';
    for (const entry of turnEntries) {
        const u = typeof entry.username === 'string' ? entry.username : '';
        const c = typeof entry.credential === 'string' ? entry.credential : '';
        if (!primaryUser && u) primaryUser = u;
        if (!primaryCred && c) primaryCred = c;
        credPairs.add(`${u}\u0000${c}`);
    }

    return {
        ok: true,
        urls: allUrls,
        username: primaryUser,
        credential: primaryCred,
        iceServers,
        hasMixedCredentials: credPairs.size > 1,
        ttlSeconds,
    };
}

export function getTurnConfig(): CustomTurnConfig {
    try {
        const raw = localStorage.getItem(TURN_CONFIG_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw) as Partial<CustomTurnConfig>;
            const provider: TurnProvider =
                parsed.provider === 'custom' || parsed.provider === 'metered' || parsed.provider === 'none'
                    ? parsed.provider
                    : 'none';
            const iceServers = sanitizeIceServerList(parsed.iceServers);
            return {
                provider,
                urls: typeof parsed.urls === 'string' ? parsed.urls : '',
                username: typeof parsed.username === 'string' ? parsed.username : '',
                credential: typeof parsed.credential === 'string' ? parsed.credential : '',
                ...(iceServers.length > 0 ? { iceServers } : {}),
            };
        }
    } catch {
        // fall through to legacy detection
    }

    const legacyKey = getSavedRelayKey();
    if (legacyKey) {
        return {
            provider: 'metered',
            urls: '',
            username: '',
            credential: '',
        };
    }

    return {
        provider: 'none',
        urls: '',
        username: '',
        credential: '',
    };
}

export function saveTurnConfig(config: CustomTurnConfig): void {
    try {
        const iceServers = sanitizeIceServerList(config.iceServers);
        const clean: CustomTurnConfig = {
            provider: config.provider,
            urls: (config.urls || '').trim(),
            username: (config.username || '').trim(),
            credential: (config.credential || '').trim(),
            ...(iceServers.length > 0 ? { iceServers } : {}),
        };
        localStorage.setItem(TURN_CONFIG_STORAGE_KEY, JSON.stringify(clean));
    } catch {
        // ignore storage errors
    }
    emitNetworkConfigChanged();
}

export function clearTurnOverride(): void {
    try {
        localStorage.setItem(
            TURN_CONFIG_STORAGE_KEY,
            JSON.stringify({ provider: 'none', urls: '', username: '', credential: '' }),
        );
    } catch {
        // ignore storage errors
    }
    emitNetworkConfigChanged();
}

export function hasCustomTurnConfigured(): boolean {
    const cfg = getTurnConfig();
    if (cfg.provider === 'custom') {
        if (Array.isArray(cfg.iceServers) && cfg.iceServers.length > 0) {
            return cfg.iceServers.some((entry) => {
                const list = Array.isArray(entry.urls) ? entry.urls : [entry.urls];
                return list.some((u) => /^turns?:/i.test(u));
            });
        }
        const urls = parseIceUrls(cfg.urls);
        return urls.some((u) => /^turns?:/i.test(u));
    }
    if (cfg.provider === 'metered') {
        const key = getSavedRelayKey();
        const dotIdx = key.indexOf('.');
        return dotIdx > 0 && dotIdx < key.length - 1;
    }
    return false;
}

export function buildIceServersFromConfig(): RTCIceServer[] {
    const cfg = getTurnConfig();

    if (cfg.provider === 'custom') {
        if (Array.isArray(cfg.iceServers) && cfg.iceServers.length > 0) {
            const hasStun = cfg.iceServers.some((entry) => {
                const list = Array.isArray(entry.urls) ? entry.urls : [entry.urls];
                return list.some((u) => /^stuns?:/i.test(u));
            });
            return hasStun ? [...cfg.iceServers] : [...cfg.iceServers, ...DEFAULT_STUN_SERVERS];
        }

        const urls = parseIceUrls(cfg.urls);
        if (urls.length > 0) {
            const customEntries: RTCIceServer[] = [];
            const stunUrls = urls.filter((u) => /^stuns?:/i.test(u));
            const turnUrls = urls.filter((u) => /^turns?:/i.test(u));

            if (stunUrls.length > 0) {
                customEntries.push({ urls: stunUrls });
            }
            if (turnUrls.length > 0) {
                const entry: RTCIceServer = { urls: turnUrls };
                if (cfg.username) entry.username = cfg.username;
                if (cfg.credential) entry.credential = cfg.credential;
                customEntries.push(entry);
            }
            // Keep default public STUN entries as fallback if user provided only TURN.
            if (stunUrls.length === 0) {
                return [...customEntries, ...DEFAULT_STUN_SERVERS];
            }
            return customEntries;
        }
    }

    if (cfg.provider === 'metered') {
        const key = getSavedRelayKey();
        const dotIdx = key.indexOf('.');
        if (dotIdx > 0 && dotIdx < key.length - 1) {
            const username = key.slice(0, dotIdx);
            const credential = key.slice(dotIdx + 1);
            return [
                { urls: 'stun:stun.relay.metered.ca:80' },
                { urls: 'stun:stun.l.google.com:19302' },
                { urls: 'turn:global.relay.metered.ca:80', username, credential },
                { urls: 'turn:global.relay.metered.ca:80?transport=tcp', username, credential },
                { urls: 'turn:global.relay.metered.ca:443', username, credential },
                { urls: 'turns:global.relay.metered.ca:443?transport=tcp', username, credential },
            ];
        }
    }

    return [...DEFAULT_STUN_SERVERS];
}

export function getSignalingConfig(): SignalingConfig {
    try {
        const raw = localStorage.getItem(SIGNALING_CONFIG_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw) as Partial<SignalingConfig>;
            return {
                enabled: Boolean(parsed.enabled && parsed.host && String(parsed.host).trim()),
                host: typeof parsed.host === 'string' ? parsed.host.trim() : '',
                port: typeof parsed.port === 'string' ? parsed.port.trim() : '',
                path: typeof parsed.path === 'string' && parsed.path.trim() ? parsed.path.trim() : '/',
                secure: Boolean(parsed.secure),
            };
        }
    } catch {
        // ignore parse errors
    }
    return {
        enabled: false,
        host: '',
        port: '',
        path: '/',
        secure: true,
    };
}

export function saveSignalingConfig(config: SignalingConfig): void {
    const cleanHost = (config.host || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const cleanPath = (config.path || '/').trim();
    const normalizedPath = cleanPath.startsWith('/') ? cleanPath : '/' + cleanPath;
    const clean: SignalingConfig = {
        enabled: Boolean(config.enabled && cleanHost),
        host: cleanHost,
        port: (config.port || '').trim(),
        path: normalizedPath || '/',
        secure: Boolean(config.secure),
    };
    try {
        localStorage.setItem(SIGNALING_CONFIG_STORAGE_KEY, JSON.stringify(clean));
    } catch {
        // ignore storage errors
    }
    emitNetworkConfigChanged();
}

export function clearSignalingConfig(): void {
    try {
        localStorage.removeItem(SIGNALING_CONFIG_STORAGE_KEY);
    } catch {
        // ignore storage errors
    }
    emitNetworkConfigChanged();
}

export function buildPeerOptions(iceServers: RTCIceServer[]): Record<string, any> {
    const opts: Record<string, any> = {
        config: { iceServers },
        debug: 0,
    };
    const sig = getSignalingConfig();
    if (sig.enabled && sig.host) {
        opts.host = sig.host;
        opts.path = sig.path || '/';
        opts.secure = sig.secure;
        const portNum = parseInt(sig.port, 10);
        if (Number.isFinite(portNum) && portNum > 0 && portNum <= 65535) {
            opts.port = portNum;
        }
    }
    return opts;
}

export async function testIceRelay(
    iceServers: RTCIceServer[],
    timeoutMs = 7000,
): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
        let pc: RTCPeerConnection | null = null;
        let done = false;
        const finish = (result: boolean) => {
            if (done) return;
            done = true;
            try {
                pc?.close();
            } catch {
                // ignore
            }
            resolve(result);
        };
        try {
            pc = new RTCPeerConnection({ iceServers });
            pc.onicecandidate = (e) => {
                if (e.candidate && e.candidate.type === 'relay') {
                    finish(true);
                }
            };
            pc.createDataChannel('test');
            pc.createOffer()
                .then((offer) => pc!.setLocalDescription(offer))
                .catch(() => finish(false));
            setTimeout(() => finish(false), timeoutMs);
        } catch {
            finish(false);
        }
    });
}
