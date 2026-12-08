import { isFavorite, type FavoritePlace } from "@/lib/location/favorites";
import type { ChosenLocation } from "@/lib/location/persist";

import { IconStar } from "./icons/ChromeIcons";

type FavoriteChipsProps = {
  favorites: readonly FavoritePlace[];
  /** The currently shown location; its chip is marked as active. */
  currentLocation: Pick<ChosenLocation, "latitude" | "longitude"> | null;
  onSelect: (place: FavoritePlace) => void;
};

/**
 * Horizontal strip of favourite-place chips under the mobile search field.
 * The active chip reuses the same lat/lon comparison as `isFavorite`.
 */
export function FavoriteChips({
  favorites,
  currentLocation,
  onSelect,
}: FavoriteChipsProps) {
  if (favorites.length === 0) {
    return null;
  }

  return (
    <div
      className="favorite-chips"
      role="group"
      aria-label="Favorieten"
      data-testid="favorite-chips"
    >
      {favorites.map((place) => {
        // isFavorite([place], currentLocation) applies the exact same
        // coordinate comparison the app uses elsewhere.
        const active = currentLocation
          ? isFavorite([place], currentLocation)
          : false;
        return (
          <button
            key={`${place.latitude.toFixed(4)},${place.longitude.toFixed(4)}`}
            type="button"
            className={`glass-chip focus-ring${active ? " glass-chip--active" : ""}`}
            aria-current={active ? "true" : undefined}
            data-testid="favorite-chip"
            onClick={() => onSelect(place)}
          >
            {active ? <IconStar filled className="h-3 w-3 shrink-0" /> : null}
            <span className="max-w-32 truncate">{place.name}</span>
          </button>
        );
      })}
    </div>
  );
}
