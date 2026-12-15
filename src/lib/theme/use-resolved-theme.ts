"use client";

import { useSyncExternalStore } from "react";

import type { Theme } from "./theme";

const DARK_QUERY = "(prefers-color-scheme: dark)";

function readAttributeTheme(): Theme | null {
  const value = document.documentElement.dataset.theme;
  return value === "light" || value === "dark" ? value : null;
}

function getSnapshot(): Theme {
  const attribute = readAttributeTheme();
  if (attribute) {
    return attribute;
  }
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia(DARK_QUERY);
  // data-theme changes (explicit «Licht»/«Donker» keuze) are not media events,
  // so watch the <html> attribute directly as well.
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  media.addEventListener("change", onChange);
  return () => {
    observer.disconnect();
    media.removeEventListener("change", onChange);
  };
}

/** Server snapshot: light, so SSR markup never depends on the client scheme. */
function getServerSnapshot(): Theme {
  return "light";
}

/**
 * The theme the app actually renders with: the explicit data-theme choice on
 * <html> when present, otherwise the OS-level prefers-color-scheme.
 */
export function useResolvedTheme(): Theme {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
