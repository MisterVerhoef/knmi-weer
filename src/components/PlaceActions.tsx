"use client";

import { isFavorite, type FavoritePlace } from "@/lib/location/favorites";
import type { ChosenLocation } from "@/lib/location/persist";

import { IconShare, IconStar } from "./icons/ChromeIcons";

type Variant = "icon" | "labelled";

const iconButtonClass =
  "map-first-chrome-icon-button focus-ring disabled:opacity-50";
const labelledButtonClass =
  "focus-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-sm font-medium text-[var(--foreground)] hover:bg-[var(--background)] disabled:opacity-50";

type FavoriteToggleProps = {
  location: ChosenLocation | null;
  favorites: readonly FavoritePlace[];
  onToggle: () => void;
  variant: Variant;
};

/** Star: saves or removes the chosen place. Favourites only live on this device. */
export function FavoriteToggleButton({
  location,
  favorites,
  onToggle,
  variant,
}: FavoriteToggleProps) {
  const saved = location ? isFavorite(favorites, location) : false;
  // WCAG 2.5.3: a button with visible text must carry that text in its name.
  const visible = saved ? "Bewaard" : "Bewaar plek";
  const iconLabel = location
    ? saved
      ? `Verwijder ${location.name} uit favorieten`
      : `Bewaar ${location.name} als favoriet`
    : "Bewaar plek als favoriet";
  const label =
    variant === "labelled" ? (location ? `${visible}: ${location.name}` : visible) : iconLabel;
  return (
    <button
      type="button"
      className={variant === "icon" ? iconButtonClass : labelledButtonClass}
      onClick={onToggle}
      disabled={!location}
      aria-pressed={saved}
      aria-label={label}
      data-testid="favorite-toggle"
    >
      <IconStar
        filled={saved}
        className={`h-5 w-5 ${saved ? "text-[var(--accent)]" : ""}`}
      />
      {variant === "labelled" ? <span>{saved ? "Bewaard" : "Bewaar plek"}</span> : null}
    </button>
  );
}

type ShareButtonProps = {
  disabled: boolean;
  onShare: () => void;
  variant: Variant;
};

export function ShareLinkButton({ disabled, onShare, variant }: ShareButtonProps) {
  return (
    <button
      type="button"
      className={variant === "icon" ? iconButtonClass : labelledButtonClass}
      onClick={onShare}
      disabled={disabled}
      aria-label="Deel link naar deze plek"
      data-testid="share-link"
    >
      <IconShare className="h-5 w-5" />
      {variant === "labelled" ? <span>Deel link</span> : null}
    </button>
  );
}

type PlaceActionsProps = {
  location: ChosenLocation | null;
  favorites: readonly FavoritePlace[];
  onToggleFavorite: () => void;
  onShare: () => void;
};

/**
 * Desktop row under the search field. On mobile the same two buttons sit in the
 * compact bar next to the place name (the unfolded panel stays as small as before).
 */
export function PlaceActions({
  location,
  favorites,
  onToggleFavorite,
  onShare,
}: PlaceActionsProps) {
  return (
    <div className="map-first-place-actions" data-testid="place-actions">
      <FavoriteToggleButton
        location={location}
        favorites={favorites}
        onToggle={onToggleFavorite}
        variant="labelled"
      />
      <ShareLinkButton disabled={!location} onShare={onShare} variant="labelled" />
    </div>
  );
}
