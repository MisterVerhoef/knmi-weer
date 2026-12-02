import { describe, expect, it } from "vitest";

import {
  ENSEMBLE_SPREAD_LABEL_NL,
  formatEnsemblePrecipSpreadNl,
  formatEnsembleSpreadLineNl,
  formatEnsembleTempSpreadNl,
} from "./format";

describe("ensemble format", () => {
  it("formats a compact temperature envelope in Dutch", () => {
    expect(formatEnsembleTempSpreadNl(-1.3, 7.4)).toBe("-1 tot 7°");
  });

  it("never shows \"-0\" in a spread that rounds to zero", () => {
    expect(formatEnsembleTempSpreadNl(-0.4, 11)).toBe("0 tot 11°");
  });

  it("omits precipitation when the chance and range are dry", () => {
    expect(formatEnsemblePrecipSpreadNl(0, 0, 0)).toBeNull();
    expect(formatEnsembleSpreadLineNl({
      date: "2026-12-05",
      temperatureLow: -1.3,
      temperatureHigh: 7,
      precipitationChance: 0,
      precipitationLow: 0,
      precipitationHigh: 0,
    })).toBe("-1 tot 7°");
  });

  it("shows chance and range when members disagree about rain", () => {
    expect(formatEnsemblePrecipSpreadNl(31.3, 0, 0.24)).toBe("regen 31 % · tot 0,2 mm");
  });

  it("joins temperature and precipitation on one line", () => {
    expect(
      formatEnsembleSpreadLineNl({
        date: "2026-12-03",
        temperatureLow: 5.3,
        temperatureHigh: 8.9,
        precipitationChance: 100,
        precipitationLow: 2.7,
        precipitationHigh: 11.2,
      }),
    ).toBe("5 tot 9° · regen 100 % · 2,7–11,2 mm");
  });

  it("explains the spread in plain Dutch, without model jargon", () => {
    expect(ENSEMBLE_SPREAD_LABEL_NL).toMatch(/tientallen varianten van het grovere model/);
    expect(ENSEMBLE_SPREAD_LABEL_NL).not.toMatch(/HARMONIE|IFS|0,25|percentiel|ECMWF-ensemble|korte-termijnmodel/i);
  });
});
