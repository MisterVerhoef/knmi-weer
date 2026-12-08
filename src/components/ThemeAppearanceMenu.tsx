"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

import {
  applyTheme,
  readStoredTheme,
  storeTheme,
  type ThemePreference,
} from "@/lib/theme/theme";

const OPTIONS: { id: ThemePreference; label: string }[] = [
  { id: "system", label: "Systeem" },
  { id: "light", label: "Licht" },
  { id: "dark", label: "Donker" },
];

function IconDisplay() {
  return (
    <svg
      aria-hidden
      className="h-5 w-5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

/**
 * «Weergave» in the top bar: opens a small sheet with Systeem / Licht / Donker.
 * Keeps the same radiogroup test ids as {@link ThemeToggle} for e2e.
 */
export function ThemeAppearanceMenu() {
  const [open, setOpen] = useState(false);
  const [preference, setPreference] = useState<ThemePreference>("system");
  const wrapRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    setPreference(readStoredTheme() ?? "system");
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const select = (next: ThemePreference) => {
    storeTheme(next);
    applyTheme(next);
    setPreference(next);
  };

  const onOptionKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      nextIndex = (index + 1) % OPTIONS.length;
    } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      nextIndex = (index - 1 + OPTIONS.length) % OPTIONS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = OPTIONS.length - 1;
    }
    if (nextIndex === null) {
      return;
    }
    event.preventDefault();
    select(OPTIONS[nextIndex]!.id);
    optionRefs.current[nextIndex]?.focus();
  };

  return (
    <div
      ref={wrapRef}
      className={`theme-appearance-wrap${open ? " theme-appearance-wrap--open" : ""}`}
      data-testid="theme-appearance-wrap"
    >
      <button
        type="button"
        className="map-first-chrome-icon-button focus-ring"
        aria-label="Weergave"
        aria-expanded={open}
        aria-controls={open ? "theme-appearance-sheet" : undefined}
        data-testid="theme-appearance-trigger"
        onClick={() => setOpen((value) => !value)}
      >
        <IconDisplay />
      </button>
      <div
        id="theme-appearance-sheet"
        className="theme-appearance-sheet"
        role="dialog"
        aria-labelledby={titleId}
        hidden={!open}
        data-testid="theme-appearance-sheet"
      >
        <p id={titleId} className="theme-appearance-sheet__title">
          Weergave
        </p>
        <div
          role="radiogroup"
          aria-label="Weergave"
          data-testid="theme-toggle"
          data-theme-state={preference}
          className="theme-appearance-sheet__options"
        >
          {OPTIONS.map((option, index) => {
            const checked = preference === option.id;
            return (
              <button
                key={option.id}
                ref={(el) => {
                  optionRefs.current[index] = el;
                }}
                type="button"
                role="radio"
                aria-checked={checked}
                aria-label={`Weergave: ${option.label}`}
                tabIndex={checked ? 0 : -1}
                data-testid={`theme-option-${option.id}`}
                className="theme-appearance-option focus-ring"
                onClick={() => select(option.id)}
                onKeyDown={(event) => onOptionKeyDown(event, index)}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}