import { describe, expect, it } from "vitest";

import {
  expandWmsTimeDimension,
  isValidRadarFrameTime,
  parseIsoPeriodToMs,
} from "./parse-time";

describe("parseIsoPeriodToMs", () => {
  it("herkent PT5M", () => {
    expect(parseIsoPeriodToMs("PT5M")).toBe(5 * 60 * 1000);
  });
});

describe("expandWmsTimeDimension", () => {
  it("genereert 5-minuten stamps en beperkt tot maxFrames", () => {
    const value = "2026-11-19T17:00:00Z/2026-11-19T18:00:00Z/PT5M";
    const frames = expandWmsTimeDimension(value, { maxFrames: 5 });
    expect(frames).toHaveLength(5);
    expect(frames[0]).toBe("2026-11-19T17:40:00Z");
    expect(frames[4]).toBe("2026-11-19T18:00:00Z");
  });
});

describe("isValidRadarFrameTime", () => {
  it("accepteert 5-minuten raster in UTC", () => {
    expect(isValidRadarFrameTime("2026-11-19T18:50:00Z")).toBe(true);
  });

  it("wijst af bij ongeldig formaat", () => {
    expect(isValidRadarFrameTime("2026-11-19T18:52:00Z")).toBe(false);
    expect(isValidRadarFrameTime("niet-iso")).toBe(false);
  });
});