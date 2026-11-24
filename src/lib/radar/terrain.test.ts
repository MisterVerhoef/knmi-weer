import { describe, expect, it } from "vitest";

import { MAP_ATTRIBUTION } from "@/lib/radar/map-style";
import {
  isDistantPitchedLabel,
  mapAttributionFor,
  TERRAIN_MIN_ZOOM,
  BUILDINGS_MIN_ZOOM,
  buildingsShouldBeActive,
  terrainShouldBeActive,
} from "@/lib/radar/terrain";

describe("terrainShouldBeActive", () => {
  it("is off in 2D at every zoom, and off in 3D below the zoom threshold", () => {
    expect(terrainShouldBeActive({ map3d: false, zoom: 13 })).toBe(false);
    expect(terrainShouldBeActive({ map3d: true, zoom: 8 })).toBe(false);
    expect(terrainShouldBeActive({ map3d: true, zoom: TERRAIN_MIN_ZOOM - 0.1 })).toBe(
      false,
    );
  });

  it("is on in 3D from the zoom threshold upward", () => {
    expect(terrainShouldBeActive({ map3d: true, zoom: TERRAIN_MIN_ZOOM })).toBe(true);
    expect(terrainShouldBeActive({ map3d: true, zoom: 13 })).toBe(true);
  });
});

describe("mapAttributionFor", () => {
  it("keeps the base line when terrain is off, and adds Kadaster/AHN when on", () => {
    expect(mapAttributionFor(false)).toBe(MAP_ATTRIBUTION);
    expect(mapAttributionFor(false)).not.toContain("AHN");
    expect(mapAttributionFor(true)).toContain("Kadaster / 3D Basisvoorziening");
    expect(mapAttributionFor(true)).toContain("AHN");
    expect(mapAttributionFor(true)).toContain("ahn.nl");
    expect(mapAttributionFor(true)).toContain("CC BY 4.0");
    expect(mapAttributionFor(true).startsWith(MAP_ATTRIBUTION)).toBe(true);
  });
});

describe("isDistantPitchedLabel", () => {
  it("never hides labels on a flat or shallow pitch", () => {
    expect(isDistantPitchedLabel(10, 800, 0)).toBe(false);
    expect(isDistantPitchedLabel(10, 800, 34)).toBe(false);
  });

  it("hides labels in the far (top) band once the map is strongly pitched", () => {
    expect(isDistantPitchedLabel(10, 800, 50)).toBe(true);
    expect(isDistantPitchedLabel(200, 800, 50)).toBe(true);
    expect(isDistantPitchedLabel(400, 800, 50)).toBe(false);
    expect(isDistantPitchedLabel(700, 800, 50)).toBe(false);
  });

  it("does nothing with an empty viewport", () => {
    expect(isDistantPitchedLabel(0, 0, 50)).toBe(false);
  });
});

describe("buildingsShouldBeActive", () => {
  it("is off in 2D and off in 3D below the building zoom", () => {
    expect(buildingsShouldBeActive({ map3d: false, zoom: 16 })).toBe(false);
    expect(buildingsShouldBeActive({ map3d: true, zoom: 13 })).toBe(false);
    expect(buildingsShouldBeActive({ map3d: true, zoom: BUILDINGS_MIN_ZOOM - 0.1 })).toBe(
      false,
    );
  });

  it("is on in 3D from the building zoom upward", () => {
    expect(buildingsShouldBeActive({ map3d: true, zoom: BUILDINGS_MIN_ZOOM })).toBe(true);
    expect(buildingsShouldBeActive({ map3d: true, zoom: 16 })).toBe(true);
  });
});
