import { sleep } from './http.js';

var ANILIST_URL = "https://graphql.anilist.co";
var WIKIDATA_API = "https://www.wikidata.org/w/api.php";
var WIKIPEDIA_SUMMARY_URL = "https://en.wikipedia.org/api/rest_v1/page/summary/";
var DANBOORU_POSTS_URL = "https://danbooru.donmai.us/posts.json";
var STEAM_SEARCH_URL = "https://store.steampowered.com/api/storesearch/";
var KITSU_ANIME_URL = "https://kitsu.io/api/edge/anime";
var KITSU_MANGA_URL = "https://kitsu.io/api/edge/manga";
var VNDB_URL = "https://api.vndb.org/kana/vn";
var ITUNES_SEARCH_URL = "https://itunes.apple.com/search";
var WIKIDATA_HEADERS = { "User-Agent": "R34Gallery-GuessGame/1.0 (https://localhost; local-hobby-project)" };
var COMMON_HEADERS = { "User-Agent": "R34Gallery-GuessGame/1.0 (local hobby project)" };
var CHAR_QUERY = `
query ($search: String) {
  Page(perPage: 15) {
    characters(search: $search) {
      name { full native }
      media(perPage: 6) {
        nodes { title { romaji english } type }
      }
    }
  }
}`;
var MEDIA_QUERY = `
query ($search: String) {
  Media(search: $search) {
    type
    title { romaji english }
    synonyms
  }
}`;
var P31_QID_TO_CATEGORY = {
  Q63952888: "anime",
  Q20650540: "anime",
  Q220898: "anime",
  Q1107: "anime",
  Q21198342: "manga",
  Q74262765: "manga",
  Q754669: "manga",
  Q8274: "manga",
  Q689445: "visual_novel",
  Q1046788: "visual_novel",
  Q141546978: "game",
  Q7058673: "game",
  Q7889: "game",
  Q213369: "comic",
  Q7978994: "comic",
  Q14406742: "comic",
  Q1760610: "comic",
  Q838795: "comic",
  Q1004: "comic",
  Q117467246: "cartoon",
  Q581714: "cartoon",
  Q202866: "cartoon",
  Q196600: "franchise",
  Q747381: "franchise"
};
var WIKIDATA_EXACT_LABELS = [
  ["anime television series", "anime"],
  ["anime film", "anime"],
  ["original video animation", "anime"],
  ["anime", "anime"],
  ["manga series", "manga"],
  ["manhwa series", "manga"],
  ["manhua", "manga"],
  ["manga", "manga"],
  ["visual novel", "visual_novel"],
  ["eroge", "visual_novel"],
  ["video game franchise", "game"],
  ["video game series", "game"],
  ["video game", "game"],
  ["web comic", "comic"],
  ["webcomic", "comic"],
  ["webtoon", "comic"],
  ["comic book series", "comic"],
  ["comic book", "comic"],
  ["comic strip", "comic"],
  ["comics", "comic"],
  ["comic", "comic"],
  ["animated television series", "cartoon"],
  ["animated series", "cartoon"],
  ["animated film", "cartoon"],
  ["animated sitcom", "cartoon"],
  ["media franchise", "franchise"],
  ["franchise", "franchise"],
  ["light novel", "franchise"]
];
var WIKI_SMALL_WORDS = /* @__PURE__ */ new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "but",
  "by",
  "for",
  "in",
  "nor",
  "of",
  "on",
  "or",
  "the",
  "to",
  "up",
  "yet",
  "no",
  "ni",
  "wa",
  "de"
]);
var WIKI_DESC_RULES = [
  [/\b(?:visual novel|eroge)\b/, "visual_novel"],
  [/\banime\b/, "anime"],
  [/\b(?:manga|manhwa|manhua)\b/, "manga"],
  [/\b(?:webcomic|web comic|webtoon|comic book|comic strip|comic series|graphic novel|marvel comics|dc comics)\b/, "comic"],
  [/\b(?:animated (?:television |web |musical |comedy |fantasy |action )?(?:series|sitcom|film|movie|comedy)|adult animated|animation media franchise|web animation)\b/, "cartoon"],
  [/\b(?:video game|computer game|action role-playing(?: game)?|role-playing(?: video)? game|action game|first-person shooter|third-person shooter|shooter|platformer|fighting game|gacha game|mobile game|strategy game|survival horror|battle royale|adventure game|horror game|rhythm game|sandbox game|simulation game|puzzle game|indie game|open-world|metroidvania|roguelike|roguelite|hack and slash|mo?ba)\b/, "game"],
  [/\b(?:light novel|media franchise|entertainment franchise|multimedia franchise|multimedia project)\b/, "franchise"]
];
var WIKI_REJECT_DESC_RE = /\b(?:disambiguation|chemical|garment|clothing|soundtrack|album|extended play|ep|song|island|city|country|species|actor|actress|singer|author|artist|politician|footballer|episode)\b|\bsingle\b(?!-player|\s+player)|(?<!first-)(?<!third-)(?<!first\s)(?<!third\s)\bperson\b(?!-shooter|\s+(?:shooter|game|perspective|view|action))/;
var ORIGINAL_TAGS = /* @__PURE__ */ new Set([
  "original",
  "original character",
  "original characters",
  "oc",
  "ocs"
]);
var META_COPYRIGHT_TAGS = /* @__PURE__ */ new Set([
  ...ORIGINAL_TAGS,
  "crossover",
  "crossover pairing",
  "parody",
  "fanart",
  "fan art",
  "fanmade",
  "au",
  "alternate universe",
  "meme",
  "memes",
  "nsfw",
  "real life",
  "no copyright",
  "unknown",
  "misc",
  "other",
  "doujinshi",
  "webcomic",
  "comic",
  "manga",
  "anime",
  "video game",
  "video games",
  "game",
  "games"
]);
var REQUEST_TIMEOUT_MS = 3500;
var RETRIES = 1;
var RETRY_BACKOFF_MS = 400;
var MAX_WIKIDATA_TAGS = 2;
var MAX_DANBOORU_CACHE = 1e3;
var THROTTLE_INTERVALS = {
  anilist: 700,
  wikidata: 700,
  wikipedia: 250,
  danbooru: 300,
  steam: 400,
  kitsu: 300,
  vndb: 350,
  itunes: 250
};
var lastCall = /* @__PURE__ */ new Map();
var p31LabelCache = /* @__PURE__ */ new Map();
var danbooruCache = /* @__PURE__ */ new Map();
async function throttle(service) {
  const interval = THROTTLE_INTERVALS[service] || 0;
  if (!interval) return;
  const now = Date.now();
  const last = lastCall.get(service) || 0;
  const wait = last + interval - now;
  lastCall.set(service, now + Math.max(0, wait));
  if (wait > 0) await sleep(wait);
}
async function requestWithRetry(method, url, service, { params, headers, jsonBody, body, retries = RETRIES } = {}) {
  let target = url;
  if (params) {
    const parsed = new URL(url);
    Object.entries(params).forEach(([key, value]) => parsed.searchParams.set(key, String(value)));
    target = parsed.toString();
  }
  const init = { method, headers: { ...headers || {} } };
  if (jsonBody !== void 0) {
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(jsonBody);
  } else if (body !== void 0) {
    init.body = body;
  }
  for (let attempt = 0; attempt <= retries; attempt++) {
    await throttle(service);
    let resp = null;
    try {
      resp = await fetch(target, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    } catch {
      resp = null;
    }
    if (resp && resp.status === 200) return resp;
    if (resp && resp.status === 404) return null;
    if (attempt < retries) {
      const delay = RETRY_BACKOFF_MS * (attempt + 1) * (resp && resp.status === 429 ? 2 : 1);
      await sleep(delay);
    }
  }
  return null;
}
async function readJsonBody(resp) {
  try {
    return await resp.json();
  } catch {
    return null;
  }
}
function normalize(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function stripParenSuffix(tag) {
  return String(tag || "").replace(/_?\([^)]*\)\s*$/, "").replace(/_/g, " ").trim();
}
function extractParenHint(tag) {
  const match = /\(([^)]+)\)\s*$/.exec(String(tag || ""));
  if (!match) return "";
  return normalize(match[1].replace(/_/g, " "));
}
function hintMatchScore(hint, normTag) {
  if (!hint || !normTag) return 0;
  if (normTag === hint) return 3;
  const hintWords = hint.split(" ").filter((word) => word.length >= 2);
  const tagWords = normTag.split(" ").filter((word) => word.length >= 2);
  if (!hintWords.length || !tagWords.length) return 0;
  if (normTag.startsWith(`${hint} `) || hint.startsWith(`${normTag} `)) return 2;
  const tagSet = new Set(tagWords);
  if (hintWords.every((word) => tagSet.has(word))) return 2;
  const hintSet = new Set(hintWords);
  if (tagWords.length >= 2 && tagWords.every((word) => hintSet.has(word))) return 1;
  return 0;
}
function prioritizeCopyrightTags(characterTag, copyrightTags) {
  const hint = extractParenHint(characterTag);
  if (!hint || !copyrightTags.length) return { tags: [...copyrightTags], matched: false };
  let matched = false;
  const scored = copyrightTags.map((tag, index) => {
    const score = hintMatchScore(hint, normalize(String(tag).replace(/_/g, " ")));
    if (score > 0) matched = true;
    return { tag, index, score };
  });
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return { tags: scored.map((item) => item.tag), matched };
}
function characterNameMatches(character, queryNorm) {
  if (!queryNorm) return false;
  const name = character && character.name || {};
  const queryWords = queryNorm.split(" ");
  for (const candidate of [name.full, name.native]) {
    const candidateNorm = normalize(candidate);
    if (!candidateNorm) continue;
    if (candidateNorm === queryNorm) return true;
    const candidateWords = new Set(candidateNorm.split(" "));
    if (queryWords.length && queryWords.every((word) => candidateWords.has(word))) return true;
  }
  return false;
}
function titleIsExact(candidate, query) {
  const queryNorm = normalize(query);
  if (!queryNorm || !candidate) return false;
  const candidateNorm = normalize(candidate);
  if (candidateNorm === queryNorm) return true;
  const head = normalize(String(candidate).split(/[:–—-]/)[0]);
  return Boolean(head) && head === queryNorm;
}
function titleMatchesCopyright(titleObj, copyrightNorms) {
  if (!copyrightNorms.length) return false;
  for (const candidate of [titleObj.romaji, titleObj.english]) {
    if (!candidate) continue;
    const candidateNorm = normalize(candidate);
    const head = normalize(String(candidate).split(/[:–—-]/)[0]);
    if (!candidateNorm) continue;
    const candidateWords = candidateNorm.split(" ");
    for (const expected of copyrightNorms) {
      if (!expected) continue;
      if (candidateNorm === expected || head && head === expected) return true;
      if (expected.length < 4 || candidateNorm.length < 4) continue;
      const expectedWords = expected.split(" ");
      if (expectedWords.length >= 2 && expectedWords.every((word) => candidateWords.includes(word))) return true;
      if (candidateWords.length >= 2 && candidateWords.every((word) => expectedWords.includes(word))) return true;
    }
  }
  return false;
}
function wikiTitleCase(rawName) {
  const cleaned = String(rawName || "").replace(/_/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  const parts = cleaned.split(/([/:])/);
  const out = parts.map((part) => {
    if (part === "/" || part === ":") return part;
    return part.split(" ").map((word, index) => {
      if (!word) return "";
      const low = word.toLowerCase();
      if (index > 0 && WIKI_SMALL_WORDS.has(low)) return low;
      if (word === word.toUpperCase() && word.length <= 4) return word;
      return word.split("-").map((segment) => segment.slice(0, 1).toUpperCase() + segment.slice(1)).join("-");
    }).join(" ");
  });
  return out.join("");
}
function wikipediaDescCategory(description) {
  if (!description) return null;
  const desc = String(description).toLowerCase();
  if (WIKI_REJECT_DESC_RE.test(desc)) return null;
  let bestCategory = null;
  let bestIndex = Infinity;
  for (const [pattern, category] of WIKI_DESC_RULES) {
    const match = pattern.exec(desc);
    if (match && match.index < bestIndex) {
      bestIndex = match.index;
      bestCategory = category;
    }
  }
  return bestCategory;
}
async function wikipediaClassify(name) {
  const raw = String(name || "").replace(/_/g, " ").trim();
  if (!raw) return null;
  const candidates = [];
  const titleCased = wikiTitleCase(raw);
  const simpleCased = raw.slice(0, 1).toUpperCase() + raw.slice(1);
  for (const candidate of [titleCased, simpleCased]) {
    if (candidate && !candidates.includes(candidate)) candidates.push(candidate);
  }
  for (const candidate of candidates) {
    const slug = encodeURIComponent(candidate.replace(/ /g, "_"));
    const resp = await requestWithRetry("GET", WIKIPEDIA_SUMMARY_URL + slug, "wikipedia", { retries: 0, headers: WIKIDATA_HEADERS });
    if (!resp) continue;
    const data = await readJsonBody(resp) || {};
    if (data.type === "disambiguation") return null;
    const title = String(data.title || "").trim();
    const description = String(data.description || "").trim();
    const category = wikipediaDescCategory(description);
    if (category && title) return { type: category, title, source: "wikipedia" };
    continue;
  }
  return null;
}
async function wikidataClassify(name) {
  const wikiHit = await wikipediaClassify(name);
  if (wikiHit) return wikiHit;
  const resp = await requestWithRetry("GET", WIKIDATA_API, "wikidata", {
    params: {
      action: "wbsearchentities",
      search: name,
      language: "en",
      format: "json",
      limit: 5,
      type: "item"
    },
    headers: WIKIDATA_HEADERS
  });
  if (!resp) return null;
  const searchData = await readJsonBody(resp) || {};
  const hits = Array.isArray(searchData.search) ? searchData.search : [];
  if (!hits.length) return null;
  const matchedHits = hits.filter((hit) => {
    if (!hit || !hit.id) return false;
    if (titleIsExact(hit.label, name)) return true;
    const matchText = hit.match && hit.match.text;
    return Boolean(matchText && titleIsExact(matchText, name));
  });
  if (!matchedHits.length) return null;
  matchedHits.sort((a, b) => {
    const aMedia = wikipediaDescCategory(a.description || "") ? 1 : 0;
    const bMedia = wikipediaDescCategory(b.description || "") ? 1 : 0;
    if (aMedia !== bMedia) return bMedia - aMedia;
    const aExact = normalize(a.label) === normalize(name) ? 1 : 0;
    const bExact = normalize(b.label) === normalize(name) ? 1 : 0;
    return bExact - aExact;
  });
  const qids = matchedHits.slice(0, 3).map((hit) => hit.id);
  const searchTitles = {};
  const searchDescs = {};
  matchedHits.forEach((hit) => {
    searchTitles[hit.id] = hit.label;
    searchDescs[hit.id] = hit.description || "";
  });
  for (const qid of qids) {
    const category = wikipediaDescCategory(searchDescs[qid] || "");
    if (category) return { type: category, title: searchTitles[qid] || name, source: "wikidata" };
  }
  const entityResp = await requestWithRetry("GET", WIKIDATA_API, "wikidata", {
    params: { action: "wbgetentities", ids: qids.join("|"), props: "labels|claims", languages: "en", format: "json" },
    headers: WIKIDATA_HEADERS
  });
  if (!entityResp) return null;
  const entityData = await readJsonBody(entityResp) || {};
  const entities = entityData.entities || {};
  const unknownP31 = /* @__PURE__ */ new Set();
  const candidateP31 = {};
  const candidateTitle = {};
  for (const qid of qids) {
    const entity = entities[qid] || {};
    const labels = entity.labels || {};
    candidateTitle[qid] = searchTitles[qid] || (labels.en || {}).value || null;
    const p31 = [];
    const claims = (entity.claims || {}).P31 || [];
    for (const claim of claims) {
      try {
        const p31Qid = claim.mainsnak.datavalue.value.id;
        if (!p31Qid) continue;
        p31.push(p31Qid);
        if (!(p31Qid in P31_QID_TO_CATEGORY) && !p31LabelCache.has(p31Qid)) unknownP31.add(p31Qid);
      } catch {
      }
    }
    candidateP31[qid] = p31;
  }
  for (const qid of qids) {
    for (const pq of candidateP31[qid] || []) {
      const category = P31_QID_TO_CATEGORY[pq];
      if (category) return { type: category, title: candidateTitle[qid] || name, source: "wikidata" };
    }
  }
  if (unknownP31.size) {
    const labelResp = await requestWithRetry("GET", WIKIDATA_API, "wikidata", {
      params: { action: "wbgetentities", ids: Array.from(unknownP31).slice(0, 50).join("|"), props: "labels", languages: "en", format: "json" },
      headers: WIKIDATA_HEADERS
    });
    if (!labelResp) return null;
    const labelData = await readJsonBody(labelResp) || {};
    const labelEntities = labelData.entities || {};
    Object.entries(labelEntities).forEach(([pq, entity]) => {
      const labels = entity && entity.labels || {};
      p31LabelCache.set(pq, String((labels.en || {}).value || "").toLowerCase());
    });
  }
  for (const qid of qids) {
    const labels = new Set((candidateP31[qid] || []).map((pq) => p31LabelCache.get(pq) || "").filter(Boolean));
    if (!labels.size) continue;
    for (const [exactLabel, category] of WIKIDATA_EXACT_LABELS) {
      if (labels.has(exactLabel)) return { type: category, title: candidateTitle[qid] || name, source: "wikidata" };
    }
  }
  return null;
}
async function danbooruCopyrights(characterTag) {
  if (!characterTag) return [];
  const tagKey = String(characterTag).trim().toLowerCase().replace(/ /g, "_");
  if (!tagKey || ORIGINAL_TAGS.has(normalize(tagKey))) return [];
  if (danbooruCache.has(tagKey)) return [...danbooruCache.get(tagKey)];
  const resp = await requestWithRetry("GET", DANBOORU_POSTS_URL, "danbooru", {
    retries: 0,
    params: { tags: tagKey, limit: 6 },
    headers: COMMON_HEADERS
  });
  if (!resp) return [];
  const posts = await readJsonBody(resp);
  if (!Array.isArray(posts) || !posts.length) {
    if (danbooruCache.size < MAX_DANBOORU_CACHE) danbooruCache.set(tagKey, []);
    return [];
  }
  const counts = /* @__PURE__ */ new Map();
  let total = 0;
  for (const post of posts) {
    if (!post || typeof post !== "object") continue;
    const rawCopyright = String(post.tag_string_copyright || "").trim();
    if (!rawCopyright) continue;
    const seen = /* @__PURE__ */ new Set();
    for (const ct of rawCopyright.split(/\s+/)) {
      const norm = normalize(ct.replace(/_/g, " "));
      if (!norm || META_COPYRIGHT_TAGS.has(norm) || seen.has(ct)) continue;
      seen.add(ct);
      counts.set(ct, (counts.get(ct) || 0) + 1);
    }
    if (seen.size) total += 1;
  }
  let consensus = [];
  if (total >= 1 && counts.size) {
    const minHits = total === 1 ? 1 : Math.max(2, Math.floor(total * 0.6));
    consensus = Array.from(counts.entries()).filter(([, count]) => count >= minHits).sort((a, b) => b[1] - a[1] || a[0].length - b[0].length || a[0].localeCompare(b[0])).slice(0, 3).map(([tag]) => tag);
  }
  if (danbooruCache.size < MAX_DANBOORU_CACHE) danbooruCache.set(tagKey, consensus);
  return [...consensus];
}
async function steamClassify(name) {
  const resp = await requestWithRetry("GET", STEAM_SEARCH_URL, "steam", {
    params: { term: name, cc: "us", l: "en" },
    headers: COMMON_HEADERS
  });
  if (!resp) return null;
  const data = await readJsonBody(resp) || {};
  const items = Array.isArray(data.items) ? data.items : [];
  for (const item of items.slice(0, 6)) {
    if (item && item.name && titleIsExact(item.name, name)) {
      return { type: "game", title: item.name, source: "steam" };
    }
  }
  return null;
}
async function itunesGameClassify(name) {
  const resp = await requestWithRetry("GET", ITUNES_SEARCH_URL, "itunes", {
    retries: 0,
    params: { term: name, entity: "software", country: "us", limit: 5 },
    headers: COMMON_HEADERS
  });
  if (!resp) return null;
  const data = await readJsonBody(resp) || {};
  const items = Array.isArray(data.results) ? data.results : [];
  for (const item of items) {
    if (!item) continue;
    const genre = String(item.primaryGenreName || "").toLowerCase();
    const genres = Array.isArray(item.genres) ? item.genres.map((g) => String(g).toLowerCase()) : [];
    if (genre !== "games" && !genres.includes("games")) continue;
    if (item.trackName && titleIsExact(item.trackName, name)) {
      return { type: "game", title: item.trackName, source: "itunes" };
    }
  }
  return null;
}
async function kitsuClassify(name) {
  for (const [url, category] of [[KITSU_ANIME_URL, "anime"], [KITSU_MANGA_URL, "manga"]]) {
    const resp = await requestWithRetry("GET", url, "kitsu", {
      params: { "filter[text]": name, "page[limit]": 5 },
      headers: COMMON_HEADERS
    });
    if (!resp) continue;
    const data = await readJsonBody(resp) || {};
    const items = Array.isArray(data.data) ? data.data : [];
    for (const item of items) {
      const attrs = item && item.attributes || {};
      const titles = attrs.titles || {};
      const candidates = [attrs.canonicalTitle, titles.en, titles.en_jp, titles.ja_jp];
      const matched = candidates.find((candidate) => candidate && titleIsExact(candidate, name));
      if (matched) {
        return { type: category, title: attrs.canonicalTitle || matched, source: "kitsu" };
      }
    }
  }
  return null;
}
async function vndbClassify(name) {
  const resp = await requestWithRetry("POST", VNDB_URL, "vndb", {
    jsonBody: { filters: ["search", "=", name], fields: "title", results: 5 },
    headers: COMMON_HEADERS
  });
  if (!resp) return null;
  const data = await readJsonBody(resp) || {};
  const results = Array.isArray(data.results) ? data.results : [];
  for (const item of results) {
    if (item && item.title && titleIsExact(item.title, name)) {
      return { type: "visual_novel", title: item.title, source: "vndb" };
    }
  }
  return null;
}
async function runParallelSources(query) {
  const sources = [
    ["vndb", vndbClassify],
    ["steam", steamClassify],
    ["kitsu", kitsuClassify],
    ["itunes", itunesGameClassify]
  ];
  const results = await Promise.all(
    sources.map(async ([, fn]) => {
      try {
        return await fn(query);
      } catch {
        return null;
      }
    })
  );
  for (const result of results) {
    if (result) return result;
  }
  return null;
}
async function anilistCharacterSearch(name) {
  const resp = await requestWithRetry("POST", ANILIST_URL, "anilist", {
    jsonBody: { query: CHAR_QUERY, variables: { search: name } }
  });
  if (!resp) return null;
  const data = await readJsonBody(resp);
  return (((data || {}).data || {}).Page || {}).characters || [];
}
async function anilistMediaSearch(name) {
  const resp = await requestWithRetry("POST", ANILIST_URL, "anilist", {
    jsonBody: { query: MEDIA_QUERY, variables: { search: name } }
  });
  if (!resp) return null;
  const data = await readJsonBody(resp);
  return ((data || {}).data || {}).Media || null;
}
async function classify(characterTag, copyrightTags) {
  const rawTags = (copyrightTags || []).filter((tag) => typeof tag === "string" && tag.trim());
  const onlyOriginal = rawTags.length > 0 && rawTags.every((tag) => ORIGINAL_TAGS.has(normalize(tag.replace(/_/g, " "))));
  const realCopyrightTags = rawTags.filter((tag) => !META_COPYRIGHT_TAGS.has(normalize(tag.replace(/_/g, " "))));
  if (onlyOriginal || characterTag && ORIGINAL_TAGS.has(normalize(characterTag))) {
    return { type: "original", title: null, source: "tag" };
  }
  let prioritized = prioritizeCopyrightTags(characterTag, realCopyrightTags);
  let activeCopyrightTags = prioritized.tags;
  const hintMatched = prioritized.matched;
  if (characterTag && (!activeCopyrightTags.length || activeCopyrightTags.length > 1 && !hintMatched)) {
    const danbooruTags = await danbooruCopyrights(characterTag);
    if (danbooruTags.length) {
      const existingNorms = new Set(activeCopyrightTags.map((tag) => normalize(tag.replace(/_/g, " "))));
      const merged = [...danbooruTags];
      const mergedNorms = new Set(danbooruTags.map((tag) => normalize(tag.replace(/_/g, " "))));
      for (const tag of activeCopyrightTags) {
        const norm = normalize(tag.replace(/_/g, " "));
        if (!mergedNorms.has(norm)) {
          merged.push(tag);
          mergedNorms.add(norm);
        }
      }
      const danbooruInExisting = danbooruTags.some((tag) => existingNorms.has(normalize(tag.replace(/_/g, " "))));
      if (!existingNorms.size || danbooruInExisting || !hintMatched) {
        activeCopyrightTags = merged;
      }
    }
  }
  const limitedTags = activeCopyrightTags.slice(0, MAX_WIKIDATA_TAGS);
  const copyrightNorms = activeCopyrightTags.filter(Boolean).map((tag) => normalize(tag.replace(/_/g, " ")));
  for (const rawTag of limitedTags) {
    const result = await wikidataClassify(rawTag.replace(/_/g, " "));
    if (result) return result;
  }
  for (const rawTag of limitedTags) {
    const result = await runParallelSources(rawTag.replace(/_/g, " "));
    if (result) return result;
  }
  if (characterTag) {
    const queryName = stripParenSuffix(characterTag);
    const queryNorm = normalize(queryName);
    if (queryName && queryNorm) {
      const characters = await anilistCharacterSearch(queryName);
      if (characters && characters.length) {
        for (const character of characters) {
          if (!characterNameMatches(character, queryNorm)) continue;
          const nodes = (character.media || {}).nodes || [];
          for (const node of nodes) {
            const title = node.title || {};
            if (titleMatchesCopyright(title, copyrightNorms)) {
              return {
                type: String(node.type || "").toLowerCase() || "other",
                title: title.english || title.romaji,
                source: "anilist_character"
              };
            }
          }
        }
        if (!copyrightNorms.length) {
          for (const character of characters) {
            if (!characterNameMatches(character, queryNorm)) continue;
            const nodes = (character.media || {}).nodes || [];
            for (const node of nodes) {
              const title = node.title || {};
              const name = title.english || title.romaji;
              if (name) {
                return {
                  type: String(node.type || "").toLowerCase() || "other",
                  title: name,
                  source: "anilist_character_guess"
                };
              }
            }
          }
        }
      }
    }
  }
  for (const rawTag of limitedTags) {
    const query = rawTag.replace(/_/g, " ");
    const media = await anilistMediaSearch(query);
    if (media) {
      const title = media.title || {};
      const candidates = [title.english, title.romaji, ...media.synonyms || []];
      const matchedTitle = candidates.find((candidate) => candidate && titleIsExact(candidate, query));
      if (matchedTitle) {
        return {
          type: String(media.type || "").toLowerCase() || "other",
          title: title.english || title.romaji || matchedTitle,
          source: "anilist_media"
        };
      }
    }
  }
  return { type: "unknown", title: null, source: "none" };
}
function normalizedCopyrightTags(copyrightTags) {
  const set = /* @__PURE__ */ new Set();
  for (const tag of copyrightTags || []) {
    if (typeof tag !== "string") continue;
    const norm = normalize(tag.replace(/_/g, " "));
    if (norm && !META_COPYRIGHT_TAGS.has(norm)) set.add(norm);
  }
  return Array.from(set).sort();
}
function cacheKeyFor(characterTag, copyrightTags) {
  const franchiseTags = normalizedCopyrightTags(copyrightTags);
  if (franchiseTags.length) return `v2:franchise:${franchiseTags.join("|")}`;
  const character = normalize(stripParenSuffix(characterTag));
  return `v2:character:${character || String(characterTag || "").trim().toLowerCase()}`;
}
function characterCacheKeyFor(characterTag, copyrightTags) {
  const franchiseTags = normalizedCopyrightTags(copyrightTags);
  const character = normalize(stripParenSuffix(characterTag)) || String(characterTag || "").trim().toLowerCase();
  if (franchiseTags.length) return `v2:character:${character}|copyright:${franchiseTags.join("|")}`;
  return `v2:character:${character}`;
}
async function classifyEntry(characterTag, copyrightTags) {
  try {
    return await classify(characterTag, copyrightTags);
  } catch (error) {
    return {
      type: "unknown",
      title: null,
      source: "none",
      failed: true,
      error: String(error && error.message || error)
    };
  }
}

export { cacheKeyFor, characterCacheKeyFor, classifyEntry };
