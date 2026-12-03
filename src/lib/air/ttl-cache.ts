type Entry<T> = { value: T; storedAt: number };

export type TtlCache<T> = {
  get(key: string, load: () => Promise<T>): Promise<T>;
  clear(): void;
};

/**
 * In-process cache with request coalescing. When the loader fails and an
 * entry that is at most `staleIfErrorMs` old exists, that entry is served
 * instead of the error.
 */
export function createTtlCache<T>(options: {
  ttlMs: number;
  staleIfErrorMs: number;
  maxEntries?: number;
  now?: () => number;
}): TtlCache<T> {
  const { ttlMs, staleIfErrorMs, maxEntries = 500 } = options;
  const now = options.now ?? Date.now;
  const store = new Map<string, Entry<T>>();
  const inflight = new Map<string, Promise<T>>();

  return {
    async get(key, load) {
      const hit = store.get(key);
      if (hit && now() - hit.storedAt < ttlMs) return hit.value;

      const pending = inflight.get(key);
      if (pending) return pending;

      const run = (async () => {
        try {
          const value = await load();
          store.set(key, { value, storedAt: now() });
          if (store.size > maxEntries) {
            const oldest = store.keys().next().value;
            if (oldest !== undefined) store.delete(oldest);
          }
          return value;
        } catch (error) {
          if (hit && now() - hit.storedAt < staleIfErrorMs) return hit.value;
          throw error;
        } finally {
          inflight.delete(key);
        }
      })();
      inflight.set(key, run);
      return run;
    },
    clear() {
      store.clear();
      inflight.clear();
    },
  };
}
