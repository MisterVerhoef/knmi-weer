import { describe, expect, it } from "vitest";

import { formatLongRangeDateNl } from "./format";

describe("formatLongRangeDateNl", () => {
  it("formats a midweek date in compact Dutch", () => {
    const label = formatLongRangeDateNl("2026-12-04");
    expect(label.toLowerCase()).toContain("4");
    expect(label.toLowerCase()).toMatch(/dec/);
    expect(label.toLowerCase()).toMatch(/^vr/);
    expect(label).not.toContain(".");
  });

  it("returns the key when the date is invalid", () => {
    expect(formatLongRangeDateNl("niet-een-datum")).toBe("niet-een-datum");
  });
});
