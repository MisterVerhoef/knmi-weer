import { describe, expect, it } from "vitest";

import {
  decodeTerrarium,
  HILLSHADE_MIN_RELIEF_M,
  HILLSHADE_SHADOW_ALPHA,
  localReliefMeters,
  mercatorMetersPerPixel,
  reliefDelta,
  renderHillshadeTile,
  tileIntersectsNlCoverage,
  tilePixelLonLat,
} from "./hillshade";
import { nlHillshadeCoverage } from "./nl-coverage";

describe("decodeTerrarium", () => {
  it("decodes sea level and a known high point", () => {
    expect(decodeTerrarium(128, 0, 0)).toBeCloseTo(0, 5);
    expect(decodeTerrarium(128, 100, 0)).toBeCloseTo(100, 5);
  });
});

describe("nlHillshadeCoverage", () => {
  it("is full inside the Netherlands and gone well outside the border", () => {
    expect(nlHillshadeCoverage(4.9, 52.37)).toBeGreaterThan(0.95);
    expect(nlHillshadeCoverage(5.69, 50.85)).toBeGreaterThan(0.95);
    expect(nlHillshadeCoverage(6.45, 50.85)).toBe(0);
    expect(nlHillshadeCoverage(3.2, 52.5)).toBe(0);
  });

  it("fades across the national border instead of cutting it off", () => {
    const vaals = nlHillshadeCoverage(6.018, 50.754);
    const aachen = nlHillshadeCoverage(6.1, 50.78);
    const far = nlHillshadeCoverage(6.45, 50.85);
    expect(vaals).toBeGreaterThan(0.7);
    expect(aachen).toBeGreaterThan(0.15);
    expect(aachen).toBeLessThan(0.85);
    expect(far).toBeLessThan(aachen);
  });
});

describe("reliefDelta", () => {
  it("is zero on flat ground", () => {
    const width = 5;
    const elevations = new Float32Array(width * width);
    expect(reliefDelta(elevations, width, 2, 2, 30)).toBeCloseTo(0, 5);
  });

  it("lights one side of a slope and shadows the other", () => {
    const width = 7;
    const elevations = new Float32Array(width * width);
    for (let y = 0; y < width; y += 1) {
      for (let x = 0; x < width; x += 1) {
        elevations[y * width + x] = x * 40;
      }
    }
    const west = reliefDelta(elevations, width, 2, 3, 30);
    const east = reliefDelta(elevations, width, 4, 3, 30);
    expect(west).not.toBeCloseTo(0, 2);
    expect(Math.sign(west)).toBe(Math.sign(east));
    expect(Math.abs(west)).toBeGreaterThan(0.05);
  });
});

describe("renderHillshadeTile", () => {
  it("leaves a flat tile inside NL transparent", () => {
    const halo = 3;
    const elevations = new Float32Array(halo * halo);
    const { zoom, tileX, tileY } = amsterdamTile();
    const image = renderHillshadeTile({
      elevations,
      haloSize: halo,
      tileSize: 1,
      cellMeters: 30,
      zoom,
      tileX,
      tileY,
    });
    expect(image.pixels[3]).toBe(0);
  });

  it("leaves noisy near-sea-level water transparent (IJ / Oosterdok smudges)", () => {
    const halo = 3;
    const elevations = new Float32Array([
      0.2, 1.1, -0.4,
      0.8, 0.0, 0.6,
      -0.3, 0.9, 0.1,
    ]);
    expect(localReliefMeters(elevations, halo, 1, 1)).toBeLessThan(HILLSHADE_MIN_RELIEF_M);
    const { zoom, tileX, tileY } = amsterdamTile();
    const image = renderHillshadeTile({
      elevations,
      haloSize: halo,
      tileSize: 1,
      cellMeters: 30,
      zoom,
      tileX,
      tileY,
    });
    expect(image.pixels[3]).toBe(0);
  });

  it("still paints a real slope whose relief exceeds the water-noise gate", () => {
    const halo = 3;
    const elevations = new Float32Array([
      10, 30, 50,
      10, 30, 50,
      10, 30, 50,
    ]);
    expect(localReliefMeters(elevations, halo, 1, 1)).toBeGreaterThan(HILLSHADE_MIN_RELIEF_M);
    const { zoom, tileX, tileY } = amsterdamTile();
    const image = renderHillshadeTile({
      elevations,
      haloSize: halo,
      tileSize: 1,
      cellMeters: 30,
      zoom,
      tileX,
      tileY,
    });
    expect(image.pixels[3]).toBeGreaterThan(0);
  });

  it("skips tiles far outside the coverage grid", () => {
    expect(tileIntersectsNlCoverage(6, 0, 0)).toBe(false);
    const ams = amsterdamTile();
    expect(tileIntersectsNlCoverage(ams.zoom, ams.tileX, ams.tileY)).toBe(true);
  });
});

describe("tilePixelLonLat", () => {
  it("places the northwest corner of z0 at the antimeridian", () => {
    const corner = tilePixelLonLat(0, 0, 0, -0.5, -0.5);
    expect(corner.lon).toBeCloseTo(-180, 4);
    expect(corner.lat).toBeGreaterThan(80);
  });
});

function amsterdamTile(): { zoom: number; tileX: number; tileY: number } {
  const zoom = 8;
  const lon = 4.9;
  const lat = 52.37;
  const n = 2 ** zoom;
  const tileX = Math.floor(((lon + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const tileY = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n,
  );
  return { zoom, tileX, tileY };
}

describe("mercatorMetersPerPixel", () => {
  it("shrinks as zoom increases", () => {
    expect(mercatorMetersPerPixel(52, 10)).toBeLessThan(mercatorMetersPerPixel(52, 8));
    expect(mercatorMetersPerPixel(52, 8)).toBeGreaterThan(100);
  });
});

describe("hillshade strength", () => {
  it("uses a mid-range shadow so labels at Vaals stay readable", () => {
    expect(HILLSHADE_SHADOW_ALPHA).toBeGreaterThanOrEqual(0.6);
    expect(HILLSHADE_SHADOW_ALPHA).toBeLessThanOrEqual(0.7);
  });
});
