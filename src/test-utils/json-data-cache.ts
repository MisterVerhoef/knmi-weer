/**
 * Stand-in for Next's `unstable_cache` that behaves like the real data cache:
 * values are stored as JSON, so a cache hit returns JSON.parse(JSON.stringify(v)).
 * (A pass-through mock hid that an ArrayBuffer comes back as `{}`.)
 */
export function createJsonDataCache() {
  const store = new Map<string, string>();
  const unstable_cache =
    <A extends unknown[], R>(fn: (...args: A) => Promise<R>, keyParts: string[]) =>
    async (...args: A): Promise<R> => {
      const key = JSON.stringify(keyParts);
      const hit = store.get(key);
      if (hit !== undefined) {
        return JSON.parse(hit) as R;
      }
      const value = await fn(...args);
      store.set(key, JSON.stringify(value));
      // Next returns the fresh value on a miss, too.
      return value;
    };
  return { store, unstable_cache };
}
