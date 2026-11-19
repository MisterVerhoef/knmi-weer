import { describe, expect, it } from "vitest";

import {
  buildRadarLegendGradient,
  RADAR_LEGEND_STOPS,
} from "./legend";

describe("RADAR_LEGEND_STOPS", () => {
  it("gebruikt Nederlandse decimalen", () => {
    expect(RADAR_LEGEND_STOPS.some((s) => s.label === "0,2")).toBe(true);
    expect(RADAR_LEGEND_STOPS.at(-1)?.label).toBe(">40");
  });
});

describe("buildRadarLegendGradient", () => {
  it("levert een horizontale gradient-string", () => {
    const gradient = buildRadarLegendGradient();
    expect(gradient.startsWith("linear-gradient(to right,")).toBe(true);
    expect(gradient).toContain("#8b4db8");
  });
});