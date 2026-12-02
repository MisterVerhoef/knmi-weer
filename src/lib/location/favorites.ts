import { isInModelDomain, sanitizePlaceName, type ChosenLocation } from "./persist";

/** localStorage only: favourites never leave this device. */
export const FAVORITES_KEY = "knmi-weer-favorites-v1";
export const MAX_FAVORITES = 20;

export type FavoritePlace = ChosenLocation;

function coordKey(place: Pick<ChosenLocation, "latitude" | "longitude">): string {
  return `${place.latitude.toFixed(4)},${place.longitude.toFixed(4)}`;
}

export function isFavorite(
  favorites: readonly FavoritePlace[],
  place: Pick<ChosenLocation, "latitude" | "longitude">,
): boolean {
  const key = coordKey(place);
  return favorites.some((item) => coordKey(item) === key);
}

/** Adds a place at the end; returns the same list when already saved or full. */
export function addFavorite(
  favorites: readonly FavoritePlace[],
  place: FavoritePlace,
): FavoritePlace[] {
  if (isFavorite(favorites, place) || favorites.length >= MAX_FAVORITES) {
    return [...favorites];
  }
  return [...favorites, place];
}

export function removeFavorite(
  favorites: readonly FavoritePlace[],
  place: Pick<ChosenLocation, "latitude" | "longitude">,
): FavoritePlace[] {
  const key = coordKey(place);
  return favorites.filter((item) => coordKey(item) !== key);
}

/**
 * Moves a place to the front (most recently used on top); adds it at the
 * front when missing. Used when a place is saved, selected or restored
 * after undo. Never exceeds MAX_FAVORITES.
 */
export function touchFavorite(
  favorites: readonly FavoritePlace[],
  place: FavoritePlace,
): FavoritePlace[] {
  const rest = removeFavorite(favorites, place);
  return [place, ...rest].slice(0, MAX_FAVORITES);
}

/** Tolerant parse of the stored JSON: drops invalid entries and duplicates. */
export function parseFavorites(raw: string | null): FavoritePlace[] {
  if (!raw) {
    return [];
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) {
    return [];
  }
  let result: FavoritePlace[] = [];
  for (const entry of parsed) {
    if (typeof entry !== "object" || entry === null) {
      continue;
    }
    const { latitude, longitude, name } = entry as Record<string, unknown>;
    const cleanName = sanitizePlaceName(typeof name === "string" ? name : null);
    if (
      typeof latitude !== "number" ||
      typeof longitude !== "number" ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      !isInModelDomain(latitude, longitude) ||
      !cleanName
    ) {
      continue;
    }
    result = addFavorite(result, { latitude, longitude, name: cleanName });
  }
  return result;
}

export function readFavorites(): FavoritePlace[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    return parseFavorites(window.localStorage.getItem(FAVORITES_KEY));
  } catch {
    return [];
  }
}

export function writeFavorites(favorites: readonly FavoritePlace[]): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
  } catch {
    /* ignore quota / private mode */
  }
}
