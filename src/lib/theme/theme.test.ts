import { describe, expect, it } from "vitest";

import {
  applyTheme,
  parseStoredTheme,
  resolveTheme,
  THEME_INIT_SCRIPT,
  THEME_STORAGE_KEY,
} from "./theme";

describe("theme", () => {
  it("parses system and explicit choices, ignores junk", () => {
    expect(parseStoredTheme("system")).toBe("system");
    expect(parseStoredTheme("dark")).toBe("dark");
    expect(parseStoredTheme("light")).toBe("light");
    expect(parseStoredTheme("auto")).toBeNull();
    expect(parseStoredTheme("")).toBeNull();
    expect(parseStoredTheme(null)).toBeNull();
    expect(parseStoredTheme(undefined)).toBeNull();
  });
  it("follows the system unless an explicit choice is stored", () => {
    expect(resolveTheme(null, true)).toBe("dark");
    expect(resolveTheme(null, false)).toBe("light");
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
  it("applyTheme sets data-theme for explicit choices and removes it for system", () => {
    applyTheme("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    applyTheme("light");
    expect(document.documentElement.dataset.theme).toBe("light");
    applyTheme("system");
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });
  it("init script applies stored light/dark, never system or junk", () => {
    const run = (value: string | null) => {
      const doc = { documentElement: { dataset: {} as Record<string, string> } };
      const storage = { getItem: (k: string) => (k === THEME_STORAGE_KEY ? value : null) };
      new Function("localStorage", "document", THEME_INIT_SCRIPT)(storage, doc);
      return doc.documentElement.dataset.theme;
    };
    expect(run("dark")).toBe("dark");
    expect(run("light")).toBe("light");
    expect(run("system")).toBeUndefined();
    expect(run("x")).toBeUndefined();
    expect(run(null)).toBeUndefined();
  });
});
