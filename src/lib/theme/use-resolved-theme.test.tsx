import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { useResolvedTheme } from "./use-resolved-theme";

type MediaListener = (event: { matches: boolean }) => void;

/** Minimal matchMedia stub with a controllable `matches` and change events. */
function stubMatchMedia(initialMatches: boolean) {
  let matches = initialMatches;
  const listeners = new Set<MediaListener>();
  const media = {
    get matches() {
      return matches;
    },
    media: "(prefers-color-scheme: dark)",
    addEventListener: (_type: string, listener: MediaListener) => {
      listeners.add(listener);
    },
    removeEventListener: (_type: string, listener: MediaListener) => {
      listeners.delete(listener);
    },
    setMatches(next: boolean) {
      matches = next;
      listeners.forEach((listener) => listener({ matches: next }));
    },
  };
  window.matchMedia = (() => media) as unknown as typeof window.matchMedia;
  return media;
}

describe("useResolvedTheme", () => {
  beforeEach(() => {
    delete document.documentElement.dataset.theme;
  });

  afterEach(() => {
    cleanup();
    delete document.documentElement.dataset.theme;
  });

  it("volgt prefers-color-scheme als er geen data-theme is", () => {
    const media = stubMatchMedia(true);
    const dark = renderHook(() => useResolvedTheme());
    expect(dark.result.current).toBe("dark");
    dark.unmount();

    const lightMedia = stubMatchMedia(false);
    const light = renderHook(() => useResolvedTheme());
    expect(light.result.current).toBe("light");
    light.unmount();
    expect(lightMedia.matches).toBe(false);
    expect(media.matches).toBe(true);
  });

  it("een expliciete data-theme wint van het systeem", () => {
    stubMatchMedia(true);
    document.documentElement.dataset.theme = "light";
    const { result } = renderHook(() => useResolvedTheme());
    expect(result.current).toBe("light");
  });

  it("reageert op data-theme-wijzigingen (MutationObserver)", async () => {
    stubMatchMedia(false);
    const { result } = renderHook(() => useResolvedTheme());
    expect(result.current).toBe("light");
    // MutationObserver-callbacks landen in een microtask; even flushen.
    await act(async () => {
      document.documentElement.dataset.theme = "dark";
      await Promise.resolve();
    });
    expect(result.current).toBe("dark");
    await act(async () => {
      delete document.documentElement.dataset.theme;
      await Promise.resolve();
    });
    expect(result.current).toBe("light");
  });

  it("reageert op wijzigingen van prefers-color-scheme", () => {
    const media = stubMatchMedia(false);
    const { result } = renderHook(() => useResolvedTheme());
    expect(result.current).toBe("light");
    act(() => {
      media.setMatches(true);
    });
    expect(result.current).toBe("dark");
  });

  it("negeert ongeldige data-theme-waarden", () => {
    stubMatchMedia(true);
    document.documentElement.dataset.theme = "system";
    const { result } = renderHook(() => useResolvedTheme());
    expect(result.current).toBe("dark");
  });
});
