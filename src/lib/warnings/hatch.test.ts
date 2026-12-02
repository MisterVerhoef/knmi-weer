import { describe, expect, it } from "vitest";

import {
  WARNING_HATCH_AIRY,
  WARNING_HATCH_STANDARD,
  warningHatchFillRatio,
  warningHatchSpecForWidth,
} from "./hatch";

describe("warning hatch density", () => {
  it("is airier on 375 than on 1280", () => {
    const mobile = warningHatchSpecForWidth(375);
    const desktop = warningHatchSpecForWidth(1280);
    expect(mobile).toEqual(WARNING_HATCH_AIRY);
    expect(desktop).toEqual(WARNING_HATCH_STANDARD);
    expect(warningHatchFillRatio(mobile)).toBeLessThan(warningHatchFillRatio(desktop));
  });

  it("paints well under a third of the tile on a narrow viewport", () => {
    expect(warningHatchFillRatio(WARNING_HATCH_AIRY)).toBeLessThan(0.12);
  });
});
