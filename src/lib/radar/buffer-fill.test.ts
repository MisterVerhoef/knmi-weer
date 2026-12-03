import { describe, expect, it } from "vitest";

import { frameBandPercent, loadedBufferMask } from "./buffer-fill";

describe("frameBandPercent", () => {
  it("centres inner bands halfway to the neighbours", () => {
    // 5 frames at 0, 25, 50, 75, 100 → bands of 25% each.
    expect(frameBandPercent(0, 5)).toEqual([0, 12.5]);
    expect(frameBandPercent(1, 5)).toEqual([12.5, 37.5]);
    expect(frameBandPercent(2, 5)).toEqual([37.5, 62.5]);
    expect(frameBandPercent(3, 5)).toEqual([62.5, 87.5]);
    expect(frameBandPercent(4, 5)).toEqual([87.5, 100]);
  });

  it("extends first and last bands to 0% and 100% for two frames", () => {
    expect(frameBandPercent(0, 2)).toEqual([0, 50]);
    expect(frameBandPercent(1, 2)).toEqual([50, 100]);
  });

  it("spans the full track for a single frame and clamps out-of-range indices", () => {
    expect(frameBandPercent(0, 1)).toEqual([0, 100]);
    expect(frameBandPercent(0, 0)).toEqual([0, 100]);
    expect(frameBandPercent(99, 4)).toEqual([83.33, 100]);
    expect(frameBandPercent(-5, 4)).toEqual([0, 16.67]);
  });
});

describe("loadedBufferMask", () => {
  it("returns null when every frame is loaded", () => {
    expect(loadedBufferMask(new Set([0, 1, 2, 3]), 4)).toBeNull();
  });

  it("returns null for a timeline of at most one frame", () => {
    expect(loadedBufferMask(new Set(), 1)).toBeNull();
    expect(loadedBufferMask(new Set(), 0)).toBeNull();
  });

  it("masks only the loaded bands with hard stops", () => {
    // 4 frames at 0, 33.33, 66.67, 100 → bands 0–16.67, 16.67–50, 50–83.33, 83.33–100.
    const mask = loadedBufferMask(new Set([0, 2]), 4);
    expect(mask).toBe(
      "linear-gradient(to right, " +
        "transparent 0%, " +
        "black 0%, black 16.67%, transparent 16.67%, " +
        "black 50%, black 83.33%, transparent 83.33%, " +
        "transparent 100%)",
    );
  });

  it("hides the whole track when nothing is loaded yet", () => {
    expect(loadedBufferMask(new Set(), 3)).toBe(
      "linear-gradient(to right, transparent 0%, transparent 100%)",
    );
  });

  it("ignores out-of-range indices", () => {
    expect(loadedBufferMask(new Set([-1, 0, 1, 2, 99]), 3)).toBeNull();
  });
});
