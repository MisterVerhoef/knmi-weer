"use client";

import { useEffect, useState } from "react";

import {
  applyTheme,
  readStoredTheme,
  resolveTheme,
  storeTheme,
  type Theme,
} from "@/lib/theme/theme";

const SYSTEM_QUERY = "(prefers-color-scheme: dark)";

function currentTheme(): Theme {
  return resolveTheme(readStoredTheme(), window.matchMedia(SYSTEM_QUERY).matches);
}

/** Light/dark switch. Default follows the system; a click stores an explicit choice. */
export function ThemeToggle({ className }: { className?: string }) {
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    setTheme(currentTheme());
    const media = window.matchMedia(SYSTEM_QUERY);
    const onChange = () => {
      if (!readStoredTheme()) setTheme(currentTheme());
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  const dark = theme === "dark";
  return (
    <button
      type="button"
      className={`focus-ring inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-sm font-medium text-[var(--foreground)] hover:bg-[var(--background)] ${className ?? ""}`}
      aria-pressed={dark}
      aria-label="Donkere modus"
      data-testid="theme-toggle"
      data-theme-state={theme ?? "system"}
      onClick={() => {
        const next: Theme = dark ? "light" : "dark";
        storeTheme(next);
        applyTheme(next);
        setTheme(next);
      }}
    >
      <svg aria-hidden className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {dark ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </>
        ) : (
          <path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" />
        )}
      </svg>
      <span>{dark ? "Donker" : "Licht"}</span>
    </button>
  );
}
