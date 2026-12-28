import assert from 'node:assert/strict';
import test from 'node:test';
import { clampWatchViewerColumns } from '../frontend/src/features/gallery/galleryLayout';
import { ONLINE_GAMES } from '../frontend/src/features/games/onlineGames';
import { parseRoomDirectoryResponse } from '../frontend/src/features/games/roomDirectory';
import {
  clearPendingRoomJoin,
  consumePendingRoomJoin,
  setPendingRoomJoin,
} from '../frontend/src/features/games/pendingRoomJoin';

test('online registry covers every listed room game type', () => {
  const listedGameTypes = ['puzzle', 'guess', 'watch'];
  const registered = new Set(ONLINE_GAMES.map((game) => game.gameType));
  listedGameTypes.forEach((gameType) => assert.ok(registered.has(gameType as typeof ONLINE_GAMES[number]['gameType'])));
  assert.deepEqual(ONLINE_GAMES.map((game) => game.label), [
    'Пазл',
    'Больше / Меньше',
    'Совместный просмотр',
  ]);
});

test('room parsing skips unknown game types and rejects invalid known entries', () => {
  const parsed = parseRoomDirectoryResponse({
    ok: true,
    rooms: [
      { id: 'abc12', gameType: 'puzzle', hostName: 'Host', mode: 'race', players: 1, maxPlayers: 8, hasPassword: false },
      { id: '???', gameType: 'future-game' },
    ],
  });
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].id, 'ABC12');
  assert.throws(() => parseRoomDirectoryResponse({
    ok: true,
    rooms: [{ id: 'bad', gameType: 'puzzle', players: 1, maxPlayers: 8, hasPassword: false }],
  }), /invalid_room_entry/);
});

test('pending room join is consumed once and expires after 30 seconds', () => {
  clearPendingRoomJoin();
  setPendingRoomJoin({ gameType: 'guess', id: 'ABCDE', hasPassword: true }, 1000);
  assert.equal(consumePendingRoomJoin('puzzle', 1001), null);
  assert.deepEqual(consumePendingRoomJoin('guess', 1001), {
    gameType: 'guess',
    id: 'ABCDE',
    hasPassword: true,
  });
  assert.equal(consumePendingRoomJoin('guess', 1002), null);

  setPendingRoomJoin({ gameType: 'watch', id: 'FGHIJ', hasPassword: false }, 2000);
  assert.equal(consumePendingRoomJoin('watch', 32_000), null);
  clearPendingRoomJoin();
});

test('Watch viewer columns clamp to three on phones and four on tablets', () => {
  assert.equal(clampWatchViewerColumns(5, 390), 3);
  assert.equal(clampWatchViewerColumns(5, 800), 4);
  assert.equal(clampWatchViewerColumns(5, 1440), 5);
});
