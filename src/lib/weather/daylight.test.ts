import { describe, expect, it } from "vitest";

import { isDaylight } from "./daylight";

// Amsterdam area.
const LAT = 52.31;
const LON = 4.79;

describe("isDaylight", () => {
  it("is day at midday in November (13:00 local) and night at 22:00 local", () => {
    expect(isDaylight(LAT, LON, new Date("2026-11-24T12:00:00Z"))).toBe(true);
    expect(isDaylight(LAT, LON, new Date("2026-11-24T21:00:00Z"))).toBe(false);
  });

  it("is night before sunrise and day after sunrise in November", () => {
    // Sunrise in NL on 24 Nov 2026 is ~07:10 UTC; sunset ~15:40 UTC.
    expect(isDaylight(LAT, LON, new Date("2026-11-24T06:00:00Z"))).toBe(false);
    expect(isDaylight(LAT, LON, new Date("2026-11-24T08:30:00Z"))).toBe(true);
    expect(isDaylight(LAT, LON, new Date("2026-11-24T15:00:00Z"))).toBe(true);
    expect(isDaylight(LAT, LON, new Date("2026-11-24T16:30:00Z"))).toBe(false);
  });

  it("has a long day in June and a short one in December", () => {
    // 21 June: long day; 22:00 UTC (00:00 CEST) is after the ~20:05 UTC sunset.
    expect(isDaylight(LAT, LON, new Date("2026-06-21T12:00:00Z"))).toBe(true);
    expect(isDaylight(LAT, LON, new Date("2026-06-21T22:00:00Z"))).toBe(false);
    // 21 December: 12:00 UTC = 13:00 local, only a few hours of light.
    expect(isDaylight(LAT, LON, new Date("2026-12-21T12:00:00Z"))).toBe(true);
    expect(isDaylight(LAT, LON, new Date("2026-12-21T22:00:00Z"))).toBe(false);
  });

  it("follows the sun around the globe (same moment, other longitudes)", () => {
    const noonUtc = new Date("2026-03-20T12:00:00Z");
    expect(isDaylight(0, 0, noonUtc)).toBe(true); // equator, noon local
    expect(isDaylight(0, 180, noonUtc)).toBe(false); // midnight local
    expect(isDaylight(52.31, 4.79, noonUtc)).toBe(true);
  });
});
