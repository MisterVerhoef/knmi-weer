import { describe, expect, it } from "vitest";

import { clampFitPaddingToCanvas, mapFitPaddingForLayout } from "./map-fit-padding";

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
    expect(padding.bottom).toBeGreaterThan(180);
  });
});
describe("clampFitPaddingToCanvas", () => {
  const pad = { top: 200, right: 16, bottom: 240, left: 16 };
  it("laat padding staan als er ruimte genoeg is", () => {
    expect(clampFitPaddingToCanvas(pad, 390, 844)).toEqual(pad);
  });
  it("schaalt padding terug als de kaart grotendeels bedekt is", () => {
    const clamped = clampFitPaddingToCanvas(pad, 390, 300)!;
    expect(clamped.top + clamped.bottom).toBeLessThanOrEqual(300 - 32);
    expect(clamped.top / clamped.bottom).toBeCloseTo(200 / 240, 1);
    expect(clamped.left).toBe(16);
  });
  it("geeft null bij een canvas zonder hoogte", () => {
    expect(clampFitPaddingToCanvas(pad, 390, 0)).toBeNull();
  });
});
