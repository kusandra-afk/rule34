import assert from 'node:assert/strict';
import test from 'node:test';
import { handleRooms } from '../worker/src/rooms.js';

interface RoomRow {
  room_id: string;
  host_id: string;
  host_name: string;
  game_type: string;
  mode: string;
  players: number;
  max_players: number;
  has_password: number;
  updated_at: number;
}

function createDatabase() {
  const rows = new Map<string, RoomRow>();
  return {
    rows,
    prepare(query: string) {
      return {
        bind(...values: unknown[]) {
          return {
            first: async () => {
              const row = rows.get(String(values[0]));
              return row ? { host_id: row.host_id } : null;
            },
            all: async () => ({ results: [...rows.values()] }),
            run: async () => {
              if (query.startsWith('INSERT INTO puzzle_rooms')) {
                const [room_id, host_id, host_name, game_type, mode, players, max_players, has_password, updated_at] =
                  values as [string, string, string, string, string, number, number, number, number];
                const existing = rows.get(room_id);
                if (!existing || existing.host_id === host_id) {
                  rows.set(room_id, {
                    room_id,
                    host_id,
                    host_name,
                    game_type,
                    mode,
                    players,
                    max_players,
                    has_password,
                    updated_at,
                  });
                }
              } else if (query.startsWith('DELETE FROM puzzle_rooms WHERE room_id = ? AND host_id = ?')) {
                const [roomId, hostId] = values as [string, string];
                if (rows.get(roomId)?.host_id === hostId) rows.delete(roomId);
              } else if (query.startsWith('DELETE FROM puzzle_rooms WHERE updated_at < ?')) {
                const [expiry] = values as [number];
                rows.forEach((row, roomId) => {
                  if (row.updated_at < expiry) rows.delete(roomId);
                });
              }
              return { success: true };
            },
          };
        },
      };
    },
  };
}

async function callRooms(
  db: ReturnType<typeof createDatabase>,
  path: string,
  method: string,
  payload?: Record<string, unknown>,
) {
  const request = new Request(`https://worker.example${path}`, {
    method,
    headers: payload ? { 'content-type': 'application/json' } : undefined,
    body: payload ? JSON.stringify(payload) : undefined,
  });
  return handleRooms(request, { DB: db }, new URL(request.url));
}

test('room announce updates only for the same host identity', async () => {
  const db = createDatabase();
  const first = await callRooms(db, '/api/rooms/announce', 'POST', {
    roomId: 'abcde',
    hostId: 'host-a',
    hostName: 'Host A',
  });
  assert.equal(first.status, 200);

  const conflict = await callRooms(db, '/api/rooms/announce', 'POST', {
    roomId: 'ABCDE',
    hostId: 'host-b',
    hostName: 'Host B',
  });
  assert.equal(conflict.status, 409);
  assert.equal(db.rows.get('ABCDE')?.host_id, 'host-a');

  const sameHostUpdate = await callRooms(db, '/api/rooms/announce', 'POST', {
    roomId: 'ABCDE',
    hostId: 'host-a',
    hostName: 'Renamed Host',
  });
  assert.equal(sameHostUpdate.status, 200);
  assert.equal(db.rows.get('ABCDE')?.host_name, 'Renamed Host');
});

test('room unannounce requires and verifies host identity', async () => {
  const db = createDatabase();
  await callRooms(db, '/api/rooms/announce', 'POST', { roomId: 'ABCDE', hostId: 'host-a' });

  const missingHost = await callRooms(db, '/api/rooms/unannounce', 'POST', { roomId: 'ABCDE' });
  assert.equal(missingHost.status, 400);

  const otherHost = await callRooms(db, '/api/rooms/unannounce', 'POST', {
    roomId: 'ABCDE',
    hostId: 'host-b',
  });
  assert.equal(otherHost.status, 200);
  assert.equal(db.rows.has('ABCDE'), true);

  const owner = await callRooms(db, '/api/rooms/unannounce', 'POST', {
    roomId: 'ABCDE',
    hostId: 'host-a',
  });
  assert.equal(owner.status, 200);
  assert.equal(db.rows.has('ABCDE'), false);
});
