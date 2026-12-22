import re
import time
import threading
import urllib.parse
import requests
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from flask import Blueprint, request, jsonify
from handlers.core_utils import (
    load_character_franchise_cache, save_character_franchise_cache
)

game_bp = Blueprint('game_bp', __name__)

_cache = {
    key: value
    for key, value in load_character_franchise_cache().items()
    if not (
        key.startswith('v2:franchise:')
        and isinstance(value, dict)
        and value.get('type') in ('unknown', 'original')
    )
}
_cache_lock = threading.RLock()

# Троттлинг внешних вызовов — РАЗДЕЛЬНЫЙ по сервисам. Раньше здесь был один общий
# интервал 0.7с на AniList и Wikidata вместе, и он был главной причиной того, что
# франшиза под персонажем появлялась спустя секунды: классификация через Wikidata
# — это цепочка из ЧЕТЫРЁХ последовательных запросов (поиск сущности → её claims →
# метки P31), то есть почти три секунды ожидания на ровном месте, и это только для
# одного copyright-тега одного персонажа.
#
# Жёсткий публичный лимит на самом деле у AniList (для неавторизованных запросов),
# а не у Wikidata — её API спокойно терпит несколько запросов в секунду от клиента
# с честным User-Agent (он тут выставлен). Поэтому у каждого сервиса теперь свой
# интервал и свой замок: медленный AniList больше не тормозит быструю Wikidata.
# ВАЖНО: не уменьшать. Пробовал 0.2с и 0.35с — Wikidata начинает отвечать HTTP 429,
# включается ретрай с backoff, и классификация выходит В РАЗЫ медленнее (12-15с
# против 2-3с), а не быстрее. Хуже того, после отказа Wikidata код проваливается
# на AniList, который для игровых франшиз возвращает мангу/аниме-адаптацию вместо
# самой игры — то есть гонка за скоростью здесь ломает и корректность.
# Ускорение достигается прогревом кэша (/api/game/prefetch), а не темпом запросов.
ANILIST_MIN_INTERVAL = 0.7   # seconds
WIKIDATA_MIN_INTERVAL = 0.7  # seconds (не уменьшать — при 0.2-0.35с Wikidata даёт HTTP 429)
WIKIPEDIA_MIN_INTERVAL = 0.25
DANBOORU_MIN_INTERVAL = 0.3
STEAM_MIN_INTERVAL = 0.4     # seconds
KITSU_MIN_INTERVAL = 0.3     # seconds
VNDB_MIN_INTERVAL = 0.35     # seconds
ITUNES_MIN_INTERVAL = 0.25   # seconds

_throttle_state = {
    'anilist': {'last': 0.0, 'lock': threading.Lock(), 'interval': ANILIST_MIN_INTERVAL},
    'wikidata': {'last': 0.0, 'lock': threading.Lock(), 'interval': WIKIDATA_MIN_INTERVAL},
    'wikipedia': {'last': 0.0, 'lock': threading.Lock(), 'interval': WIKIPEDIA_MIN_INTERVAL},
    'danbooru': {'last': 0.0, 'lock': threading.Lock(), 'interval': DANBOORU_MIN_INTERVAL},
    'steam': {'last': 0.0, 'lock': threading.Lock(), 'interval': STEAM_MIN_INTERVAL},
    'kitsu': {'last': 0.0, 'lock': threading.Lock(), 'interval': KITSU_MIN_INTERVAL},
    'vndb': {'last': 0.0, 'lock': threading.Lock(), 'interval': VNDB_MIN_INTERVAL},
    'itunes': {'last': 0.0, 'lock': threading.Lock(), 'interval': ITUNES_MIN_INTERVAL},
}

# Сколько copyright-тегов поста реально прогоняем через внешние источники.
MAX_WIKIDATA_TAGS = 2

# Фоновый прогрев кэша и параллельный опрос профильных каталогов.
_prefetch_pool = ThreadPoolExecutor(max_workers=4)
_source_pool = ThreadPoolExecutor(max_workers=8)
_inflight = {}
_inflight_lock = threading.Lock()
_classification_context = threading.local()
_thread_local = threading.local()
MAX_PREFETCH_ITEMS = 24
CLASSIFICATION_REQUEST_TIMEOUT = 3.5
CLASSIFICATION_RETRIES = 1
CLASSIFICATION_RETRY_BACKOFF = 0.4
CLASSIFICATION_BUDGET_SECONDS = 8

ANILIST_URL = 'https://graphql.anilist.co'
WIKIDATA_API = 'https://www.wikidata.org/w/api.php'
WIKIPEDIA_SUMMARY_URL = 'https://en.wikipedia.org/api/rest_v1/page/summary/'
DANBOORU_POSTS_URL = 'https://danbooru.donmai.us/posts.json'
WIKIDATA_HEADERS = {'User-Agent': 'R34Gallery-GuessGame/1.0 (https://localhost; local-hobby-project)'}
COMMON_HEADERS = {'User-Agent': 'R34Gallery-GuessGame/1.0 (local hobby project)'}

STEAM_SEARCH_URL = 'https://store.steampowered.com/api/storesearch/'
KITSU_ANIME_URL = 'https://kitsu.io/api/edge/anime'
KITSU_MANGA_URL = 'https://kitsu.io/api/edge/manga'
VNDB_URL = 'https://api.vndb.org/kana/vn'
ITUNES_SEARCH_URL = 'https://itunes.apple.com/search'

CHAR_QUERY = '''
query ($search: String) {
  Page(perPage: 15) {
    characters(search: $search) {
      name { full native }
      media(perPage: 6) {
        nodes { title { romaji english } type }
      }
    }
  }
}
'''

MEDIA_QUERY = '''
query ($search: String) {
  Media(search: $search) {
    type
    title { romaji english }
    synonyms
  }
}
'''

# Проверенные QID свойств P31 (instance of) -> категория игры.
# Позволяет не делать третий последовательный HTTP-запрос в Wikidata.
P31_QID_TO_CATEGORY = {
    'Q63952888': 'anime',        # anime television series
    'Q20650540': 'anime',        # anime film
    'Q220898': 'anime',          # original video animation
    'Q1107': 'anime',            # anime
    'Q21198342': 'manga',        # manga series
    'Q74262765': 'manga',        # manhwa series
    'Q754669': 'manga',          # manhua
    'Q8274': 'manga',            # manga
    'Q689445': 'visual_novel',   # visual novel
    'Q1046788': 'visual_novel',  # eroge
    'Q141546978': 'game',        # video game franchise
    'Q7058673': 'game',          # video game series
    'Q7889': 'game',             # video game
    'Q213369': 'comic',          # webcomic
    'Q7978994': 'comic',         # webtoon
    'Q14406742': 'comic',        # comic book series
    'Q1760610': 'comic',         # comic book
    'Q838795': 'comic',          # comic strip
    'Q1004': 'comic',            # comic
    'Q117467246': 'cartoon',     # animated television series
    'Q581714': 'cartoon',        # animated series
    'Q202866': 'cartoon',        # animated film
    'Q196600': 'franchise',      # media franchise
    'Q747381': 'franchise',      # light novel
}

_p31_label_cache = {}
_p31_cache_lock = threading.Lock()
_danbooru_cache = {}
_danbooru_cache_lock = threading.Lock()
MAX_DANBOORU_CACHE = 1000

# ТОЧНОЕ (не по подстроке!) совпадение английского лейбла P31 (instance of) ->
# наша категория. Список проверяется по порядку, первое совпадение побеждает.
WIKIDATA_EXACT_LABELS = [
    ('anime television series', 'anime'),
    ('anime film', 'anime'),
    ('original video animation', 'anime'),
    ('anime', 'anime'),
    ('manga series', 'manga'),
    ('manhwa series', 'manga'),
    ('manhua', 'manga'),
    ('manga', 'manga'),
    ('visual novel', 'visual_novel'),
    ('eroge', 'visual_novel'),
    ('video game franchise', 'game'),
    ('video game series', 'game'),
    ('video game', 'game'),
    ('web comic', 'comic'),
    ('webcomic', 'comic'),
    ('webtoon', 'comic'),
    ('comic book series', 'comic'),
    ('comic book', 'comic'),
    ('comic strip', 'comic'),
    ('comics', 'comic'),
    ('comic', 'comic'),
    ('animated television series', 'cartoon'),
    ('animated series', 'cartoon'),
    ('animated film', 'cartoon'),
    ('animated sitcom', 'cartoon'),
    ('media franchise', 'franchise'),
    ('franchise', 'franchise'),
    ('light novel', 'franchise'),
]

_WIKI_SMALL_WORDS = {
    'a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'nor',
    'of', 'on', 'or', 'the', 'to', 'up', 'yet', 'no', 'ni', 'wa', 'de',
}

_WIKI_DESC_RULES = [
    (re.compile(r'\b(?:visual novel|eroge)\b'), 'visual_novel'),
    (re.compile(r'\banime\b'), 'anime'),
    (re.compile(r'\b(?:manga|manhwa|manhua)\b'), 'manga'),
    (re.compile(r'\b(?:webcomic|web comic|webtoon|comic book|comic strip|comic series|graphic novel|marvel comics|dc comics)\b'), 'comic'),
    (re.compile(r'\b(?:animated (?:television |web |musical |comedy |fantasy |action )?(?:series|sitcom|film|movie|comedy)|adult animated|animation media franchise)\b'), 'cartoon'),
    (re.compile(r'\b(?:video game|computer game|role-playing game|action game|first-person shooter|shooter|platformer|fighting game|gacha game|mobile game|strategy game|survival horror|battle royale|mo?ba)\b'), 'game'),
    (re.compile(r'\b(?:light novel|media franchise|entertainment franchise|multimedia franchise)\b'), 'franchise'),
]

_WIKI_REJECT_DESC_RE = re.compile(
    r'\b(?:disambiguation|chemical|garment|clothing|soundtrack|album|extended play|\bep\b|song|single|island|city|country|species|actor|actress|singer|author|artist|person|politician|footballer|episode)\b'
)


def _throttle(service):
    state = _throttle_state[service]
    with state['lock']:
        wait = state['last'] + state['interval'] - time.time()
        if wait > 0:
            time.sleep(wait)
        state['last'] = time.time()


def _get_session():
    sess = getattr(_thread_local, 'session', None)
    if sess is None:
        sess = requests.Session()
        _thread_local.session = sess
    return sess


def _request_with_retry(method, url, label, service,
                        retries=CLASSIFICATION_RETRIES,
                        backoff=CLASSIFICATION_RETRY_BACKOFF, **kwargs):
    """GET/POST с keep-alive сессией, логом статуса и коротким ретраем."""
    deadline = getattr(_classification_context, 'deadline', None)
    sess = _get_session()
    min_viable_timeout = 0.4
    for attempt in range(retries + 1):
        if deadline is not None and (deadline - time.monotonic()) < min_viable_timeout:
            break
        _throttle(service)
        timeout = CLASSIFICATION_REQUEST_TIMEOUT
        if deadline is not None:
            remaining = deadline - time.monotonic()
            if remaining < min_viable_timeout:
                break
            timeout = min(timeout, remaining)
        try:
            resp = sess.request(method, url, timeout=timeout, **kwargs)
        except Exception as e:
            print(f'[game_routes] {label} network error (attempt {attempt + 1}):', e)
            resp = None
        if resp is not None and resp.status_code == 200:
            return resp
        if resp is not None:
            # 404 — это честное «страницы нет», повторять не имеет смысла
            if resp.status_code == 404:
                return None
            print(f'[game_routes] {label} returned HTTP {resp.status_code} (attempt {attempt + 1})')
        if attempt < retries:
            delay = backoff * (attempt + 1)
            if resp is not None and resp.status_code == 429:
                delay = max(delay, 0.8)
            if deadline is not None and time.monotonic() + delay >= deadline:
                break
            time.sleep(delay)
    return None


def _normalize(s):
    return re.sub(r'[^a-z0-9]+', ' ', (s or '').lower()).strip()


def _strip_paren_suffix(tag):
    # "kanon_(umineko)" -> "kanon"
    return re.sub(r'_?\([^)]*\)\s*$', '', tag or '').replace('_', ' ').strip()


def _extract_paren_hint(tag):
    # "hu_tao_(genshin_impact)" -> "genshin impact"
    m = re.search(r'\(([^)]+)\)\s*$', tag or '')
    if not m:
        return ''
    return _normalize(m.group(1).replace('_', ' '))


def _hint_match_score(hint, norm_tag):
    if not hint or not norm_tag:
        return 0
    if norm_tag == hint:
        return 3
    hw = [w for w in hint.split() if len(w) >= 2]
    tw = [w for w in norm_tag.split() if len(w) >= 2]
    if not hw or not tw:
        return 0
    if norm_tag.startswith(hint + ' ') or hint.startswith(norm_tag + ' '):
        return 2
    if set(hw).issubset(set(tw)):
        return 2
    if len(tw) >= 2 and set(tw).issubset(set(hw)):
        return 1
    return 0


def _prioritize_copyright_tags(character_tag, copyright_tags):
    hint = _extract_paren_hint(character_tag)
    if not hint or not copyright_tags:
        return list(copyright_tags or []), False
    scored = []
    matched = False
    for idx, tag in enumerate(copyright_tags):
        score = _hint_match_score(hint, _normalize(tag.replace('_', ' ')))
        if score > 0:
            matched = True
        scored.append((-score, idx, tag))
    scored.sort()
    return [t for _, _, t in scored], matched


def _character_name_matches(character, query_norm):
    """Действительно ли AniList нашёл ТОГО персонажа."""
    if not query_norm:
        return False
    name_obj = character.get('name') or {}
    query_words = set(query_norm.split())
    for candidate in (name_obj.get('full'), name_obj.get('native')):
        cand_norm = _normalize(candidate)
        if not cand_norm:
            continue
        if cand_norm == query_norm:
            return True
        if query_words and query_words.issubset(set(cand_norm.split())):
            return True
    return False


def _title_matches_copyright(title_obj, copyright_norms):
    """Строгая сверка тайтла AniList с copyright-тегами:
    без коротких ложных подстрок вроде 'fate'/'go'/'re'/'one'."""
    if not copyright_norms:
        return False
    for c in (title_obj.get('romaji'), title_obj.get('english')):
        if not c:
            continue
        cn = _normalize(c)
        head = _normalize(re.split(r'[:–—-]', c, 1)[0])
        if not cn:
            continue
        cn_words = set(cn.split())
        for cn2 in copyright_norms:
            if not cn2:
                continue
            if cn == cn2 or (head and head == cn2):
                return True
            if len(cn2) < 4 or len(cn) < 4:
                continue
            c2_words = cn2.split()
            c_words = cn.split()
            # Совпадение по полным словам, только если более короткая фраза >= 2 слов
            if len(c2_words) >= 2 and set(c2_words).issubset(cn_words):
                return True
            if len(c_words) >= 2 and set(c_words).issubset(set(c2_words)):
                return True
    return False


def _anilist_character_search(name):
    resp = _request_with_retry('POST', ANILIST_URL, 'AniList character search', 'anilist',
                                json={'query': CHAR_QUERY, 'variables': {'search': name}})
    if resp is None:
        return None
    try:
        data = resp.json()
        return (((data or {}).get('data') or {}).get('Page') or {}).get('characters') or []
    except Exception as e:
        print('[game_routes] AniList character search: bad response:', e)
        return None


def _anilist_media_search(name):
    resp = _request_with_retry('POST', ANILIST_URL, 'AniList media search', 'anilist',
                                json={'query': MEDIA_QUERY, 'variables': {'search': name}})
    if resp is None:
        return None
    try:
        data = resp.json()
        return ((data or {}).get('data') or {}).get('Media')
    except Exception as e:
        print('[game_routes] AniList media search: bad response:', e)
        return None


def _wiki_title_case(raw_name):
    cleaned = re.sub(r'\s+', ' ', (raw_name or '').replace('_', ' ').strip())
    if not cleaned:
        return ''
    parts = re.split(r'([/:])', cleaned)
    out_parts = []
    for part in parts:
        if part in ('/', ':'):
            out_parts.append(part)
            continue
        words = part.split(' ')
        cased = []
        for i, w in enumerate(words):
            if not w:
                continue
            low = w.lower()
            if i > 0 and low in _WIKI_SMALL_WORDS:
                cased.append(low)
            elif w.isupper() and len(w) <= 4:
                cased.append(w)
            else:
                # Сохраняем дефис-части: "spider-man" -> "Spider-Man"
                cased.append('-'.join(seg[:1].upper() + seg[1:] for seg in w.split('-')))
        out_parts.append(' '.join(cased))
    return ''.join(out_parts)


def _wikipedia_desc_category(description):
    if not description:
        return None
    desc = description.lower()
    if _WIKI_REJECT_DESC_RE.search(desc):
        return None
    for pattern, category in _WIKI_DESC_RULES:
        if pattern.search(desc):
            return category
    return None


def _wikipedia_classify(name, errors=None):
    """Быстрый (~70-120мс) одношаговый поиск точной статьи в Wikipedia REST API.
    Отлично различает игры/аниме/мангу/мультсериалы/комиксы и не путает
    'One Piece' с 'dress', а 'Chainsaw Man' — с побочной адаптацией."""
    raw = (name or '').replace('_', ' ').strip()
    if not raw:
        return None
    candidates = []
    tc = _wiki_title_case(raw)
    sc = raw[:1].upper() + raw[1:]
    for c in (tc, sc):
        if c and c not in candidates:
            candidates.append(c)

    for cand in candidates:
        slug = urllib.parse.quote(cand.replace(' ', '_'), safe='')
        resp = _request_with_retry(
            'GET', WIKIPEDIA_SUMMARY_URL + slug, 'Wikipedia summary', 'wikipedia',
            retries=0, headers=WIKIDATA_HEADERS
        )
        if resp is None:
            continue
        try:
            data = resp.json() or {}
        except Exception as e:
            print('[game_routes] Wikipedia summary: bad response:', e)
            continue
        if data.get('type') == 'disambiguation':
            return None
        title = (data.get('title') or '').strip()
        desc = (data.get('description') or '').strip()
        category = _wikipedia_desc_category(desc)
        if category and title:
            return {'type': category, 'title': title, 'source': 'wikipedia'}
        # Статья нашлась, но описание не похоже на медиа-франшизу (например 'Bleach' -> химикат)
        if _WIKI_REJECT_DESC_RE.search(desc.lower()):
            return None
        # Если статья без явного описания, но с wikibase_item — можно пропустить,
        # дальше отработает строгий Wikidata/Steam/Kitsu/VNDB.
        return None
    return None


def _danbooru_copyrights(character_tag):
    """Канонический справочник Danbooru для сопоставления персонажа с его
    настоящей франшизой (защищает от кроссовер-тегов и отсутствующих copyright)."""
    if not character_tag:
        return []
    tag_key = character_tag.strip().lower().replace(' ', '_')
    if not tag_key or _normalize(tag_key) in ORIGINAL_TAGS:
        return []

    with _danbooru_cache_lock:
        if tag_key in _danbooru_cache:
            return list(_danbooru_cache[tag_key])

    resp = _request_with_retry(
        'GET', DANBOORU_POSTS_URL, 'Danbooru character lookup', 'danbooru',
        retries=0,
        params={'tags': tag_key, 'limit': 6},
        headers=COMMON_HEADERS
    )
    if resp is None:
        return []
    try:
        posts = resp.json()
    except Exception:
        return []
    if not isinstance(posts, list) or not posts:
        with _danbooru_cache_lock:
            if len(_danbooru_cache) < MAX_DANBOORU_CACHE:
                _danbooru_cache[tag_key] = []
        return []

    counts = Counter()
    total = 0
    for p in posts:
        if not isinstance(p, dict):
            continue
        raw_c = (p.get('tag_string_copyright') or '').strip()
        if not raw_c:
            continue
        seen = set()
        for ct in raw_c.split():
            norm = _normalize(ct.replace('_', ' '))
            if not norm or norm in ORIGINAL_TAGS or ct in seen:
                continue
            seen.add(ct)
            counts[ct] += 1
        if seen:
            total += 1

    consensus = []
    if total >= 1 and counts:
        min_hits = 1 if total == 1 else max(2, int(total * 0.6))
        ranked = [
            (cnt, -len(tag), tag)
            for tag, cnt in counts.items()
            if cnt >= min_hits
        ]
        ranked.sort(key=lambda x: (-x[0], x[1], x[2]))
        consensus = [tag for _, _, tag in ranked[:3]]

    with _danbooru_cache_lock:
        if len(_danbooru_cache) < MAX_DANBOORU_CACHE:
            _danbooru_cache[tag_key] = consensus
    return list(consensus)


def _wikidata_hit_matches(hit, name):
    """Проверяет, что кандидат wbsearchentities реально соответствует запросу."""
    if _title_is_exact(hit.get('label'), name):
        return True
    match_text = (hit.get('match') or {}).get('text')
    if match_text and _title_is_exact(match_text, name):
        return True
    return False


def _wikidata_classify(name, errors=None):
    """Сначала пробует быструю Wikipedia REST summary (~74мс), затем падает на
    строгий Wikidata search с кэшированием P31 QID (экономит 3-й HTTP-запрос)."""
    wiki_hit = _wikipedia_classify(name, errors)
    if wiki_hit:
        return wiki_hit

    resp = _request_with_retry('GET', WIKIDATA_API, 'Wikidata search', 'wikidata', params={
        'action': 'wbsearchentities', 'search': name, 'language': 'en',
        'format': 'json', 'limit': 5, 'type': 'item'
    }, headers=WIKIDATA_HEADERS)
    if resp is None:
        if errors is not None:
            errors.append('wikidata')
        return None
    try:
        hits = (resp.json() or {}).get('search') or []
    except Exception as e:
        print('[game_routes] Wikidata search: bad response:', e)
        return None

    if not hits:
        return None

    # Отсеиваем нерелевантные хиты, вроде "dress" на запрос "one piece",
    # и приоритезируем кандидатов, у которых description уже похож на медиа-тип.
    matched_hits = [h for h in hits if h.get('id') and _wikidata_hit_matches(h, name)]
    if not matched_hits:
        return None

    def _hit_rank(item):
        desc = item.get('description') or ''
        has_media_desc = 1 if _wikipedia_desc_category(desc) else 0
        exact_label = 1 if _normalize(item.get('label')) == _normalize(name) else 0
        return (-has_media_desc, -exact_label)

    matched_hits.sort(key=_hit_rank)
    qids = [h['id'] for h in matched_hits[:3]]
    search_titles = {h['id']: h.get('label') for h in matched_hits}
    search_descs = {h['id']: h.get('description') or '' for h in matched_hits}

    # Быстрый путь: если лучший точный хит имеет однозначное описание медиа-типа,
    # ответ готов вообще за один запрос к Wikidata без wbgetentities.
    for qid in qids:
        cat = _wikipedia_desc_category(search_descs.get(qid, ''))
        if cat:
            return {'type': cat, 'title': search_titles.get(qid) or name, 'source': 'wikidata'}

    resp = _request_with_retry('GET', WIKIDATA_API, 'Wikidata entity fetch', 'wikidata', params={
        'action': 'wbgetentities', 'ids': '|'.join(qids),
        'props': 'labels|claims', 'languages': 'en', 'format': 'json'
    }, headers=WIKIDATA_HEADERS)
    if resp is None:
        if errors is not None:
            errors.append('wikidata')
        return None
    try:
        entities = (resp.json() or {}).get('entities') or {}
    except Exception as e:
        print('[game_routes] Wikidata entity fetch: bad response:', e)
        return None

    unknown_p31_qids = set()
    candidate_p31 = {}
    candidate_title = {}
    for qid in qids:
        ent = entities.get(qid) or {}
        candidate_title[qid] = search_titles.get(qid) or ((ent.get('labels') or {}).get('en') or {}).get('value')
        p31_list = []
        for c in (ent.get('claims') or {}).get('P31', []):
            try:
                p31_qid = c['mainsnak']['datavalue']['value']['id']
                p31_list.append(p31_qid)
                if p31_qid not in P31_QID_TO_CATEGORY:
                    with _p31_cache_lock:
                        if p31_qid not in _p31_label_cache:
                            unknown_p31_qids.add(p31_qid)
            except Exception:
                continue
        candidate_p31[qid] = p31_list

    # Первый проход — мгновенно по встроенной таблице P31_QID_TO_CATEGORY и кэшу меток
    for qid in qids:
        for pq in candidate_p31.get(qid, []):
            cat = P31_QID_TO_CATEGORY.get(pq)
            if cat:
                return {'type': cat, 'title': candidate_title.get(qid) or name, 'source': 'wikidata'}

    if unknown_p31_qids:
        resp = _request_with_retry('GET', WIKIDATA_API, 'Wikidata P31 label fetch', 'wikidata', params={
            'action': 'wbgetentities', 'ids': '|'.join(list(unknown_p31_qids)[:50]),
            'props': 'labels', 'languages': 'en', 'format': 'json'
        }, headers=WIKIDATA_HEADERS)
        if resp is None:
            if errors is not None:
                errors.append('wikidata')
            return None
        try:
            p31_entities = (resp.json() or {}).get('entities') or {}
            with _p31_cache_lock:
                for pq, ent in p31_entities.items():
                    _p31_label_cache[pq] = ((ent.get('labels') or {}).get('en') or {}).get('value', '').lower()
        except Exception as e:
            print('[game_routes] Wikidata P31 label fetch: bad response:', e)
            return None

    for qid in qids:
        with _p31_cache_lock:
            cand_labels = {_p31_label_cache.get(pq, '') for pq in candidate_p31.get(qid, [])}
        cand_labels.discard('')
        if not cand_labels:
            continue
        for exact_label, category in WIKIDATA_EXACT_LABELS:
            if exact_label in cand_labels:
                return {'type': category, 'title': candidate_title.get(qid) or name, 'source': 'wikidata'}

    return None


def _title_is_exact(candidate, query):
    """Строгое сравнение названий для дополнительных источников."""
    nq = _normalize(query)
    if not nq or not candidate:
        return False
    nc = _normalize(candidate)
    if nc == nq:
        return True
    head = _normalize(re.split(r'[:–—-]', candidate, 1)[0])
    return bool(head) and head == nq


def _steam_classify(name, errors=None):
    """Магазин Steam — надёжный каталог видеоигр без ключа."""
    resp = _request_with_retry('GET', STEAM_SEARCH_URL, 'Steam search', 'steam',
                                params={'term': name, 'cc': 'us', 'l': 'en'},
                                headers=COMMON_HEADERS)
    if resp is None:
        if errors is not None:
            errors.append('steam')
        return None
    try:
        items = (resp.json() or {}).get('items') or []
    except Exception as e:
        print('[game_routes] Steam search: bad response:', e)
        return None
    for item in items[:6]:
        title = item.get('name')
        if title and _title_is_exact(title, name):
            return {'type': 'game', 'title': title, 'source': 'steam'}
    return None


def _itunes_game_classify(name, errors=None):
    """App Store / iTunes Search (~70мс, без ключа) — ловит мобильные/гача-игры,
    которых нет в Steam (например Blue Archive, Azur Lane, Arknights, FGO)."""
    resp = _request_with_retry('GET', ITUNES_SEARCH_URL, 'iTunes game search', 'itunes',
                                retries=0,
                                params={'term': name, 'entity': 'software', 'country': 'us', 'limit': 5},
                                headers=COMMON_HEADERS)
    if resp is None:
        return None
    try:
        items = (resp.json() or {}).get('results') or []
    except Exception:
        return None
    for item in items:
        genre = (item.get('primaryGenreName') or '').lower()
        genres = [str(g).lower() for g in (item.get('genres') or [])]
        if genre != 'games' and 'games' not in genres:
            continue
        title = item.get('trackName')
        if title and _title_is_exact(title, name):
            return {'type': 'game', 'title': title, 'source': 'itunes'}
    return None


def _kitsu_classify(name, errors=None):
    """Kitsu — аниме и манга без ключа."""
    for url, category in ((KITSU_ANIME_URL, 'anime'), (KITSU_MANGA_URL, 'manga')):
        resp = _request_with_retry('GET', url, 'Kitsu %s search' % category, 'kitsu',
                                    params={'filter[text]': name, 'page[limit]': 5},
                                    headers=COMMON_HEADERS)
        if resp is None:
            if errors is not None:
                errors.append('kitsu')
            continue
        try:
            data = (resp.json() or {}).get('data') or []
        except Exception as e:
            print('[game_routes] Kitsu %s search: bad response:' % category, e)
            continue
        for item in data:
            attrs = item.get('attributes') or {}
            titles = attrs.get('titles') or {}
            for cand in (attrs.get('canonicalTitle'), titles.get('en'),
                         titles.get('en_jp'), titles.get('ja_jp')):
                if cand and _title_is_exact(cand, name):
                    return {
                        'type': category,
                        'title': attrs.get('canonicalTitle') or cand,
                        'source': 'kitsu'
                    }
    return None


def _vndb_classify(name, errors=None):
    """VNDB — визуальные новеллы."""
    resp = _request_with_retry('POST', VNDB_URL, 'VNDB search', 'vndb',
                                json={'filters': ['search', '=', name],
                                      'fields': 'title', 'results': 5},
                                headers=COMMON_HEADERS)
    if resp is None:
        if errors is not None:
            errors.append('vndb')
        return None
    try:
        results = (resp.json() or {}).get('results') or []
    except Exception as e:
        print('[game_routes] VNDB search: bad response:', e)
        return None
    for item in results:
        title = item.get('title')
        if title and _title_is_exact(title, name):
            return {'type': 'visual_novel', 'title': title, 'source': 'vndb'}
    return None


def _run_parallel_sources(query, errors):
    """Запускает VNDB, Steam, Kitsu и iTunes параллельно, сохраняя приоритет
    первоисточника: vndb > steam > kitsu > itunes."""
    deadline = getattr(_classification_context, 'deadline', None)
    sources = (
        ('vndb', _vndb_classify),
        ('steam', _steam_classify),
        ('kitsu', _kitsu_classify),
        ('itunes', _itunes_game_classify),
    )

    def _run_one(fn):
        prev = getattr(_classification_context, 'deadline', None)
        if deadline is not None:
            _classification_context.deadline = deadline
        local_errors = []
        try:
            res = fn(query, local_errors)
            return res, local_errors
        finally:
            if prev is None:
                if hasattr(_classification_context, 'deadline'):
                    del _classification_context.deadline
            else:
                _classification_context.deadline = prev

    futures = [(name, _source_pool.submit(_run_one, fn)) for name, fn in sources]
    best = None
    for _, fut in futures:
        try:
            remaining = None
            if deadline is not None:
                remaining = max(0.05, deadline - time.monotonic())
            res, local_errors = fut.result(timeout=remaining)
            errors.extend(local_errors)
            if res and best is None:
                best = res
        except Exception:
            continue
    return best


ORIGINAL_TAGS = {
    'original', 'original character', 'original characters', 'oc', 'ocs',
}

META_COPYRIGHT_TAGS = ORIGINAL_TAGS | {
    'crossover', 'crossover pairing', 'parody', 'fanart', 'fan art',
    'fanmade', 'au', 'alternate universe', 'meme', 'memes', 'nsfw',
    'real life', 'no copyright', 'unknown', 'misc', 'other', 'doujinshi',
    'webcomic', 'comic', 'manga', 'anime', 'video game', 'video games',
    'game', 'games',
}


def _classify(character_tag, copyright_tags):
    raw_tags = [t for t in (copyright_tags or []) if isinstance(t, str) and t.strip()]
    only_original = bool(raw_tags) and all(
        _normalize(t.replace('_', ' ')) in ORIGINAL_TAGS for t in raw_tags
    )
    real_copyright_tags = [
        t for t in raw_tags
        if _normalize(t.replace('_', ' ')) not in META_COPYRIGHT_TAGS
    ]
    if only_original or (character_tag and _normalize(character_tag) in ORIGINAL_TAGS):
        return {'type': 'original', 'title': None, 'source': 'tag'}

    copyright_tags, hint_matched = _prioritize_copyright_tags(character_tag, real_copyright_tags)

    # Если тегов нет или их несколько без совпадения со скобками персонажа,
    # сверяем каноническую франшизу персонажа через Danbooru (защита от кроссоверов).
    if character_tag and (not copyright_tags or (len(copyright_tags) > 1 and not hint_matched)):
        danbooru_tags = _danbooru_copyrights(character_tag)
        if danbooru_tags:
            existing_norms = {_normalize(t.replace('_', ' ')) for t in copyright_tags}
            merged = list(danbooru_tags)
            for t in copyright_tags:
                if _normalize(t.replace('_', ' ')) not in {_normalize(d.replace('_', ' ')) for d in merged}:
                    merged.append(t)
            # Если на Danbooru франшиза чётко найдена, она идёт первой
            if not existing_norms or any(_normalize(d.replace('_', ' ')) in existing_norms for d in danbooru_tags) or not hint_matched:
                copyright_tags = merged

    copyright_norms = [_normalize(t.replace('_', ' ')) for t in (copyright_tags or []) if t]
    errors = []

    # 1) Wikipedia REST summary (~74мс) -> строгий Wikidata search
    for raw_tag in (copyright_tags or [])[:MAX_WIKIDATA_TAGS]:
        result = _wikidata_classify(raw_tag.replace('_', ' '), errors)
        if result:
            return result

    def _fallback(result):
        if errors and result.get('source', '').startswith('anilist'):
            result['degraded'] = True
        return result

    # 2) Профильные источники параллельно (vndb > steam > kitsu > itunes)
    for raw_tag in (copyright_tags or [])[:MAX_WIKIDATA_TAGS]:
        query = raw_tag.replace('_', ' ')
        result = _run_parallel_sources(query, errors)
        if result:
            return result

    # 3) Персонаж в AniList — имя ВСЕГДА сверяется, чтобы нечёткий поиск не подменял персонажа
    if character_tag:
        query_name = _strip_paren_suffix(character_tag)
        query_norm = _normalize(query_name)
        if query_name and query_norm:
            chars = _anilist_character_search(query_name)
            if chars:
                for ch in chars:
                    if not _character_name_matches(ch, query_norm):
                        continue
                    for node in ((ch.get('media') or {}).get('nodes') or []):
                        title = node.get('title') or {}
                        if _title_matches_copyright(title, copyright_norms):
                            mtype = (node.get('type') or '').lower() or 'other'
                            return _fallback({
                                'type': mtype,
                                'title': title.get('english') or title.get('romaji'),
                                'source': 'anilist_character'
                            })

                if not copyright_norms:
                    for ch in chars:
                        if not _character_name_matches(ch, query_norm):
                            continue
                        for node in ((ch.get('media') or {}).get('nodes') or []):
                            title = node.get('title') or {}
                            name = title.get('english') or title.get('romaji')
                            if name:
                                return _fallback({
                                    'type': (node.get('type') or '').lower() or 'other',
                                    'title': name,
                                    'source': 'anilist_character_guess'
                                })

    # 4) Франшиза напрямую как тайтл в AniList — только при СТРОГОМ совпадении названия
    for raw_tag in (copyright_tags or [])[:MAX_WIKIDATA_TAGS]:
        query = raw_tag.replace('_', ' ')
        media = _anilist_media_search(query)
        if media:
            title = media.get('title') or {}
            candidates = [title.get('english'), title.get('romaji')] + list(media.get('synonyms') or [])
            matched_title = next((c for c in candidates if c and _title_is_exact(c, query)), None)
            if matched_title:
                mtype = (media.get('type') or '').lower() or 'other'
                return _fallback({
                    'type': mtype,
                    'title': title.get('english') or title.get('romaji') or matched_title,
                    'source': 'anilist_media'
                })

    return _fallback({'type': 'unknown', 'title': None, 'source': 'none'})


def _normalized_copyright_tags(copyright_tags):
    return sorted({
        normalized
        for tag in (copyright_tags or [])
        if isinstance(tag, str)
        for normalized in [_normalize(tag.replace('_', ' '))]
        if normalized and normalized not in META_COPYRIGHT_TAGS
    })


def _cache_key_for(character_tag, copyright_tags):
    franchise_tags = _normalized_copyright_tags(copyright_tags)
    if franchise_tags:
        return 'v2:franchise:' + '|'.join(franchise_tags)
    character = _normalize(_strip_paren_suffix(character_tag))
    return 'v2:character:' + (character or str(character_tag or '').strip().lower())


def _character_cache_key_for(character_tag, copyright_tags):
    character = _normalize(_strip_paren_suffix(character_tag))
    character = character or str(character_tag or '').strip().lower()
    franchise_tags = _normalized_copyright_tags(copyright_tags)
    if franchise_tags:
        return 'v2:character:' + character + '|copyright:' + '|'.join(franchise_tags)
    return 'v2:character:' + character


def _read_request_entry(data):
    """Достаёт (characterTag, copyrightTags) из тела запроса или из элемента
    списка в /prefetch — форма одна и та же."""
    character_tag = str(data.get('characterTag') or '').strip()
    copyright_tags = data.get('copyrightTags') or []
    if not isinstance(copyright_tags, list):
        copyright_tags = []
    copyright_tags = [str(t).strip() for t in copyright_tags if t]
    return character_tag, copyright_tags


_save_timer = None
_save_timer_lock = threading.Lock()

def _flush_cache_save():
    with _cache_lock:
        save_character_franchise_cache(_cache)

def _schedule_cache_save():
    global _save_timer
    with _save_timer_lock:
        if _save_timer is not None:
            _save_timer.cancel()
        _save_timer = threading.Timer(1.2, _flush_cache_save)
        _save_timer.daemon = True
        _save_timer.start()


def _classify_and_cache(cache_key, character_tag, copyright_tags):
    character_cache_key = _character_cache_key_for(character_tag, copyright_tags)
    try:
        result = _classify_with_budget(character_tag, copyright_tags)
        # Ответы AniList после ошибки другого источника остаются временными;
        # точные совпадения профильных каталогов можно безопасно кэшировать.
        if result.get('degraded'):
            print('[game_routes] degraded classification for', cache_key, '— not caching')
            return result
        result_cache_key = (
            character_cache_key
            if result.get('type') in ('unknown', 'original')
            else cache_key
        )
        with _cache_lock:
            _cache[result_cache_key] = result
            _schedule_cache_save()
        return result
    except Exception as e:
        print('[game_routes] classify failed for', cache_key, ':', e)
        return {'type': 'unknown', 'title': None, 'source': 'none',
                'failed': True, 'error': str(e)}
    finally:
        with _inflight_lock:
            _inflight.pop(character_cache_key, None)


def _classify_with_budget(character_tag, copyright_tags):
    previous_deadline = getattr(_classification_context, 'deadline', None)
    _classification_context.deadline = time.monotonic() + CLASSIFICATION_BUDGET_SECONDS
    try:
        return _classify(character_tag, copyright_tags)
    finally:
        if previous_deadline is None:
            del _classification_context.deadline
        else:
            _classification_context.deadline = previous_deadline


def _submit_classification(cache_key, character_tag, copyright_tags):
    character_cache_key = _character_cache_key_for(character_tag, copyright_tags)
    with _cache_lock:
        cached = _cache.get(cache_key)
        if cached is not None and cache_key != character_cache_key \
                and cached.get('type') in ('unknown', 'original'):
            cached = None
        if cached is None:
            cached = _cache.get(character_cache_key)
        if cached is not None:
            return None, False, dict(cached)
        with _inflight_lock:
            future = _inflight.get(character_cache_key)
            if future is not None:
                return future, False, None
            future = _prefetch_pool.submit(
                _classify_and_cache, cache_key, character_tag, copyright_tags
            )
            _inflight[character_cache_key] = future
            return future, True, None


@game_bp.route('/api/game/classify', methods=['POST', 'OPTIONS'])
def api_game_classify():
    if request.method == 'OPTIONS':
        return jsonify({'ok': True})
    try:
        data = request.get_json(silent=True) or {}
        character_tag, copyright_tags = _read_request_entry(data)

        if not character_tag and not copyright_tags:
            return jsonify({'ok': False, 'error': 'characterTag or copyrightTags required'}), 400

        cache_key = _cache_key_for(character_tag, copyright_tags)

        future, _, cached = _submit_classification(cache_key, character_tag, copyright_tags)
        result = cached if cached is not None else future.result()

        out = dict(result)
        out['cached'] = cached is not None
        return jsonify({'ok': True, 'result': out})
    except Exception as e:
        return jsonify({'ok': False, 'error': str(e)}), 500


@game_bp.route('/api/game/prefetch', methods=['POST', 'OPTIONS'])
def api_game_prefetch():
    """Фоновый прогрев кэша. Игра шлёт сюда персонажей, которых собирается
    показать в следующих раундах, и сразу получает ответ — классификация уходит
    в фоновый пул. Пока игрок смотрит текущий раунд, ответы успевают лечь в кэш,
    и к моменту показа франшиза отдаётся мгновенно вместо секунд ожидания.
    Уже закэшированное и уже считающееся в этот момент пропускаем."""
    if request.method == 'OPTIONS':
        return jsonify({'ok': True})
    try:
        data = request.get_json(silent=True) or {}
        items = data.get('items') or []
        if not isinstance(items, list):
            return jsonify({'ok': False, 'error': 'items must be a list'}), 400

        queued = 0
        for item in items[:MAX_PREFETCH_ITEMS]:
            if not isinstance(item, dict):
                continue
            character_tag, copyright_tags = _read_request_entry(item)
            if not character_tag and not copyright_tags:
                continue
            cache_key = _cache_key_for(character_tag, copyright_tags)

            _, submitted, cached = _submit_classification(cache_key, character_tag, copyright_tags)
            if cached is not None:
                continue
            if submitted:
                queued += 1

        return jsonify({'ok': True, 'queued': queued})
    except Exception as e:
        return jsonify({'ok': False, 'error': str(e)}), 500

