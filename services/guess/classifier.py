import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from core.storage import (
    load_character_franchise_cache, save_character_franchise_cache
)
from services.guess import sources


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

# Фоновый прогрев кэша и параллельный опрос профильных каталогов.
_prefetch_pool = ThreadPoolExecutor(max_workers=4)
_inflight = {}
_inflight_lock = threading.Lock()
_classification_context = threading.local()
MAX_PREFETCH_ITEMS = 24
CLASSIFICATION_BUDGET_SECONDS = 8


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
        danbooru_tags = sources._danbooru_copyrights(character_tag)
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
    for raw_tag in (copyright_tags or [])[:sources.MAX_WIKIDATA_TAGS]:
        result = sources._wikidata_classify(raw_tag.replace('_', ' '), errors)
        if result:
            return result

    def _fallback(result):
        if errors and result.get('source', '').startswith('anilist'):
            result['degraded'] = True
        return result

    # 2) Профильные источники параллельно (vndb > steam > kitsu > itunes)
    for raw_tag in (copyright_tags or [])[:sources.MAX_WIKIDATA_TAGS]:
        query = raw_tag.replace('_', ' ')
        result = sources._run_parallel_sources(query, errors)
        if result:
            return result

    # 3) Персонаж в AniList — имя ВСЕГДА сверяется, чтобы нечёткий поиск не подменял персонажа
    if character_tag:
        query_name = _strip_paren_suffix(character_tag)
        query_norm = _normalize(query_name)
        if query_name and query_norm:
            chars = sources._anilist_character_search(query_name)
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
    for raw_tag in (copyright_tags or [])[:sources.MAX_WIKIDATA_TAGS]:
        query = raw_tag.replace('_', ' ')
        media = sources._anilist_media_search(query)
        if media:
            title = media.get('title') or {}
            candidates = [title.get('english'), title.get('romaji')] + list(media.get('synonyms') or [])
            matched_title = next((c for c in candidates if c and sources._title_is_exact(c, query)), None)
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
