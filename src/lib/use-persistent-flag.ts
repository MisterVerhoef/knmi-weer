"use client";

import { useCallback, useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
/** Values that could not be stored (storage blocked): kept for this page. */
const unstored = new Map<string, boolean>();

function readFlag(key: string, fallback: boolean): boolean {
  const kept = unstored.get(key);
  if (kept !== undefined) {
    return kept;
  }
  try {
    const value = window.localStorage.getItem(key);
    return value === null ? fallback : value === "1";
  } catch {
    return fallback;
  }
}

/**
 * A boolean remembered in localStorage ("1"/"0"). Server render and first
 * client render use `fallback`; storage is read after hydration.
 */
export function usePersistentFlag(
  key: string,
  fallback: boolean,
): [boolean, (next: boolean | ((previous: boolean) => boolean)) => void] {
  const value = useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      window.addEventListener("storage", onChange);
      return () => {
        listeners.delete(onChange);
        window.removeEventListener("storage", onChange);
      };
    },
    () => readFlag(key, fallback),
    () => fallback,
  );
  const setValue = useCallback(
    (next: boolean | ((previous: boolean) => boolean)) => {
      const resolved = typeof next === "function" ? next(readFlag(key, fallback)) : next;
      try {
        window.localStorage.setItem(key, resolved ? "1" : "0");
        unstored.delete(key);
      } catch {
        // Storage blocked: still toggle, just not remembered after reload.
        unstored.set(key, resolved);
      }
      for (const listener of listeners) {
        listener();
      }
    },
    [key, fallback],
  );
  return [value, setValue];
}
