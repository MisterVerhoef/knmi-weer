"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";

import type { FavoritePlace } from "@/lib/location/favorites";
import type {
  LocationLookupResponse,
  LocationSuggestResponse,
} from "@/lib/locations/types";
import { IconTrash } from "./icons/ChromeIcons";
import { Toast } from "./Toast";

const DEBOUNCE_MS = 300;
const UNDO_TOAST_MS = 6000;

type LocationSearchProps = {
  onSelect: (location: {
    name: string;
    latitude: number;
    longitude: number;
  }) => void;
  disabled?: boolean;
  /** Prefill when a place is chosen or URL contains naam. */
  selectedPlaceName?: string | null;
  inputRef?: RefObject<HTMLInputElement | null>;
  /** Saved places (this device only): shown while the field is focused and not being edited. */
  favorites?: readonly FavoritePlace[];
  onSelectFavorite?: (place: FavoritePlace) => void;
  onRemoveFavorite?: (place: FavoritePlace) => void;
  /** Restores a removed place (same coordinates and name), e.g. via the undo toast. */
  onUndoRemoveFavorite?: (place: FavoritePlace) => void;
};

export function LocationSearch({
  onSelect,
  disabled,
  selectedPlaceName,
  inputRef,
  favorites = [],
  onSelectFavorite,
  onRemoveFavorite,
  onUndoRemoveFavorite,
}: LocationSearchProps) {
  const inputId = useId();
  const listboxId = useId();
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<
    LocationSuggestResponse["results"]
  >([]);
  const [open, setOpen] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [status, setStatus] = useState<string | null>(null);
  const [lastFetchedQuery, setLastFetchedQuery] = useState<string | null>(null);
  const [focusWithin, setFocusWithin] = useState(false);
  const [favoritesDismissed, setFavoritesDismissed] = useState(false);
  const [removedFavorite, setRemovedFavorite] = useState<FavoritePlace | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const undoToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const suppressListUntilEditRef = useRef(false);
  /**
   * Text we put in the field ourselves (chosen place, URL naam, "Mijn
   * locatie"). It is a label, not a search: never geocode it until the user
   * edits the field.
   */
  const prefilledQueryRef = useRef<string | null>(null);

  const closeList = useCallback(() => {
    setOpen(false);
    setActiveIndex(-1);
  }, []);

  useEffect(() => {
    return () => {
      if (undoToastTimerRef.current) {
        clearTimeout(undoToastTimerRef.current);
      }
    };
  }, []);

  const handleRemoveFavorite = useCallback(
    (place: FavoritePlace) => {
      onRemoveFavorite?.(place);
      setRemovedFavorite(place);
      if (undoToastTimerRef.current) {
        clearTimeout(undoToastTimerRef.current);
      }
      undoToastTimerRef.current = setTimeout(() => setRemovedFavorite(null), UNDO_TOAST_MS);
    },
    [onRemoveFavorite],
  );

  const handleUndoRemoveFavorite = useCallback(() => {
    if (undoToastTimerRef.current) {
      clearTimeout(undoToastTimerRef.current);
    }
    setRemovedFavorite((place) => {
      if (place) {
        onUndoRemoveFavorite?.(place);
      }
      return null;
    });
  }, [onUndoRemoveFavorite]);

  useEffect(() => {
    if (selectedPlaceName) {
      prefilledQueryRef.current = selectedPlaceName.trim();
      setQuery(selectedPlaceName);
      suppressListUntilEditRef.current = true;
      closeList();
    }
  }, [selectedPlaceName, closeList]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        closeList();
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [closeList]);

  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    const trimmed = query.trim();
    if (prefilledQueryRef.current !== null && trimmed === prefilledQueryRef.current) {
      setSuggestions([]);
      setOpen(false);
      setFetching(false);
      setLastFetchedQuery(null);
      setStatus(null);
      return;
    }
    if (trimmed.length < 2) {
      setSuggestions([]);
      setOpen(false);
      setFetching(false);
      setLastFetchedQuery(null);
      setStatus(trimmed.length === 0 ? null : "Typ minimaal 2 tekens.");
      return;
    }

    setFetching(true);
    setStatus("Zoeken…");

    debounceRef.current = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/locations?${new URLSearchParams({ q: trimmed })}`,
        );
        if (!response.ok) {
          setSuggestions([]);
          setLastFetchedQuery(trimmed);
          setStatus("Zoeken mislukt. Probeer het opnieuw.");
          if (!suppressListUntilEditRef.current) {
            setOpen(false);
          }
          return;
        }
        const data = (await response.json()) as LocationSuggestResponse;
        setSuggestions(data.results);
        setLastFetchedQuery(trimmed);

        if (suppressListUntilEditRef.current) {
          setOpen(false);
        } else {
          setOpen(true);
          setActiveIndex(data.results.length > 0 ? 0 : -1);
        }

        setStatus(
          data.results.length === 0
            ? "Geen resultaten."
            : `${data.results.length} suggestie(s).`,
        );
      } catch {
        setSuggestions([]);
        setLastFetchedQuery(trimmed);
        setStatus("Zoeken mislukt. Probeer het opnieuw.");
        setOpen(false);
      } finally {
        setFetching(false);
      }
    }, DEBOUNCE_MS);

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [query]);

  const selectById = async (id: string) => {
    setSelecting(true);
    setStatus("Locatie laden…");
    suppressListUntilEditRef.current = true;
    closeList();

    try {
      const response = await fetch(
        `/api/locations?${new URLSearchParams({ id })}`,
      );
      if (!response.ok) {
        setStatus("Locatie niet gevonden.");
        suppressListUntilEditRef.current = false;
        return;
      }
      const data = (await response.json()) as LocationLookupResponse;
      prefilledQueryRef.current = data.location.name.trim();
      setQuery(data.location.name);
      setStatus(null);
      onSelect({
        name: data.location.name,
        latitude: data.location.latitude,
        longitude: data.location.longitude,
      });
    } catch {
      setStatus("Locatie niet gevonden.");
      suppressListUntilEditRef.current = false;
    } finally {
      setSelecting(false);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || suggestions.length === 0) {
      if (e.key === "Escape") {
        closeList();
        setFavoritesDismissed(true);
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (e.key === "Enter" && activeIndex >= 0) {
      e.preventDefault();
      const item = suggestions[activeIndex];
      void selectById(item.id);
    } else if (e.key === "Escape") {
      closeList();
    }
  };

  const trimmedQuery = query.trim();
  // Also with zero favourites the popover opens on focus, with empty-state copy.
  const showFavorites =
    focusWithin &&
    !favoritesDismissed &&
    !(open && suggestions.length > 0) &&
    (trimmedQuery === "" || trimmedQuery === prefilledQueryRef.current);

  const showNoResults =
    !fetching &&
    lastFetchedQuery !== null &&
    lastFetchedQuery === query.trim() &&
    query.trim().length >= 2 &&
    suggestions.length === 0;

  return (
    <div
      ref={containerRef}
      className="relative w-full"
      onFocus={() => setFocusWithin(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setFocusWithin(false);
        }
      }}
    >
      <label htmlFor={inputId} className="sr-only">
        Zoek een plaats in Nederland
      </label>
      <input
        id={inputId}
        type="search"
        role="combobox"
        aria-expanded={open && suggestions.length > 0}
        aria-controls={listboxId}
        aria-activedescendant={
          activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined
        }
        aria-autocomplete="list"
        aria-busy={fetching || selecting}
        autoComplete="off"
        disabled={disabled}
        placeholder="Zoek woonplaats, gemeente of adres…"
        value={query}
        onChange={(e) => {
          suppressListUntilEditRef.current = false;
          prefilledQueryRef.current = null;
          setQuery(e.target.value);
        }}
        onFocus={() => {
          setFavoritesDismissed(false);
          if (
            !suppressListUntilEditRef.current &&
            suggestions.length > 0 &&
            query.trim().length >= 2
          ) {
            setOpen(true);
          }
        }}
        onKeyDown={onKeyDown}
        className="focus-ring w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-4 py-2.5 text-[var(--foreground)] placeholder:text-[var(--muted)] disabled:opacity-50"
        data-testid="location-search-input"
        ref={inputRef}
      />

      <p className="sr-only" aria-live="polite">
        {status}
      </p>

      {showNoResults ? (
        <p
          className="mt-2 text-sm text-[var(--muted)]"
          data-testid="location-no-results"
        >
          Geen plaats gevonden voor &lsquo;{query.trim()}&rsquo;
        </p>
      ) : null}

      {showFavorites ? (
        <div
          role="group"
          aria-label="Favorieten"
          className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-lg border border-[var(--border)] bg-[var(--card)] py-1 shadow-lg"
          data-testid="favorites-list"
        >
          {favorites.length === 0 ? (
            <p
              className="px-4 py-3 text-sm text-[var(--muted)]"
              data-testid="favorites-empty"
            >
              Nog geen favorieten. Kies een plek en tik op de ster.
            </p>
          ) : (
            <>
              <p className="px-4 pb-1 pt-1 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                Favorieten
              </p>
              <ul>
                {favorites.map((place) => (
                  <li
                    key={`${place.latitude},${place.longitude}`}
                    className="flex items-stretch"
                    data-testid="favorite-item"
                  >
                    <button
                      type="button"
                      className="focus-ring min-h-11 min-w-0 flex-1 truncate px-4 text-left text-sm font-medium hover:bg-[var(--background)]"
                      onClick={() => {
                        setFavoritesDismissed(true);
                        onSelectFavorite?.(place);
                      }}
                      data-testid="favorite-select"
                    >
                      {place.name}
                    </button>
                    <button
                      type="button"
                      className="focus-ring flex min-h-[2.75rem] min-w-[2.75rem] shrink-0 items-center justify-center text-[var(--muted)] hover:bg-[var(--error-bg)] hover:text-[var(--error-border)]"
                      onClick={() => handleRemoveFavorite(place)}
                      aria-label={`Verwijder ${place.name} uit favorieten`}
                      data-testid="favorite-remove"
                    >
                      <IconTrash className="h-5 w-5" />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      ) : null}

      {removedFavorite
        ? createPortal(
            <Toast
              message={`${removedFavorite.name} verwijderd`}
              actionLabel="Ongedaan maken"
              onAction={handleUndoRemoveFavorite}
              testId="favorite-removed-toast"
              actionTestId="favorite-undo"
            />,
            document.body,
          )
        : null}

      {open && suggestions.length > 0 ? (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-lg border border-[var(--border)] bg-[var(--card)] py-1 shadow-lg"
          data-testid="location-suggestions"
        >
          {suggestions.map((item, index) => (
            <li
              key={item.id}
              id={`${listboxId}-option-${index}`}
              role="option"
              aria-selected={index === activeIndex}
            >
              <button
                type="button"
                tabIndex={-1}
                className={`w-full px-4 py-2 text-left text-sm hover:bg-[var(--background)] ${
                  index === activeIndex ? "bg-[var(--background)]" : ""
                }`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => void selectById(item.id)}
              >
                <span className="block font-medium">{item.name}</span>
                {item.subtitle ? (
                  <span className="text-xs text-[var(--muted)]">
                    {item.subtitle}
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}