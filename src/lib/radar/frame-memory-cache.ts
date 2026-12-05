/** In-process last-good radar frames, used when KNMI WMS is rate-limited. */

export type CachedRadarFrame = {
  body: ArrayBuffer;
  contentType: string;
  cacheKey: string;
};

type Entry = {
  body: ArrayBuffer;
  contentType: string;
  storedAt: number;
};

const FRAME_MEMORY_TTL_MS = 86_400_000;
const FRAME_MEMORY_MAX_ENTRIES = 256;

export function createFrameMemoryCache(
  ttlMs: number = FRAME_MEMORY_TTL_MS,
  maxEntries: number = FRAME_MEMORY_MAX_ENTRIES,
) {
  const map = new Map<string, Entry>();

  function evictOverflow(): void {
    // Map iterates in insertion order; re-storing a key moves it to the end,
    // so the first key is the one with the oldest storedAt.
    while (map.size > maxEntries) {
      const oldest = map.keys().next();
      if (oldest.done) {
        return;
      }
      map.delete(oldest.value);
    }
  }

  function live(key: string): Entry | null {
    const entry = map.get(key);
    if (!entry) {
      return null;
    }
    if (Date.now() - entry.storedAt > ttlMs) {
      map.delete(key);
      return null;
    }
    return entry;
  }

  return {
    store(cacheKey: string, body: ArrayBuffer, contentType: string): void {
      map.delete(cacheKey);
      map.set(cacheKey, { body, contentType, storedAt: Date.now() });
      evictOverflow();
    },
    read(cacheKey: string): CachedRadarFrame | null {
      const entry = live(cacheKey);
      if (!entry) {
        return null;
      }
      return {
        body: entry.body,
        contentType: entry.contentType,
        cacheKey,
      };
    },
    /** Exact key if present, otherwise the most recently stored live frame. */
    readLastGood(preferredKey?: string): CachedRadarFrame | null {
      if (preferredKey) {
        const exact = live(preferredKey);
        if (exact) {
          return {
            body: exact.body,
            contentType: exact.contentType,
            cacheKey: preferredKey,
          };
        }
      }

      let bestKey: string | null = null;
      let best: Entry | null = null;
      for (const key of [...map.keys()]) {
        const entry = live(key);
        if (entry && (!best || entry.storedAt >= best.storedAt)) {
          best = entry;
          bestKey = key;
        }
      }
      if (!best || !bestKey) {
        return null;
      }
      return {
        body: best.body,
        contentType: best.contentType,
        cacheKey: bestKey,
      };
    },
    clear(): void {
      map.clear();
    },
  };
}

export const observationFrameCache = createFrameMemoryCache();
export const forecastFrameCache = createFrameMemoryCache();
