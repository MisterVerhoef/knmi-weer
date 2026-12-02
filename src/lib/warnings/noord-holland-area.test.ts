import { describe, expect, it } from "vitest";

import { geometryContains, isWarningGeometry } from "@/lib/warnings/geometry";
import type { WarningGeometry } from "@/lib/warnings/types";

import noordHollandArea from "../../../e2e/fixtures/noord-holland-area.json";

const geometry = noordHollandArea as WarningGeometry;

describe("e2e/fixtures/noord-holland-area.json", () => {
  it("is a valid MultiPolygon with closed rings ([lon, lat])", () => {
    expect(isWarningGeometry(noordHollandArea)).toBe(true);
    expect(geometry.type).toBe("MultiPolygon");
    for (const polygon of geometry.coordinates as number[][][][]) {
      for (const ring of polygon) {
        expect(ring.length).toBeGreaterThanOrEqual(4);
        expect(ring[0]).toEqual(ring[ring.length - 1]);
        for (const [lon, lat] of ring) {
          expect(lon).toBeGreaterThan(0);
          expect(lat).toBeGreaterThan(0);
        }
      }
    }
  });

  it("is the provincial outline (vasteland + Texel), not a bounding-box rectangle", () => {
    const polygons = geometry.coordinates as number[][][][];
    expect(polygons).toHaveLength(2);
    // A bbox rectangle ring would have exactly 5 positions (4 corners + closure).
    for (const polygon of polygons) {
      expect(polygon[0]!.length).toBeGreaterThan(5);
    }
  });

  it("covers Amsterdam and Texel but not De Bilt", () => {
    expect(geometryContains(geometry, 4.9, 52.37)).toBe(true); // Amsterdam
    expect(geometryContains(geometry, 4.8, 53.1)).toBe(true); // Texel
    expect(geometryContains(geometry, 5.177, 52.101)).toBe(false); // De Bilt
  });
});
