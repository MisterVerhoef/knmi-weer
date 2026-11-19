import { describe, expect, it } from "vitest";

import {
  formatRadarFrameAgeNl,
  formatRadarFrameAriaValuetext,
  formatRadarFrameClockWithAge,
} from "./format";

describe("formatRadarFrameAgeNl", () => {
  const now = new Date("2026-11-19T19:00:00.000Z");

  it("toont nu voor frames jonger dan 5 minuten", () => {
    expect(formatRadarFrameAgeNl("2026-11-19T18:58:00Z", now)).toBe("nu");
  });

  it("toont minuten geleden vanaf 5 minuten", () => {
    expect(formatRadarFrameAgeNl("2026-11-19T18:55:00Z", now)).toBe(
      "5 min geleden",
    );
    expect(formatRadarFrameAgeNl("2026-11-19T18:25:00Z", now)).toBe(
      "35 min geleden",
    );
  });
});

describe("formatRadarFrameClockWithAge", () => {
  it("combineert klok en relatieve leeftijd", () => {
    const now = new Date("2026-11-19T19:00:00.000Z");
    expect(formatRadarFrameClockWithAge("2026-11-19T18:55:00Z", now)).toMatch(
      /· 5 min geleden$/,
    );
  });
});

describe("formatRadarFrameAriaValuetext", () => {
  it("bevat leeftijd en positie in reeks", () => {
    const now = new Date("2026-11-19T19:00:00.000Z");
    const text = formatRadarFrameAriaValuetext(
      "2026-11-19T18:55:00Z",
      2,
      24,
      now,
    );
    expect(text).toContain("beeld 3 van 24");
    expect(text).toContain("min geleden");
  });
});