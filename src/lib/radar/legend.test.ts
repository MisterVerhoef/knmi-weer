import { describe, expect, it } from "vitest";

import {
  buildRadarLegendGradient,
  RADAR_LEGEND_STOPS,
  RADAR_LEGEND_TICKS,
} from "./legend";
import { buildRadarLegendSvg } from "./legend-graphic";
import { RAIN_BUCKETS } from "./pin-rain";

describe("RADAR_LEGEND_STOPS", () => {
  it("gebruikt exact het KNMI rainrate-palet (9 buckets uit RAIN_BUCKETS)", () => {
    expect(RADAR_LEGEND_STOPS).toHaveLength(RAIN_BUCKETS.length);
    expect(RADAR_LEGEND_STOPS.map((s) => s.color)).toEqual(
      RAIN_BUCKETS.map((b) => b.color),
    );
    expect(RADAR_LEGEND_STOPS[0]?.color).toBe("#98d8fa");
    expect(RADAR_LEGEND_STOPS.at(-1)?.color).toBe("#b949ee");
  });
});

describe("RADAR_LEGEND_TICKS", () => {
  it("plaatst de labels op de echte bucketgrenzen van de gradient", () => {
    expect(RADAR_LEGEND_TICKS).toEqual([
      { label: "0", at: 0 },
      { label: "2", at: 50 },
      { label: "10", at: 75 },
      { label: ">40", at: 100 },
    ]);
  });
});

describe("buildRadarLegendGradient", () => {
  it("levert de KNMI-gradient met 12,5% stappen", () => {
    const gradient = buildRadarLegendGradient();
    expect(gradient).toBe(
      "linear-gradient(to right, #98d8fa 0%, #1da9f4 12.5%, #31b7fe 25%, #0781f2 37.5%, #0268c6 50%, #ffd46d 62.5%, #feac31 75%, #dc5145 87.5%, #b949ee 100%)",
    );
  });
});

describe("buildRadarLegendSvg", () => {
  it("levert SVG met het KNMI-palet en de ticklabels op hun positie", () => {
    const { body, contentType } = buildRadarLegendSvg();
    expect(contentType).toBe("image/svg+xml");
    expect(body).toContain("<svg");
    expect(body).toContain("#98d8fa");
    expect(body).toContain("#b949ee");
    expect(body).toContain(">40");
    // «2» staat op 50% van de 320px-balk, niet op de evenredige positie.
    expect(body).toContain('x="160.0"');
    expect(body).toContain(">2</text>");
  });
});
