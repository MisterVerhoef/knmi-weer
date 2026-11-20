import { describe, expect, it } from "vitest";

import { RADAR_NL_BBOX } from "./constants";
import { RADAR_MAP_FIT_BOUNDS } from "./map-view";

describe("RADAR_MAP_FIT_BOUNDS", () => {
  it("ligt binnen de KNMI-radarextent", () => {
    const fit = RADAR_MAP_FIT_BOUNDS;
    const radar = RADAR_NL_BBOX;
    expect(fit.minLon).toBeGreaterThanOrEqual(radar.minLon);
    expect(fit.minLat).toBeGreaterThanOrEqual(radar.minLat);
    expect(fit.maxLon).toBeLessThanOrEqual(radar.maxLon);
    expect(fit.maxLat).toBeLessThanOrEqual(radar.maxLat);
  });
});