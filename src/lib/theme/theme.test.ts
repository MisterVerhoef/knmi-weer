import { describe, expect, it } from "vitest";

import { parseStoredTheme, resolveTheme, THEME_INIT_SCRIPT, THEME_STORAGE_KEY } from "./theme";

describe("theme", () => {
  it("parses only explicit choices", () => {
    expect(parseStoredTheme("dark")).toBe("dark");
    expect(parseStoredTheme("light")).toBe("light");
    expect(parseStoredTheme("auto")).toBeNull();
    expect(parseStoredTheme(null)).toBeNull();
  });
  it("follows the system unless a choice is stored", () => {
    expect(resolveTheme(null, true)).toBe("dark");
    expect(resolveTheme(null, false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
  it("init script applies a stored choice and ignores junk", () => {
    const run = (value: string | null) => {
      const doc = { documentElement: { dataset: {} as Record<string, string> } };
      const storage = { getItem: (k: string) => (k === THEME_STORAGE_KEY ? value : null) };
      new Function("localStorage", "document", THEME_INIT_SCRIPT)(storage, doc);
      return doc.documentElement.dataset.theme;
    };
    expect(run("dark")).toBe("dark");
    expect(run("light")).toBe("light");
    expect(run("x")).toBeUndefined();
    expect(run(null)).toBeUndefined();
  });
});
