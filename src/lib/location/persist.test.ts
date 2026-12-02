import { describe, expect, it } from "vitest";

import {
  buildLocationSearchParams,
  buildShareUrl,
  formatSharedTime,
  parseLocationFromSearchParams,
  parseSharedTimeFromSearchParams,
  sanitizePlaceName,
} from "./persist";

const amsterdam = { latitude: 52.37, longitude: 4.9, name: "Amsterdam" };

describe("share link: location", () => {
  it("round-trips name and coordinates through the URL", () => {
    const params = buildLocationSearchParams({ ...amsterdam, name: "Sint-Oedenrode & omstreken" });
    const parsed = parseLocationFromSearchParams(new URLSearchParams(params.toString()));
    expect(parsed).toEqual({
      latitude: 52.37,
      longitude: 4.9,
      name: "Sint-Oedenrode & omstreken",
    });
  });

  it("falls back (null) when a parameter is missing", () => {
    expect(parseLocationFromSearchParams(new URLSearchParams("lat=52.37&lon=4.9"))).toBeNull();
    expect(parseLocationFromSearchParams(new URLSearchParams("lon=4.9&naam=X"))).toBeNull();
    expect(parseLocationFromSearchParams(new URLSearchParams(""))).toBeNull();
  });

  it("falls back (null) for non-numeric or out-of-domain coordinates", () => {
    expect(parseLocationFromSearchParams(new URLSearchParams("lat=abc&lon=4.9&naam=X"))).toBeNull();
    expect(parseLocationFromSearchParams(new URLSearchParams("lat=40.4&lon=-3.7&naam=Madrid"))).toBeNull();
    expect(parseLocationFromSearchParams(new URLSearchParams("lat=52.37&lon=40&naam=X"))).toBeNull();
  });

  it("cleans the name: control characters, blanks and absurd length", () => {
    expect(sanitizePlaceName("  Den \n Haag  ")).toBe("Den Haag");
    expect(sanitizePlaceName("   ")).toBeNull();
    expect(sanitizePlaceName("x".repeat(81))).toBeNull();
    expect(sanitizePlaceName(null)).toBeNull();
  });
});

describe("share link: radar time", () => {
  it("writes minute precision in UTC and reads it back", () => {
    expect(formatSharedTime("2026-12-02T18:30:00Z")).toBe("2026-12-02T18:30Z");
    const params = buildLocationSearchParams(amsterdam, "2026-12-02T18:30Z");
    expect(params.get("t")).toBe("2026-12-02T18:30Z");
    expect(parseSharedTimeFromSearchParams(params)).toBe("2026-12-02T18:30Z");
  });

  it("accepts a seconds form and ignores malformed values", () => {
    expect(parseSharedTimeFromSearchParams(new URLSearchParams("t=2026-12-02T18:30:00Z"))).toBe(
      "2026-12-02T18:30Z",
    );
    expect(parseSharedTimeFromSearchParams(new URLSearchParams("t=morgen"))).toBeNull();
    expect(parseSharedTimeFromSearchParams(new URLSearchParams("t=2026-13-45T99:99Z"))).toBeNull();
    expect(parseSharedTimeFromSearchParams(new URLSearchParams("t=2026-12-02T18:30"))).toBeNull();
    expect(parseSharedTimeFromSearchParams(new URLSearchParams(""))).toBeNull();
  });

  it("leaves «t» out when there is no chosen time", () => {
    expect(buildLocationSearchParams(amsterdam).has("t")).toBe(false);
  });

  it("builds an absolute share URL", () => {
    expect(buildShareUrl("https://knmi.example", amsterdam, "2026-12-02T18:30Z")).toBe(
      "https://knmi.example/?lat=52.37&lon=4.9&naam=Amsterdam&t=2026-12-02T18%3A30Z",
    );
  });
});
