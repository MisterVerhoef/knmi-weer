"use client";

import type { FavoritePlace } from "@/lib/location/favorites";
import type { ChosenLocation } from "@/lib/location/persist";

import { IconStar } from "../icons/ChromeIcons";

type FavoriteLocationChipsProps = {
  favorites: readonly FavoritePlace[];
  location: ChosenLocation | null;
  onSelect: (place: FavoritePlace) => void;
};

export function FavoriteLocationChips({
  favorites,
  location,
  onSelect,
}: FavoriteLocationChipsProps) {
  if (favorites.length === 0) {
    return null;
  }

  return (
    <div className="d6-fav-chips" data-testid="favorite-location-chips">
      {favorites.map((place) => {
        const active =
          location &&
          Math.abs(location.latitude - place.latitude) < 0.0001 &&
          Math.abs(location.longitude - place.longitude) < 0.0001;
        return (
          <button
            key={`${place.latitude}-${place.longitude}-${place.name}`}
            type="button"
            className={`d6-fav-chip focus-ring${active ? " d6-fav-chip--active" : ""}`}
            onClick={() => onSelect(place)}
            aria-current={active ? "location" : undefined}
          >
            {active ? <IconStar filled className="h-3.5 w-3.5 shrink-0" /> : null}
            <span className="truncate">{place.name}</span>
          </button>
        );
      })}
    </div>
  );
}