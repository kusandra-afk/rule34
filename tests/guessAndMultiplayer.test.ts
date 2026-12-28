import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map<string, string>();
if (typeof globalThis.localStorage === 'undefined') {
    Object.defineProperty(globalThis, 'localStorage', {
        value: {
            getItem: (key: string) => store.get(key) ?? null,
            setItem: (key: string, value: string) => {
                store.set(key, String(value));
            },
            removeItem: (key: string) => {
                store.delete(key);
            },
            clear: () => store.clear(),
        },
        configurable: true,
    });
}
if (typeof globalThis.window === 'undefined') {
    Object.defineProperty(globalThis, 'window', {
        value: {
            location: { origin: 'http://127.0.0.1:3000', protocol: 'http:', host: '127.0.0.1:3000' },
            addEventListener: () => {},
            removeEventListener: () => {},
            dispatchEvent: () => true,
        },
        configurable: true,
    });
}
if (typeof globalThis.document === 'undefined') {
    Object.defineProperty(globalThis, 'document', {
        value: {
            documentElement: { lang: 'ru' },
            head: { appendChild: () => {} },
            body: { appendChild: () => {} },
            getElementById: () => null,
            createElement: () => ({ textContent: '', innerHTML: '', classList: { add() {}, remove() {} } }),
        },
        configurable: true,
    });
}

import { GuessGame } from '../frontend/src/features/games/guess/guessGame';
import { BaseOnlineEngine, type PeerDataConnection, type PeerInstance } from '../frontend/src/shared/services/multiplayer';
import { OnlineSync } from '../frontend/src/features/games/puzzle/onlineSync';
import { formatOnlineRoomError } from '../frontend/src/features/games/gameShell';

function createFakeConn(peerId = 'peer-1'): PeerDataConnection & { sent: string[]; trigger: (event: string, ...args: unknown[]) => void; closed: boolean } {
    const handlers = new Map<string, Array<(...args: unknown[]) => void>>();
    const sent: string[] = [];
    const conn = {
        peer: peerId,
        open: true,
        sent,
        closed: false,
        on(event: string, cb: (...args: unknown[]) => void) {
            const list = handlers.get(event) || [];
            list.push(cb);
            handlers.set(event, list);
        },
        off(event: string, cb: (...args: unknown[]) => void) {
            const list = handlers.get(event) || [];
            handlers.set(event, list.filter((fn) => fn !== cb));
        },
        send(data: unknown) {
            sent.push(String(data));
        },
        close() {
            conn.closed = true;
            conn.open = false;
        },
        trigger(event: string, ...args: unknown[]) {
            for (const cb of handlers.get(event) || []) cb(...args);
        },
    };
    return conn;
}

function createFakePeer(): PeerInstance & { trigger: (event: string, ...args: unknown[]) => void } {
    const handlers = new Map<string, Array<(...args: unknown[]) => void>>();
    return {
        open: true,
        on(event: string, cb: (...args: unknown[]) => void) {
            const list = handlers.get(event) || [];
            list.push(cb);
            handlers.set(event, list);
        },
        off(event: string, cb: (...args: unknown[]) => void) {
            const list = handlers.get(event) || [];
            handlers.set(event, list.filter((fn) => fn !== cb));
        },
        connect() {
            return createFakeConn();
        },
        destroy() {},
        trigger(event: string, ...args: unknown[]) {
            for (const cb of handlers.get(event) || []) cb(...args);
        },
    };
}

test('GuessGame updates count on existing tags, preserves initialBest, and avoids equal-count ties', async () => {
    localStorage.clear();
    localStorage.setItem('r34_guess_best_score', '2');

    const game = new GuessGame();
    game._collectFromPosts([
        {
            id: 1,
            sample_url: 'https://example.com/1.jpg',
            tag_info: [
                { type: 'character', tag: 'alpha_char', count: 5000 },
                { type: 'copyright', tag: 'series_a' },
            ],
        },
        {
            id: 2,
            sample_url: 'https://example.com/2.jpg',
            tag_info: [
                { type: 'character', tag: 'alpha_char', count: 6200 },
                { type: 'copyright', tag: 'series_a' },
            ],
        },
        {
            id: 3,
            sample_url: 'https://example.com/3.jpg',
            tag_info: [
                { type: 'character', tag: 'beta_char', count: 6200 },
                { type: 'copyright', tag: 'series_b' },
            ],
        },
        {
            id: 4,
            sample_url: 'https://example.com/4.jpg',
            tag_info: [
                { type: 'character', tag: 'gamma_char', count: 9000 },
                { type: 'copyright', tag: 'series_b' },
            ],
        },
    ]);

    assert.equal(game.byTag.get('alpha_char')?.count, 6200);

    const picked = game._pickRandom(game.byTag.get('alpha_char')!);
    assert.equal(picked?.tag, 'gamma_char');

    game.active = true;
    game.score = 2;
    game.best = 2;
    game.initialBest = 2;
    game.current = game.byTag.get('alpha_char')!;
    game.hidden = game.byTag.get('gamma_char')!;

    const result = await game.guess('more');
    assert.equal(result?.correct, true);
    assert.equal(game.best, 3);
    assert.equal(game.initialBest, 2);
});

test('BaseOnlineEngine fails fast on peer-unavailable and enforces maxPlayers on JOIN', async () => {
    const client = new BaseOnlineEngine('guess');
    const peer = createFakePeer();
    const conn = createFakeConn('host-id');
    const waitPromise = client._waitForConnOpen(conn, 5000, peer);
    peer.trigger('error', { type: 'peer-unavailable' });
    await assert.rejects(waitPromise, /peer_unavailable/);
    assert.equal(conn.closed, true);

    const host = new BaseOnlineEngine('guess');
    host.isHost = true;
    host.roomId = 'ABCDE';
    host.roomData = {
        id: 'ABCDE',
        hostId: host.playerId,
        gameType: 'guess',
        status: 'waiting',
        maxPlayers: 2,
        players: {
            [host.playerId]: { id: host.playerId, name: 'Host', isHost: true },
            p2: { id: 'p2', name: 'Player 2', isHost: false },
        },
        createdAt: new Date().toISOString(),
    };

    const extraConn = createFakeConn('extra-peer');
    host._wireDataConnection(extraConn);
    extraConn.trigger('data', JSON.stringify({
        type: 'JOIN',
        playerId: 'p3',
        senderId: 'p3',
        player: { id: 'p3', name: 'Player 3', isHost: false },
    }));

    assert.equal(Object.keys(host.roomData.players).length, 2);
    assert.equal(host.connections.length, 0);
    assert.equal(extraConn.sent.length, 1);
    const rejectMsg = JSON.parse(extraConn.sent[0]);
    assert.equal(rejectMsg.type, 'JOIN_REJECTED');
    assert.equal(rejectMsg.reason, 'room_full');

    const senderOnlyConn = createFakeConn('p4-peer');
    assert.equal(host._registerConnectionForPacket(senderOnlyConn, { type: 'ANSWER', senderId: 'p4' }), null);
    assert.equal(host.connections.some((c) => c.playerId === 'p4'), false);

    const waitingClient = new BaseOnlineEngine('guess');
    const joinWait = waitingClient._waitForRoomData(5000);
    waitingClient.handleIncomingPacket({ type: 'JOIN_REJECTED', reason: 'room_full' });
    await assert.rejects(joinWait, /room_full/);
});

test('BaseOnlineEngine ignores a forged LEAVE naming another player', () => {
    const host = new BaseOnlineEngine('guess');
    host.isHost = true;
    host.active = true;
    host.roomId = 'ABCDE';
    host.roomData = {
        id: 'ABCDE',
        hostId: host.playerId,
        gameType: 'guess',
        status: 'waiting',
        players: {
            [host.playerId]: { id: host.playerId, name: 'Host', isHost: true },
            target: { id: 'target', name: 'Target', isHost: false },
        },
        createdAt: new Date().toISOString(),
    };
    const clientConn = createFakeConn('client-peer');
    host._wireDataConnection(clientConn);
    clientConn.trigger('data', JSON.stringify({
        type: 'JOIN',
        playerId: 'client',
        senderId: 'client',
        player: { id: 'client', name: 'Client', isHost: false },
    }));
    clientConn.trigger('data', JSON.stringify({
        type: 'LEAVE',
        playerId: 'target',
        senderId: 'client',
    }));

    assert.equal(host.roomData.players.target?.name, 'Target');
    assert.equal(host.roomData.players.client?.name, 'Client');
});

test('BaseOnlineEngine keeps a legacy player without PONG while its connection is open', () => {
    let now = 1000;
    const host = new BaseOnlineEngine('guess', { now: () => now });
    host.isHost = true;
    host.active = true;
    host.roomId = 'ABCDE';
    host.roomData = {
        id: 'ABCDE',
        hostId: host.playerId,
        gameType: 'guess',
        status: 'waiting',
        players: {
            [host.playerId]: { id: host.playerId, name: 'Host', isHost: true },
        },
        createdAt: new Date().toISOString(),
    };
    const clientConn = createFakeConn('client-peer');
    host._wireDataConnection(clientConn);
    clientConn.trigger('data', JSON.stringify({
        type: 'JOIN',
        playerId: 'client',
        senderId: 'client',
        player: { id: 'client', name: 'Client', isHost: false },
    }));
    const heartbeatTick = host as unknown as { _heartbeatTick: () => void };

    now += 20_000;
    heartbeatTick._heartbeatTick();
    assert.equal(host.roomData.players.client?.name, 'Client');
    assert.equal(host.connections.length, 1);
    assert.equal(clientConn.open, true);
});

test('BaseOnlineEngine removes a heartbeat-capable player after it goes silent', () => {
    let now = 1000;
    const host = new BaseOnlineEngine('guess', { now: () => now });
    host.isHost = true;
    host.active = true;
    host.roomId = 'ABCDE';
    host.roomData = {
        id: 'ABCDE',
        hostId: host.playerId,
        gameType: 'guess',
        status: 'waiting',
        players: {
            [host.playerId]: { id: host.playerId, name: 'Host', isHost: true },
        },
        createdAt: new Date().toISOString(),
    };
    const clientConn = createFakeConn('client-peer');
    host._wireDataConnection(clientConn);
    clientConn.trigger('data', JSON.stringify({
        type: 'JOIN',
        playerId: 'client',
        senderId: 'client',
        player: { id: 'client', name: 'Client', isHost: false },
    }));
    clientConn.trigger('data', JSON.stringify({ type: 'PONG', senderId: 'client' }));
    const heartbeatTick = host as unknown as { _heartbeatTick: () => void };

    now += 14_000;
    clientConn.trigger('data', JSON.stringify({ type: 'ANSWER', senderId: 'client' }));
    now += 14_999;
    heartbeatTick._heartbeatTick();
    assert.equal(host.roomData.players.client?.name, 'Client');

    now += 1;
    heartbeatTick._heartbeatTick();
    assert.equal(host.roomData.players.client, undefined);
    assert.equal(host.connections.length, 0);
});

test('BaseOnlineEngine rebinds a reconnecting player id to the new connection', () => {
    const host = new BaseOnlineEngine('guess');
    host.isHost = true;
    host.active = true;
    host.roomId = 'ABCDE';
    host.roomData = {
        id: 'ABCDE',
        hostId: host.playerId,
        gameType: 'guess',
        status: 'waiting',
        players: {
            [host.playerId]: { id: host.playerId, name: 'Host', isHost: true },
            client: { id: 'client', name: 'Client', isHost: false },
        },
        createdAt: new Date().toISOString(),
    };
    let playerJoined = 0;
    const received: string[] = [];
    host.on('playerJoined', () => playerJoined++);
    host.on('hostReceivedMessage', (_senderId, packet) => received.push(packet.type));

    const oldConn = createFakeConn('old-client-peer');
    host._wireDataConnection(oldConn);
    oldConn.trigger('data', JSON.stringify({
        type: 'JOIN',
        playerId: 'client',
        senderId: 'client',
        player: { id: 'client', name: 'Client', isHost: false },
    }));

    const newConn = createFakeConn('new-client-peer');
    host._wireDataConnection(newConn);
    newConn.trigger('data', JSON.stringify({
        type: 'JOIN',
        playerId: 'client',
        senderId: 'client',
        player: { id: 'client', name: 'Client', isHost: false },
    }));
    assert.equal(oldConn.closed, true);
    assert.equal(host.connections.length, 1);
    assert.equal(host.connections[0].conn, newConn);
    assert.equal(host.roomData.players.client?.name, 'Client');
    assert.equal(playerJoined, 0);

    received.length = 0;
    newConn.trigger('data', JSON.stringify({ type: 'ANSWER', senderId: 'client' }));
    oldConn.trigger('data', JSON.stringify({ type: 'ANSWER', senderId: 'client' }));
    assert.deepEqual(received, ['ANSWER']);
});

test('OnlineSync clears remote drag, re-evaluates vote on LEAVE, and handles PLAYER_WIN stats/dupes', () => {
    const cleared: string[] = [];
    let voteChecked = 0;
    let winCalls = 0;

    const mgr = {
        isHost: true,
        inGame: true,
        playerId: 'host',
        roomData: {
            mode: 'coop',
            status: 'playing',
            players: {
                host: { id: 'host', name: 'Host', won: false },
                p2: { id: 'p2', name: 'P2', won: false },
            },
        },
        currentVote: {
            actionType: 'RESTART',
            requesterId: 'host',
            requesterName: 'Host',
            votes: { host: true },
        },
        game: {
            clearRemoteDrag: (id: string) => cleared.push(id),
        },
        showToast: () => {},
        broadcastRoomData: () => {},
        broadcast: () => {},
        updateLobbyPlayerList: () => {},
        updateOnlineHUD: () => {},
        checkVoteResult: () => {
            voteChecked++;
        },
        handlePlayerWin: () => {
            winCalls++;
        },
    };

    OnlineSync.handleHostReceivedMessage(mgr, 'p2', { type: 'LEAVE', playerId: 'p2' });
    assert.deepEqual(cleared, ['p2']);
    assert.equal(voteChecked, 1);
    assert.equal(mgr.roomData.players.p2, undefined);

    OnlineSync.handleHostReceivedMessage(mgr, 'host', {
        type: 'PLAYER_WIN',
        playerId: 'host',
        winnerId: 'host',
        time: 42,
        moves: 17,
        isSurrendered: false,
    });
    assert.equal(winCalls, 1);
    assert.equal(mgr.roomData.status, 'finished');
    assert.equal((mgr.roomData.players.host as Record<string, unknown>).progressPct, 100);
    assert.equal((mgr.roomData.players.host as Record<string, unknown>).moves, 17);
    assert.equal((mgr.roomData.players.host as Record<string, unknown>).time, 42);

    OnlineSync.handleHostReceivedMessage(mgr, 'host', {
        type: 'PLAYER_WIN',
        playerId: 'host',
        winnerId: 'host',
        time: 45,
        moves: 19,
        isSurrendered: false,
    });
    assert.equal(winCalls, 1);

    OnlineSync.handleHostReceivedMessage(mgr, 'p2', {
        type: 'PLAYER_WIN',
        playerId: 'host',
        winnerId: 'host',
        time: 45,
        moves: 19,
        isSurrendered: false,
    });
    assert.equal(winCalls, 1);
});

test('formatOnlineRoomError provides explicit Russian messages for new failure codes', () => {
    assert.match(formatOnlineRoomError(new Error('peer_unavailable'), 'join'), /не найдена/i);
    assert.match(formatOnlineRoomError({ type: 'peer-unavailable' }, 'join'), /не найдена/i);
    assert.match(formatOnlineRoomError(new Error('room_full'), 'join'), /заполнена/i);
    assert.match(formatOnlineRoomError(new Error('room_not_responding'), 'join'), /не отвечает/i);
    assert.match(formatOnlineRoomError(new Error('wrong_game_type'), 'join'), /другой игре/i);
});
