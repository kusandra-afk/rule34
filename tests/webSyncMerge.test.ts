import assert from 'node:assert/strict';
import test from 'node:test';
import {
  activeOnly,
  areFavoritesEqual,
  arePuzzlesEqual,
  mergeFavorites,
  mergePuzzleLists,
  optimizePuzzles,
} from '../frontend/src/shared/services/webSyncMerge';

test('слияние избранного сохраняет локальные и удалённые записи, выбирая более свежее изменение', () => {
  const local = [
    { id: '101', change: 30, is_deleted: 1 },
    { id: '202', change: 5, is_deleted: 0 },
    { id: '303', change: 7, is_deleted: 0 },
  ];
  const remote = [
    { id: '101', change: 20, is_deleted: 0 },
    { id: '202', change: 10, is_deleted: 1 },
    { id: '404', change: 1, is_deleted: 0 },
  ];

  const merged = mergeFavorites(local, remote);
  assert.deepEqual(merged, [
    { id: '202', change: 10, is_deleted: 1 },
    { id: '404', change: 1, is_deleted: 0 },
    { id: '101', change: 30, is_deleted: 1 },
    { id: '303', change: 7, is_deleted: 0 },
  ]);
  assert.deepEqual(activeOnly(merged).map((favorite) => favorite.id), ['404', '303']);
  assert.equal(areFavoritesEqual(merged, [...merged]), true);
  assert.equal(areFavoritesEqual(merged, remote), false);
});

test('слияние пазлов сохраняет tombstone и выбирает более свежее lastUpdated', () => {
  const remoteTombstone = {
    postId: '501',
    lastUpdated: '',
    change: Date.parse('2026-03-03T12:00:00.000Z'),
    is_deleted: 1,
  };
  const olderLocalActive = {
    postId: '501',
    lastUpdated: '2026-03-02T12:00:00.000Z',
    change: 0,
    is_deleted: 0,
  };
  const remoteChanged = {
    postId: '502',
    lastUpdated: '',
    change: Date.parse('2026-03-02T12:00:00.000Z'),
    is_deleted: 1,
  };
  const newerLocalActive = {
    postId: '502',
    lastUpdated: '2026-03-03T12:00:00.000Z',
    change: 0,
    is_deleted: 0,
  };

  assert.equal(mergePuzzleLists([remoteTombstone], [olderLocalActive])[0].is_deleted, 1);
  assert.equal(mergePuzzleLists([remoteChanged], [newerLocalActive])[0].is_deleted, 0);
  assert.deepEqual(
    mergePuzzleLists([{ id: 'remote-only' }], [{ post: { id: 'local-only' } }]).map((puzzle) => (
      puzzle.postId || puzzle.id || (puzzle.post as { id?: unknown } | undefined)?.id
    )),
    ['remote-only', 'local-only'],
  );
});

test('нормализация и равенство пазлов сохраняют совместимый формат', () => {
  const puzzles = optimizePuzzles([
    {
      id: 601,
      post: { width: '640', height: '480', sample_url: 'https://cdn.rule34.xxx/sample.jpg' },
      variants: [{ pieces: 24 }],
      change: '10',
    },
    null,
    { id: '', postId: '' },
  ]);
  assert.deepEqual(puzzles, [{
    postId: '601',
    imageUrl: 'https://cdn.rule34.xxx/sample.jpg',
    width: 640,
    height: 480,
    variants: [{ pieces: 24 }],
    lastUpdated: '',
    is_deleted: 0,
    change: '10',
  }]);
  assert.equal(arePuzzlesEqual(puzzles, [...puzzles]), true);
  assert.equal(arePuzzlesEqual(puzzles, [{ ...puzzles[0], change: 11 }]), false);
});
