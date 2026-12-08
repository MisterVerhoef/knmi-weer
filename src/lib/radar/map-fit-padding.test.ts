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

  it("houdt de pin rechts van de weerplaat op mobiel (plateRightPx)", () => {
    const zonderPlaat = mapFitPaddingForLayout({
      isDesktop: false,
      panelOpen: false,
      chromeBottomPx: 140,
      viewportWidth: 375,
    });
    expect(zonderPlaat.left).toBe(12);

    const metPlaat = mapFitPaddingForLayout({
      isDesktop: false,
      panelOpen: false,
      chromeBottomPx: 140,
      viewportWidth: 375,
      plateRightPx: 251,
    });
    expect(metPlaat.left).toBe(251 + 8);
    // Alleen de linkerkant verandert; top en bottom blijven gelijk.
    expect(metPlaat.top).toBe(zonderPlaat.top);
    expect(metPlaat.bottom).toBe(zonderPlaat.bottom);
  });

  it("reserveert de gemeten radarkaart onderin op mobiel (radarChromePx)", () => {
    const padding = mapFitPaddingForLayout({
      isDesktop: false,
      panelOpen: false,
      chromeBottomPx: 140,
      viewportWidth: 390,
      radarChromePx: 230,
    });
    expect(padding.bottom).toBe(140 + 230 + 24);
    expect(padding.centerInPadding).toBe(true);
    const desktop = mapFitPaddingForLayout({
      isDesktop: true,
      panelOpen: true,
      chromeBottomPx: 112,
      viewportWidth: 1280,
      radarChromePx: 230,
    });
    expect(desktop.bottom).toBe(220);
  });

  it("negeert plateRightPx op desktop", () => {
    const padding = mapFitPaddingForLayout({
      isDesktop: true,
      panelOpen: true,
      chromeBottomPx: 112,
      viewportWidth: 1280,
      plateRightPx: 251,
    });
    expect(padding.left).toBe(12);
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
