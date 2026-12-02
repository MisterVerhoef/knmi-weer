import { describe, expect, it } from "vitest";

import {
  formatRadarFrameAgeNl,
  formatRadarFrameAriaValuetext,
  formatRadarFrameClockWithAge,
  formatSharedMomentLabel,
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
describe("formatSharedMomentLabel", () => {
  const now = new Date("2026-11-20T10:35:00.000Z"); // 11:35 in Amsterdam (wintertijd)

  it("toont alleen de klok als het gedeelde moment op dezelfde dag valt", () => {
    expect(formatSharedMomentLabel("2026-11-20T09:10:00Z", now)).toBe("10:10");
  });

  it("zet de datum erbij als het een andere dag is (wintertijd)", () => {
    expect(formatSharedMomentLabel("2026-11-19T18:10:00Z", now)).toBe(
      "do 19 nov 19:10",
    );
  });

  it("zet de datum erbij in de zomertijd (Amsterdam UTC+2)", () => {
    const summerNow = new Date("2026-07-20T10:35:00.000Z"); // 12:35 in Amsterdam
    expect(formatSharedMomentLabel("2026-07-20T08:10:00Z", summerNow)).toBe("10:10");
    expect(formatSharedMomentLabel("2026-07-19T20:10:00Z", summerNow)).toBe(
      "zo 19 jul 22:10",
    );
  });

  it("geeft een koppelteken voor een onleesbare tijd", () => {
    expect(formatSharedMomentLabel("geen-tijd", now)).toBe("—");
  });
});
