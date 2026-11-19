"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import type {
  LocationLookupResponse,
  LocationSuggestResponse,
} from "@/lib/locations/types";

const DEBOUNCE_MS = 300;

type LocationSearchProps = {
  onSelect: (location: {
    name: string;
    latitude: number;
    longitude: number;
  }) => void;
  disabled?: boolean;
};

export function LocationSearch({ onSelect, disabled }: LocationSearchProps) {
  const inputId = useId();
  const listboxId = useId();
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<
    LocationSuggestResponse["results"]
  >([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [status, setStatus] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const closeList = useCallback(() => {
    setOpen(false);
    setActiveIndex(-1);
  }, []);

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
    if (trimmed.length < 2) {
      setSuggestions([]);
      setOpen(false);
      setLoading(false);
      setStatus(trimmed.length === 0 ? null : "Typ minimaal 2 tekens.");
      return;
    }

    setLoading(true);
    setStatus("Zoeken…");

    debounceRef.current = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/locations?${new URLSearchParams({ q: trimmed })}`,
        );
        if (!response.ok) {
          setSuggestions([]);
          setStatus("Zoeken mislukt. Probeer het opnieuw.");
          setOpen(false);
          return;
        }
        const data = (await response.json()) as LocationSuggestResponse;
        setSuggestions(data.results);
        setOpen(data.results.length > 0);
        setActiveIndex(data.results.length > 0 ? 0 : -1);
        setStatus(
          data.results.length === 0
            ? "Geen resultaten."
            : `${data.results.length} suggestie(s).`,
        );
      } catch {
        setSuggestions([]);
        setStatus("Zoeken mislukt. Probeer het opnieuw.");
        setOpen(false);
      } finally {
        setLoading(false);
      }
    }, DEBOUNCE_MS);

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [query]);

  const selectById = async (id: string, label: string) => {
    setLoading(true);
    setStatus("Locatie laden…");
    try {
      const response = await fetch(
        `/api/locations?${new URLSearchParams({ id })}`,
      );
      if (!response.ok) {
        setStatus("Locatie niet gevonden.");
        return;
      }
      const data = (await response.json()) as LocationLookupResponse;
      setQuery(label);
      closeList();
      setStatus(null);
      onSelect({
        name: data.location.name,
        latitude: data.location.latitude,
        longitude: data.location.longitude,
      });
    } catch {
      setStatus("Locatie niet gevonden.");
    } finally {
      setLoading(false);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || suggestions.length === 0) {
      if (e.key === "Escape") {
        closeList();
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
      void selectById(item.id, item.label);
    } else if (e.key === "Escape") {
      closeList();
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <label htmlFor={inputId} className="sr-only">
        Zoek een plaats in Nederland
      </label>
      <input
        id={inputId}
        type="search"
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={
          activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined
        }
        aria-autocomplete="list"
        autoComplete="off"
        disabled={disabled || loading}
        placeholder="Zoek woonplaats, gemeente of adres…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => {
          if (suggestions.length > 0) {
            setOpen(true);
          }
        }}
        onKeyDown={onKeyDown}
        className="focus-ring w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-4 py-2.5 text-[var(--foreground)] placeholder:text-[var(--muted)] disabled:opacity-50"
        data-testid="location-search-input"
      />
      <p className="sr-only" aria-live="polite">
        {status}
      </p>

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
                className={`focus-ring w-full px-4 py-2 text-left text-sm hover:bg-[var(--background)] ${
                  index === activeIndex ? "bg-[var(--background)]" : ""
                }`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => void selectById(item.id, item.label)}
              >
                <span className="block font-medium">{item.label}</span>
                <span className="text-xs capitalize text-[var(--muted)]">
                  {item.type}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}