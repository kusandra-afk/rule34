/**
 * Safe localStorage wrapper with QuotaExceededError LRU cleanup.
 * 1:1 port of R34/static/js/storage.js
 */

interface StorageCleanupItem {
  key: string;
  timestamp: number;
}

export const StorageManager = {
  setItem(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch (e) {
      if (this.isQuotaExceeded(e)) {
        console.warn('LocalStorage quota exceeded. Attempting cleanup...', key);
        this.cleanup();
        try {
          localStorage.setItem(key, value);
        } catch (retryError) {
          console.error('LocalStorage still full after cleanup.', retryError);
        }
      } else {
        console.error('LocalStorage setItem error:', e);
      }
    }
  },

  getItem(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },

  removeItem(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage access errors
    }
  },

  isQuotaExceeded(e: unknown): boolean {
    return (
      e instanceof DOMException &&
      (e.code === 22 ||
        e.code === 1014 ||
        e.name === 'QuotaExceededError' ||
        e.name === 'NS_ERROR_DOM_QUOTA_REACHED')
    );
  },

  cleanup(): void {
    const items: StorageCleanupItem[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;

      if (
        key.startsWith('r34_video_position_ts_') ||
        key.startsWith('r34_duration_') ||
        key.startsWith('api_cache_')
      ) {
        let timestamp = 0;
        if (key.startsWith('r34_video_position_ts_')) {
          timestamp = parseInt(localStorage.getItem(key) || '0', 10) || 0;
        } else if (key.startsWith('api_cache_')) {
          timestamp = 0;
        } else {
          const id = key
            .replace('r34_duration_', '')
            .replace('r34_video_position_', '');
          const tsKey = `r34_video_position_ts_${id}`;
          timestamp = parseInt(localStorage.getItem(tsKey) || '0', 10) || 0;
        }
        items.push({ key, timestamp });
      }
    }

    items.sort((a, b) => a.timestamp - b.timestamp);

    const toDeleteCount = Math.max(
      Math.min(50, items.length),
      Math.floor(items.length * 0.4)
    );

    for (let i = 0; i < Math.min(toDeleteCount, items.length); i++) {
      const item = items[i];
      localStorage.removeItem(item.key);

      const id = item.key
        .replace('r34_video_position_ts_', '')
        .replace('r34_duration_', '')
        .replace('r34_video_position_', '')
        .replace('api_cache_', '');

      localStorage.removeItem(`r34_video_position_${id}`);
      localStorage.removeItem(`r34_video_position_ts_${id}`);
      localStorage.removeItem(`r34_duration_${id}`);
    }

    if (items.length > 0 && toDeleteCount > 0) {
      console.log(`Cleaned up ${toDeleteCount} items from localStorage`);
    }
  },

  limitEntries(prefix: string, limit = 100): void {
    const entries: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(prefix)) {
        entries.push(key);
      }
    }

    if (entries.length > limit) {
      const toRemove = entries.length - limit;
      for (let i = 0; i < toRemove; i++) {
        localStorage.removeItem(entries[i]);
      }
    }
  },
};
