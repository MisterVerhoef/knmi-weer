"use client";

import { useCallback, useEffect, useState } from "react";

import {
  FAVORITES_KEY,
  MAX_FAVORITES,
  isFavorite,
  readFavorites,
  removeFavorite,
  touchFavorite,
  writeFavorites,
  type FavoritePlace,
} from "./favorites";

/**
 * Favourite places, kept in localStorage only. Server render and first client
 * render are empty (no hydration mismatch); the saved list is read on mount
 * and follows changes from other tabs.
 */
export function useFavorites() {
  const [favorites, setFavorites] = useState<FavoritePlace[]>([]);

  useEffect(() => {
    setFavorites(readFavorites());
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === FAVORITES_KEY) {
        setFavorites(readFavorites());
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  /** Saves or removes a place. Returns "full" when the list is at its limit. */
  const toggle = useCallback((place: FavoritePlace): "added" | "removed" | "full" => {
    const current = readFavorites();
    if (isFavorite(current, place)) {
      const next = removeFavorite(current, place);
      writeFavorites(next);
      setFavorites(next);
      return "removed";
    }
    if (current.length >= MAX_FAVORITES) {
      setFavorites(current);
      return "full";
    }
    const next = touchFavorite(current, place);
    writeFavorites(next);
    setFavorites(next);
    return "added";
  }, []);

  const remove = useCallback((place: FavoritePlace) => {
    const next = removeFavorite(readFavorites(), place);
    writeFavorites(next);
    setFavorites(next);
  }, []);

  /**
   * Marks a place as last used (front of the list) and persists it. Also
   * restores a removed place after undo: same coordinates and name.
   */
  const touch = useCallback((place: FavoritePlace) => {
    const next = touchFavorite(readFavorites(), place);
    writeFavorites(next);
    setFavorites(next);
  }, []);

  return { favorites, toggle, remove, touch };
}
