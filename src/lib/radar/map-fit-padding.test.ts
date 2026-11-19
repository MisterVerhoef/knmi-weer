import { describe, expect, it } from "vitest";

import { mapFitPaddingForLayout } from "./map-fit-padding";

describe("mapFitPaddingForLayout", () => {
  it("gebruikt vaste overlay-padding op desktop (paneel verkleint kolom al)", () => {
    const padding = mapFitPaddingForLayout({
      isDesktop: true,
      panelOpen: true,
      chromeBottomPx: 112,
      viewportWidth: 1280,
    });
    expect(padding.right).toBe(16);
    expect(padding.top).toBeGreaterThan(100);
  });

  it("vergroot onder-padding op mobiel voor sheet en chrome", () => {
    const padding = mapFitPaddingForLayout({
      isDesktop: false,
      panelOpen: false,
      chromeBottomPx: 140,
      viewportWidth: 390,
    });
    expect(padding.bottom).toBeGreaterThan(300);
  });
});