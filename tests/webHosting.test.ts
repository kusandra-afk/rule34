import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import { GalleryController } from '../frontend/src/features/gallery/galleryController';
import { proxyUrl } from '../frontend/src/shared/services/api';
import { apiFetch, resolveWorkerApiUrl } from '../frontend/src/shared/services/backend';
import { IS_WEB } from '../frontend/src/shared/runtime';
import { dbSync } from '../frontend/src/shared/services/dbSync';
import { handleWebBackendRequest } from '../frontend/src/shared/services/webBackend';
import {
  classifyGuessFromBrowserSources,
  requestGuessClassification,
} from '../frontend/src/features/games/guess/guessClassification';
import { parseRoomDirectoryResponse } from '../frontend/src/features/games/roomDirectory';

function installStorage(): void {
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, String(value)),
      removeItem: (key: string) => values.delete(key),
      clear: () => values.clear(),
      key: (index: number) => Array.from(values.keys())[index] ?? null,
      get length() {
        return values.size;
      },
    },
  });
}

async function responseJson(response: Response): Promise<unknown> {
  return response.json();
}

beforeEach(() => {
  installStorage();
  dbSync.init();
});

test('веб-прокси добавляет ключи только к DAPI и favorites API', () => {
  localStorage.setItem('r34_web_creds', JSON.stringify({ user_id: '12345', api_key: 'secret-test-key' }));

  const dapi = new URL(proxyUrl('https://api.rule34.xxx/index.php?page=dapi&s=post&q=index'));
  assert.equal(dapi.searchParams.get('user_id'), '12345');
  assert.equal(dapi.searchParams.get('api_key'), 'secret-test-key');

  const favorites = new URL(proxyUrl('https://api.rule34.xxx/index.php?page=favorites&s=view'));
  assert.equal(favorites.searchParams.get('user_id'), '12345');
  assert.equal(favorites.searchParams.get('api_key'), 'secret-test-key');

  const autocomplete = new URL(proxyUrl('https://api.rule34.xxx/autocomplete.php?q=test'));
  assert.equal(autocomplete.searchParams.has('user_id'), false);
  assert.equal(autocomplete.searchParams.has('api_key'), false);
});

test('веб-прокси запрещает адреса вне поддоменов rule34.xxx', () => {
  assert.throws(() => proxyUrl('https://example.com/image.jpg'), /Only HTTPS/);
  assert.throws(() => proxyUrl('https://rule34.xxx/index.php'), /Only HTTPS/);
  assert.throws(() => proxyUrl('http://api.rule34.xxx/index.php'), /Only HTTPS/);
});

test('веб-прокси пропускает CDN Rule34 без добавления ключей', () => {
  localStorage.setItem('r34_web_creds', JSON.stringify({ user_id: '12345', api_key: 'secret-test-key' }));
  const cdn = new URL(proxyUrl('https://api-cdn.rule34.xxx/images/example.jpg'));
  assert.equal(cdn.hostname, 'api-cdn.rule34.xxx');
  assert.equal(cdn.searchParams.has('user_id'), false);
  assert.equal(cdn.searchParams.has('api_key'), false);
});

test('веб-бэкенд сохраняет избранное и возвращает формат Flask API', async () => {
  const post = await handleWebBackendRequest('/api/my-favorites', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      postId: '456',
      action: 'add',
      postData: { id: 456, tags: 'test_tag', file_url: 'https://api-cdn.rule34.xxx/file.jpg' },
    }),
  });
  assert.equal(post.status, 200);
  assert.deepEqual(await responseJson(post), { ok: true, favoritesCount: 1 });

  const get = await handleWebBackendRequest('/api/my-favorites');
  const data = (await responseJson(get)) as { ok: boolean; favorites: Array<Record<string, unknown>> };
  assert.equal(data.ok, true);
  assert.equal(data.favorites.length, 1);
  assert.equal(data.favorites[0].id, '456');
  assert.equal(data.favorites[0].tags, 'test_tag');
  assert.equal(data.favorites[0].is_deleted, 0);
});

test('веб-бэкенд сохраняет excluded-tags, настройки и завершённые пазлы', async () => {
  const tags = await handleWebBackendRequest('/api/excluded-tags', {
    method: 'POST',
    body: JSON.stringify({ tags: ['spoiler', 'bad_tag'] }),
  });
  assert.deepEqual(await responseJson(tags), { ok: true, tags: ['spoiler', 'bad_tag'] });
  assert.deepEqual(await responseJson(await handleWebBackendRequest('/api/excluded-tags')), {
    ok: true,
    tags: ['spoiler', 'bad_tag'],
  });

  const settings = await handleWebBackendRequest('/api/settings', {
    method: 'POST',
    body: JSON.stringify({ settings: { r34_gallery_cols: '3', r34_web_creds: 'must-not-sync', ignored: 'x' } }),
  });
  assert.deepEqual(await responseJson(settings), {
    ok: true,
    settings: { r34_gallery_cols: '3' },
  });
  assert.deepEqual(await responseJson(await handleWebBackendRequest('/api/settings')), {
    ok: true,
    settings: { r34_gallery_cols: '3' },
  });

  const savedPuzzles = await handleWebBackendRequest('/api/puzzle-completed', {
    method: 'POST',
    body: JSON.stringify({ puzzles: [{ id: '789', postId: '789', lastUpdated: '2026-01-01' }] }),
  });
  assert.deepEqual(await responseJson(savedPuzzles), { ok: true });
  assert.deepEqual(await responseJson(await handleWebBackendRequest('/api/puzzle-completed')), {
    ok: true,
    puzzles: [{ id: '789', postId: '789', lastUpdated: '2026-01-01' }],
  });
});

test('веб-бэкенд объединяет избранное и пазлы с настроенной REST-базой', async () => {
  const originalFetch = globalThis.fetch;
  const pushed: Array<Record<string, unknown>> = [];
  localStorage.setItem('r34_web_my_favorites', JSON.stringify([
    { id: 'local-fav', change: 10, tags: 'local_tag', is_deleted: 0 },
  ]));
  localStorage.setItem('r34_web_puzzle_completed', JSON.stringify([
    { id: 'local-puzzle', postId: 'local-puzzle', change: 10, variants: [{ size: 3 }] },
  ]));
  dbSync.updateSettings(true, 'https://sync.example.test/db', '', 'custom_rest');
  globalThis.fetch = (async (_input, init) => {
    if (init?.method === 'POST') {
      pushed.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      return new Response('{"ok":true}', { status: 200 });
    }
    return new Response(JSON.stringify({
      favorites: [{ id: 'remote-fav', change: 20, is_deleted: 0 }],
      puzzles: [{ id: 'remote-puzzle', postId: 'remote-puzzle', change: 20, variants: [{ size: 4 }] }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;

  try {
    const favoritesResponse = await handleWebBackendRequest('/api/my-favorites');
    const favoritesData = (await responseJson(favoritesResponse)) as {
      favorites: Array<Record<string, unknown>>;
    };
    assert.deepEqual(
      favoritesData.favorites.map((favorite) => favorite.id).sort(),
      ['local-fav', 'remote-fav'],
    );
    assert.equal(favoritesData.favorites.find((favorite) => favorite.id === 'local-fav')?.tags, 'local_tag');

    const puzzlesResponse = await handleWebBackendRequest('/api/puzzle-completed');
    const puzzlesData = (await responseJson(puzzlesResponse)) as {
      puzzles: Array<Record<string, unknown>>;
    };
    assert.deepEqual(
      puzzlesData.puzzles.map((puzzle) => puzzle.postId).sort(),
      ['local-puzzle', 'remote-puzzle'],
    );
    assert.deepEqual(pushed.map((item) => item.type).sort(), ['favorites', 'puzzles']);
  } finally {
    globalThis.fetch = originalFetch;
    dbSync.updateSettings(false, '', '', 'libsql');
  }
});

test('проверка libSQL валидирует SELECT 1 в legacy-ответе и ошибку SQL', async () => {
  const originalFetch = globalThis.fetch;
  let payload: unknown = {
    results: [{ results: { rows: [[1]] } }],
  };
  globalThis.fetch = (async () => new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })) as typeof fetch;

  try {
    const success = await dbSync.testConnection('https://db.example.test/statements', '', 'libsql');
    assert.equal(success.ok, true);

    payload = [{ error: { message: 'SQL permission denied' } }];
    const failure = await dbSync.testConnection('https://db.example.test/statements', '', 'libsql');
    assert.equal(failure.ok, false);
    assert.match(failure.error || '', /permission denied/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('инициализация libSQL проверяет таблицы, чтение и допускает уже добавленные колонки', async () => {
  const originalFetch = globalThis.fetch;
  dbSync.updateSettings(true, 'https://db.example.test/v2/pipeline', '', 'libsql');
  globalThis.fetch = (async (_input, init) => {
    const request = JSON.parse(String(init?.body)) as {
      requests: Array<{ type: string; stmt?: { sql?: string } }>;
    };
    const results = request.requests
      .filter((entry) => entry.type === 'execute')
      .map(({ stmt }) => {
        const sql = stmt?.sql || '';
        if (sql.startsWith('ALTER TABLE')) {
          return { response: { type: 'error', error: { message: 'duplicate column name: is_deleted' } } };
        }
        const rows = sql.startsWith('SELECT COUNT(*)')
          ? [[{ type: 'integer', value: '0' }]]
          : [];
        return { response: { type: 'execute', result: { rows } } };
      });
    return new Response(JSON.stringify({ results }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    assert.equal(await dbSync.initializeTables(), true);
  } finally {
    globalThis.fetch = originalFetch;
    dbSync.updateSettings(false, '', '', 'libsql');
  }
});

test('веб-фильтр длительности читает metadata в браузере без API-запросов', async () => {
  const originalFetch = globalThis.fetch;
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  let apiRequests = 0;

  globalThis.fetch = (async () => {
    apiRequests++;
    return new Response('{}', { status: 200 });
  }) as typeof fetch;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { innerWidth: 1280 },
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      createElement: () => {
        let source = '';
        return {
          duration: 0,
          muted: false,
          playsInline: false,
          preload: '',
          onloadedmetadata: null as (() => void) | null,
          onerror: null as (() => void) | null,
          addEventListener: () => {},
          removeEventListener: () => {},
          removeAttribute: () => {},
          load: () => {},
          remove: () => {},
          set src(url: string) {
            source = url;
            setTimeout(() => {
              this.duration = source.includes('short') ? 12 : 45;
              this.onloadedmetadata?.();
            }, 0);
          },
          get src() {
            return source;
          },
        };
      },
    },
  });

  try {
    const controller = Object.create(GalleryController.prototype) as GalleryController;
    const filtered = await controller.filterByDuration(
      [
        { id: 'short', file_url: 'https://api-cdn.rule34.xxx/short.mp4' },
        { id: 'long', file_url: 'https://api-cdn.rule34.xxx/long.mp4' },
        { id: 'image', file_url: 'https://api-cdn.rule34.xxx/image.jpg' },
      ],
      30,
    );

    assert.deepEqual(filtered.map((post) => post.id), ['long', 'image']);
    assert.equal(localStorage.getItem('r34_duration_short'), '12');
    assert.equal(localStorage.getItem('r34_duration_long'), '45');
    assert.equal(apiRequests, 0);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
    else delete (globalThis as typeof globalThis & { document?: Document }).document;
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
    else delete (globalThis as typeof globalThis & { window?: Window & typeof globalThis }).window;
  }
});

test('классификация игр и анонсы комнат возвращают явную недоступность в вебе', async () => {
  const classify = await handleWebBackendRequest('/api/game/classify', { method: 'POST' });
  assert.equal(classify.status, 503);
  assert.deepEqual(await responseJson(classify), { ok: false, error: 'web_backend_unavailable' });

  const announce = await handleWebBackendRequest('/api/rooms/announce', { method: 'POST' });
  assert.equal(announce.status, 503);
  assert.deepEqual(await responseJson(announce), { ok: false, error: 'web_backend_unavailable' });
});

test('веб-клиент направляет игровые API и комнаты в Worker, прочие API оставляет в браузере', async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; method: string }> = [];
  globalThis.fetch = (async (input, init) => {
    requests.push({ url: String(input), method: init?.method || 'GET' });
    return new Response('{"ok":true}', {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    await apiFetch('/api/game/classify', { method: 'POST', body: '{}' });
    await apiFetch('/api/game/prefetch', { method: 'POST', body: '{"items":[]}' });
    await apiFetch('/api/rooms/announce', { method: 'POST', body: '{}' });
    await apiFetch('/api/rooms/list?gameType=guess');
    await apiFetch('/api/rooms/unannounce', { method: 'POST', body: '{}' });

    assert.deepEqual(
      requests.map(({ url, method }) => [new URL(url).pathname, method]),
      [
        ['/api/game/classify', 'POST'],
        ['/api/game/prefetch', 'POST'],
        ['/api/rooms/announce', 'POST'],
        ['/api/rooms/list', 'GET'],
        ['/api/rooms/unannounce', 'POST'],
      ],
    );
    assert.ok(requests.every(({ url }) => new URL(url).origin === 'https://rule34-gallery-api.rule34-gallery.workers.dev'));

    assert.deepEqual(await responseJson(await apiFetch('/api/app-language')), { ok: true, lang: 'ru' });
    assert.equal(requests.length, 5);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('локальные и веб-комнаты используют общий Worker, но локальная классификация остаётся во Flask', () => {
  const roomUrl = resolveWorkerApiUrl('/api/rooms/list?gameType=puzzle', false);
  assert.ok(roomUrl);
  assert.equal(new URL(roomUrl).origin, 'https://rule34-gallery-api.rule34-gallery.workers.dev');
  assert.equal(new URL(roomUrl).searchParams.get('gameType'), 'puzzle');
  assert.equal(resolveWorkerApiUrl('/api/game/classify', false), null);
  assert.ok(resolveWorkerApiUrl('/api/game/classify', true));
  assert.equal(resolveWorkerApiUrl('/api/app-language', true), null);
});

test('клиентский кэш классификации предотвращает повторные Worker-запросы', async () => {
  const originalFetch = globalThis.fetch;
  const requests: string[] = [];
  globalThis.fetch = (async (input) => {
    const url = String(input);
    requests.push(url);
    const payload = IS_WEB && url.startsWith('https://en.wikipedia.org/')
      ? { title: 'Example Game', description: 'video game' }
      : { ok: true, result: { type: 'game', title: 'Example Game', source: 'test' } };
    return new Response(JSON.stringify({
      ...payload,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;

  try {
    const first = await requestGuessClassification('test_character', ['example_game']);
    const second = await requestGuessClassification('TEST_CHARACTER', ['EXAMPLE_GAME']);
    assert.equal(first.result?.title, 'Example Game');
    assert.equal(first.cached, false);
    assert.equal(second.cached, true);
    assert.equal(requests.length, 1);
    assert.equal(
      requests.filter((url) => url.includes('/api/game/classify')).length,
      IS_WEB ? 0 : 1,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('браузер классифицирует copyright-тег через Wikipedia без обращения к Worker', async () => {
  const originalFetch = globalThis.fetch;
  const requestedUrls: string[] = [];
  globalThis.fetch = (async (input) => {
    requestedUrls.push(String(input));
    return new Response(JSON.stringify({
      title: 'Example Game',
      description: '2024 video game',
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;

  try {
    const result = await classifyGuessFromBrowserSources(
      'example_hero_(browser_source_test_game)',
      ['browser_source_test_game', 'unrelated_franchise'],
    );
    assert.equal(result?.type, 'game');
    assert.equal(result?.source, 'wikipedia');
    assert.equal(requestedUrls.length, 1);
    assert.ok(requestedUrls[0].startsWith('https://en.wikipedia.org/api/rest_v1/page/summary/'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('браузер разрешает неоднозначный crossover через Danbooru и распознаёт original локально', async () => {
  const originalFetch = globalThis.fetch;
  const requestedUrls: string[] = [];
  globalThis.fetch = (async (input) => {
    const url = String(input);
    requestedUrls.push(url);
    if (url.startsWith('https://danbooru.donmai.us/')) {
      return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (url.startsWith('https://graphql.anilist.co')) {
      return new Response(JSON.stringify({ data: { Page: { characters: [] } } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    throw new Error(`Unexpected external request: ${url}`);
  }) as typeof fetch;

  try {
    const ambiguous = await classifyGuessFromBrowserSources('crossover_hero', ['game_one', 'game_two']);
    const original = await classifyGuessFromBrowserSources('original_character', ['original']);
    assert.equal(ambiguous, null);
    assert.equal(original?.type, 'original');
    assert.equal(requestedUrls.length, 2);
    assert.ok(requestedUrls[0].startsWith('https://danbooru.donmai.us/'));
    assert.ok(requestedUrls[1].startsWith('https://graphql.anilist.co'));
    assert.equal(requestedUrls.some((url) => url.startsWith('https://en.wikipedia.org/')), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('браузер классифицирует через Wikidata P31, когда Wikipedia не даёт тип', async () => {
  const originalFetch = globalThis.fetch;
  const requestedUrls: string[] = [];
  globalThis.fetch = (async (input) => {
    const url = String(input);
    requestedUrls.push(url);
    if (url.startsWith('https://en.wikipedia.org/')) {
      return new Response('{}', { status: 404 });
    }
    if (url.startsWith('https://www.wikidata.org/')) {
      const parsed = new URL(url);
      if (parsed.searchParams.get('action') === 'wbsearchentities') {
        return new Response(JSON.stringify({
          search: [{ id: 'QCLIENTTEST', label: 'Wikidata Client Test Game', description: '' }],
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return new Response(JSON.stringify({
        entities: {
          QCLIENTTEST: {
            labels: { en: { value: 'Wikidata Client Test Game' } },
            claims: {
              P31: [{
                mainsnak: { datavalue: { value: { id: 'Q7889' } } },
              }],
            },
          },
        },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    throw new Error(`Unexpected external request: ${url}`);
  }) as typeof fetch;

  try {
    const result = await classifyGuessFromBrowserSources(
      'wikidata_client_character',
      ['wikidata_client_test_game'],
    );
    assert.equal(result?.type, 'game');
    assert.equal(result?.source, 'wikidata');
    assert.equal(requestedUrls.filter((url) => url.startsWith('https://www.wikidata.org/')).length, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('браузер классифицирует точное совпадение из VNDB', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input, init) => {
    const url = String(input);
    if (url.startsWith('https://en.wikipedia.org/')) {
      return new Response(JSON.stringify({ title: 'Novel Client Test', description: 'catalog entry' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.startsWith('https://www.wikidata.org/')) {
      return new Response(JSON.stringify({ search: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url === 'https://api.vndb.org/kana/vn' && init?.method === 'POST') {
      return new Response(JSON.stringify({ results: [{ title: 'Novel Client Test' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.startsWith('https://kitsu.io/') || url.startsWith('https://itunes.apple.com/')) {
      return new Response(JSON.stringify(url.startsWith('https://kitsu.io/') ? { data: [] } : { results: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    throw new Error(`Unexpected external request: ${url}`);
  }) as typeof fetch;

  try {
    const result = await classifyGuessFromBrowserSources(
      'vndb_client_character',
      ['novel_client_test'],
    );
    assert.equal(result?.type, 'visual_novel');
    assert.equal(result?.source, 'vndb');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('браузер классифицирует точные совпадения из Kitsu и iTunes', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input, init) => {
    const url = String(input);
    if (url.startsWith('https://en.wikipedia.org/')) {
      return new Response(JSON.stringify({ title: 'Unclassified Catalog Entry', description: 'catalog entry' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.startsWith('https://www.wikidata.org/')) {
      return new Response(JSON.stringify({ search: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url === 'https://api.vndb.org/kana/vn' && init?.method === 'POST') {
      return new Response(JSON.stringify({ results: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.startsWith('https://kitsu.io/api/edge/anime')) {
      const title = new URL(url).searchParams.get('filter[text]') === 'kitsu client test'
        ? 'Kitsu Client Test'
        : 'Other Anime';
      return new Response(JSON.stringify({
        data: [{ attributes: { canonicalTitle: title, titles: {} } }],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (url.startsWith('https://kitsu.io/api/edge/manga')) {
      return new Response(JSON.stringify({ data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.startsWith('https://itunes.apple.com/')) {
      const term = new URL(url).searchParams.get('term');
      const title = term === 'itunes client test' ? 'iTunes Client Test' : 'Other App';
      return new Response(JSON.stringify({
        results: [{ trackName: title, primaryGenreName: 'Games', genres: ['Games'] }],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    throw new Error(`Unexpected external request: ${url}`);
  }) as typeof fetch;

  try {
    const kitsuResult = await classifyGuessFromBrowserSources(
      'kitsu_client_test_character',
      ['kitsu_client_test'],
    );
    const itunesResult = await classifyGuessFromBrowserSources(
      'itunes_client_test_character',
      ['itunes_client_test'],
    );
    assert.equal(kitsuResult?.type, 'anime');
    assert.equal(kitsuResult?.source, 'kitsu');
    assert.equal(itunesResult?.type, 'game');
    assert.equal(itunesResult?.source, 'itunes');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('браузер использует AniList для персонажа без copyright-тегов', async () => {
  const originalFetch = globalThis.fetch;
  const requestedUrls: string[] = [];
  globalThis.fetch = (async (input) => {
    const url = String(input);
    requestedUrls.push(url);
    if (url.startsWith('https://danbooru.donmai.us/')) {
      return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (url.startsWith('https://graphql.anilist.co')) {
      return new Response(JSON.stringify({
        data: {
          Page: {
            characters: [{
              name: { full: 'AniList Client Test Character', native: null },
              media: {
                nodes: [{
                  title: { english: 'AniList Client Test Anime', romaji: null },
                  type: 'ANIME',
                }],
              },
            }],
          },
        },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    throw new Error(`Unexpected external request: ${url}`);
  }) as typeof fetch;

  try {
    const result = await classifyGuessFromBrowserSources('anilist_client_test_character', []);
    assert.equal(result?.type, 'anime');
    assert.equal(result?.source, 'anilist_character_guess');
    assert.equal(requestedUrls.length, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('ошибка браузерного Wikipedia lookup приводит к Worker fallback', async () => {
  const originalFetch = globalThis.fetch;
  const requests: string[] = [];
  globalThis.fetch = (async (input) => {
    const url = String(input);
    requests.push(url);
    if (url.startsWith('https://en.wikipedia.org/')) {
      throw new TypeError('CORS blocked');
    }
    return new Response(JSON.stringify({
      ok: true,
      result: { type: 'game', title: 'Fallback Game', source: 'worker' },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;

  try {
    const outcome = await requestGuessClassification('fallback_character', ['fallback']);
    assert.equal(outcome.result?.title, 'Fallback Game');
    assert.equal(requests.filter((url) => url.startsWith('https://en.wikipedia.org/')).length, 1);
    assert.equal(requests.filter((url) => url.includes('/api/game/classify')).length, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('клиент не кэширует неизвестную классификацию и валидирует список комнат', async () => {
  const originalFetch = globalThis.fetch;
  const requests: string[] = [];
  globalThis.fetch = (async (input) => {
    const url = String(input);
    requests.push(url);
    const payload = IS_WEB && url.startsWith('https://en.wikipedia.org/')
      ? { title: 'Unknown Game', description: 'unknown catalog item' }
      : {
      ok: true,
      result: { type: 'unknown', title: null, source: 'none' },
      };
    return new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;

  try {
    await requestGuessClassification('unknown_character', ['unknown_game']);
    const wikipediaCallsAfterFirstLookup = requests.filter((url) => url.startsWith('https://en.wikipedia.org/')).length;
    assert.equal(wikipediaCallsAfterFirstLookup, IS_WEB ? 2 : 0);
    await requestGuessClassification('unknown_character', ['unknown_game']);
    assert.equal(requests.filter((url) => url.includes('/api/game/classify')).length, 2);
    assert.equal(
      requests.filter((url) => url.startsWith('https://en.wikipedia.org/')).length,
      wikipediaCallsAfterFirstLookup,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }

  const rooms = parseRoomDirectoryResponse({
    ok: true,
    rooms: [{
      id: 'ABCDE',
      hostName: 'Player',
      gameType: 'puzzle',
      mode: 'coop',
      players: 2,
      maxPlayers: 8,
      hasPassword: true,
    }],
  }, 'puzzle');
  assert.deepEqual(rooms, [{
    id: 'ABCDE',
    hostName: 'Player',
    gameType: 'puzzle',
    mode: 'coop',
    players: 2,
    maxPlayers: 8,
    hasPassword: true,
  }]);
  assert.throws(
    () => parseRoomDirectoryResponse({ ok: true, rooms: [{ id: '<script>', gameType: 'puzzle' }] }, 'puzzle'),
    /invalid_room_entry/,
  );
});

test('Danbooru уходит в cooldown после HTTP 403 и не спамит повторными запросами', async () => {
  const originalFetch = globalThis.fetch;
  let danbooruCalls = 0;
  globalThis.fetch = (async (input) => {
    const url = String(input);
    if (url.startsWith('https://danbooru.donmai.us/')) {
      danbooruCalls++;
      return new Response('Forbidden', { status: 403 });
    }
    if (url.startsWith('https://graphql.anilist.co')) {
      return new Response(JSON.stringify({ data: { Page: { characters: [] } } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response('{}', { status: 404 });
  }) as typeof fetch;

  try {
    await classifyGuessFromBrowserSources('cooldown_char_one', []);
    await classifyGuessFromBrowserSources('cooldown_char_two', []);
    assert.equal(danbooruCalls, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
