import { describe, expect, it } from "vitest";

import {
  buildRadarLegendGradient,
  RADAR_LEGEND_STOPS,
} from "./legend";
import { buildRadarLegendSvg } from "./legend-graphic";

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

describe("buildRadarLegendSvg", () => {
  it("levert SVG met alle stopkleuren", () => {
    const { body, contentType } = buildRadarLegendSvg();
    expect(contentType).toBe("image/svg+xml");
    expect(body).toContain("<svg");
    expect(body).toContain("#8b4db8");
    expect(body).toContain("0,2");
  });
});