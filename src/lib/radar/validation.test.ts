import { describe, expect, it } from "vitest";

import {
  assertWhitelistedLayer,
  parseRadarBboxQuery,
  parseRadarFrameQuery,
} from "./validation";

describe("parseRadarFrameQuery", () => {
  it("valideert tijd en standaardafmetingen", () => {
    const params = new URLSearchParams({ time: "2026-11-19T18:50:00Z" });
    const result = parseRadarFrameQuery(params);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.width).toBe(768);
      expect(result.value.height).toBe(768);
    }
  });

  it("weigert te grote afbeeldingen", () => {
    const params = new URLSearchParams({
      time: "2026-11-19T18:50:00Z",
      width: "2000",
      height: "768",
    });
    expect(parseRadarFrameQuery(params).ok).toBe(false);
  });

  it("weigert onbekende layer", () => {
    const params = new URLSearchParams({
      time: "2026-11-19T18:50:00Z",
      layer: "evil",
    });
    expect(parseRadarFrameQuery(params).ok).toBe(false);
  });
});

describe("parseRadarBboxQuery", () => {
  it("gebruikt NL-bbox als default", () => {
    const result = parseRadarBboxQuery(new URLSearchParams());
    expect(result.ok).toBe(true);
  });

  it("weigert bbox buiten KNMI-radarextent", () => {
    const params = new URLSearchParams({ bbox: "-1,50,12,54" });
    expect(parseRadarBboxQuery(params).ok).toBe(false);
  });
});

describe("assertWhitelistedLayer", () => {
  it("staat alleen neerslaglaag toe", () => {
    expect(assertWhitelistedLayer("precipitation_real_time").ok).toBe(true);
    expect(assertWhitelistedLayer("Reflectivity").ok).toBe(false);
  });
});