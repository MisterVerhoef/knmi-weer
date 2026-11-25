import { describe, expect, it } from "vitest";

import { demTileUpstreamUrl, parseDemTileCoords } from "./dem-tile";

describe("parseDemTileCoords", () => {
  it("accepts an in-range XYZ tile", () => {
    expect(parseDemTileCoords("8", "132", "84")).toEqual({ z: 8, x: 132, y: 84 });
  });

  it("rejects non-integers, oversized indexes, and a zoom past the cap", () => {
    expect(parseDemTileCoords("8", "-1", "1")).toBeNull();
    expect(parseDemTileCoords("8", "1.5", "1")).toBeNull();
    expect(parseDemTileCoords("8", "300", "1")).toBeNull();
    expect(parseDemTileCoords("16", "0", "0")).toBeNull();
    expect(parseDemTileCoords("8", "0", "../")).toBeNull();
  });
});

describe("demTileUpstreamUrl", () => {
  it("points only at the terrarium bucket", () => {
    expect(demTileUpstreamUrl(8, 132, 84)).toBe(
      "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/8/132/84.png",
    );
  });
});
