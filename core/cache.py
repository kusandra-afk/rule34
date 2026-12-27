import threading
import time

CACHE_LOCK = threading.RLock()

validated_keys_cache = {}
VALIDATION_CACHE_TTL = 3600

favorite_cache = {}
FAVORITE_CACHE_TTL = 30


def set_validated_key(cache_key, is_valid):
    with CACHE_LOCK:
        if len(validated_keys_cache) >= 500:
            try:
                oldest = next(iter(validated_keys_cache))
                validated_keys_cache.pop(oldest, None)
            except Exception:
                pass
        validated_keys_cache[cache_key] = (is_valid, time.time())


def set_favorite_cache(cache_key, is_fav):
    with CACHE_LOCK:
        if len(favorite_cache) >= 1000:
            try:
                oldest = next(iter(favorite_cache))
                favorite_cache.pop(oldest, None)
            except Exception:
                pass
        favorite_cache[cache_key] = (is_fav, time.time())


def invalidate_caches():
    with CACHE_LOCK:
        favorite_cache.clear()
