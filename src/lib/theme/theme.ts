export type Theme = "light" | "dark";

/** Stored preference: an explicit light/dark choice, or "system" to follow the OS. */
export type ThemePreference = "system" | Theme;

export const THEME_STORAGE_KEY = "knmi-weer:theme";

/** Only "system", "light" or "dark" count; anything else means "follow the system". */
export function parseStoredTheme(raw: string | null | undefined): ThemePreference | null {
  return raw === "system" || raw === "light" || raw === "dark" ? raw : null;
}

export function resolveTheme(stored: ThemePreference | null, systemDark: boolean): Theme {
  if (stored === "light" || stored === "dark") {
    return stored;
  }
  return systemDark ? "dark" : "light";
}

export function readStoredTheme(): ThemePreference | null {
  try {
    return parseStoredTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function storeTheme(preference: ThemePreference): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Blocked or full storage: the choice still applies for this visit.
  }
}

export function applyTheme(preference: ThemePreference): void {
  if (preference === "system") {
    // No data-theme: CSS follows prefers-color-scheme on its own.
    delete document.documentElement.dataset.theme;
  } else {
    document.documentElement.dataset.theme = preference;
  }
}

/**
 * Runs in <head> before first paint (no flash of the wrong theme). Only sets
 * data-theme for an explicit stored light/dark choice; "system" or a missing
 * value leaves the attribute off so CSS media queries decide.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(t==="light"||t==="dark"){document.documentElement.dataset.theme=t;}}catch(e){}})();`;
