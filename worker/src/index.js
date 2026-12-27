import { CORS_HEADERS, json, readJson } from './http.js';
import { cacheKeyFor, characterCacheKeyFor, classifyEntry } from './classify.js';
import { handleRooms } from './rooms.js';

var MAX_PREFETCH_ITEMS = 24;
function readRequestEntry(data) {
  const characterTag = String(data && data.characterTag || "").trim();
  let copyrightTags = data && data.copyrightTags || [];
  if (!Array.isArray(copyrightTags)) copyrightTags = [];
  copyrightTags = copyrightTags.filter((tag) => tag).map((tag) => String(tag).trim());
  return { characterTag, copyrightTags };
}
async function readCached(db, cacheKey, characterCacheKey) {
  if (!db) return null;
  try {
    const result = await db.prepare("SELECT cache_key, result FROM classification_cache WHERE cache_key IN (?, ?)").bind(cacheKey, characterCacheKey).all();
    const rows = result && result.results || [];
    const byKey = new Map(rows.map((row) => [row.cache_key, row]));
    let cached = null;
    const direct = byKey.get(cacheKey);
    if (direct && !(cacheKey !== characterCacheKey && ["unknown", "original"].includes(JSON.parse(direct.result).type))) {
      cached = JSON.parse(direct.result);
    }
    if (!cached) {
      const byCharacter = byKey.get(characterCacheKey);
      if (byCharacter) cached = JSON.parse(byCharacter.result);
    }
    return cached;
  } catch {
    return null;
  }
}
async function storeCached(db, result, cacheKey, characterCacheKey) {
  if (!db || !result || result.degraded || result.failed) return;
  try {
    const resultKey = ["unknown", "original"].includes(result.type) ? characterCacheKey : cacheKey;
    const now = Math.floor(Date.now() / 1e3);
    await db.prepare("INSERT INTO classification_cache (cache_key, result, updated_at) VALUES (?, ?, ?) ON CONFLICT(cache_key) DO UPDATE SET result = excluded.result, updated_at = excluded.updated_at").bind(resultKey, JSON.stringify(result), now).run();
  } catch {
  }
}
async function handleClassify(request, env) {
  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  const data = await readJson(request);
  const { characterTag, copyrightTags } = readRequestEntry(data);
  if (!characterTag && !copyrightTags.length) {
    return json({ ok: false, error: "characterTag or copyrightTags required" }, 400);
  }
  const cacheKey = cacheKeyFor(characterTag, copyrightTags);
  const characterCacheKey = characterCacheKeyFor(characterTag, copyrightTags);
  const cached = await readCached(env.DB, cacheKey, characterCacheKey);
  if (cached) return json({ ok: true, result: { ...cached, cached: true } });
  const result = await classifyEntry(characterTag, copyrightTags);
  await storeCached(env.DB, result, cacheKey, characterCacheKey);
  return json({ ok: true, result: { ...result, cached: false } });
}
async function handlePrefetch(request, env, ctx) {
  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  const data = await readJson(request);
  if (!Array.isArray(data.items)) return json({ ok: false, error: "items must be a list" }, 400);
  const tasks = [];
  for (const item of data.items.slice(0, MAX_PREFETCH_ITEMS)) {
    if (!item || typeof item !== "object") continue;
    const { characterTag, copyrightTags } = readRequestEntry(item);
    if (!characterTag && !copyrightTags.length) continue;
    tasks.push({ characterTag, copyrightTags });
  }
  let queued = 0;
  const work = [];
  for (const task of tasks) {
    const cacheKey = cacheKeyFor(task.characterTag, task.copyrightTags);
    const characterCacheKey = characterCacheKeyFor(task.characterTag, task.copyrightTags);
    const cached = await readCached(env.DB, cacheKey, characterCacheKey);
    if (cached) continue;
    queued += 1;
    work.push((async () => {
      const result = await classifyEntry(task.characterTag, task.copyrightTags);
      await storeCached(env.DB, result, cacheKey, characterCacheKey);
    })());
  }
  if (work.length) ctx.waitUntil(Promise.all(work).catch(() => {
  }));
  return json({ ok: true, queued });
}
var index_default = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });
    try {
      if (url.pathname === "/api/game/classify") return await handleClassify(request, env);
      if (url.pathname === "/api/game/prefetch") return await handlePrefetch(request, env, ctx);
      if (url.pathname.startsWith("/api/rooms/")) return await handleRooms(request, env, url);
      if (url.pathname === "/") return json({ ok: true, service: "rule34-gallery-api" });
      return json({ ok: false, error: "not_found" }, 404);
    } catch (error) {
      return json({ ok: false, error: String(error && error.message || error) }, 500);
    }
  }
};
export {
  index_default as default
};
