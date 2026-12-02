import { describe, expect, it } from "vitest";

import type { DailyForecast } from "@/lib/weather/types";

import { reconcileEnsembleDay } from "./reconcile";
import type { EnsembleDaySpread } from "./types";

function day(overrides: Partial<DailyForecast> = {}): DailyForecast {
  return {
    date: "2026-12-09",
    temperatureMin: 2.1,
    temperatureMax: 8.4,
    precipitationSum: 7.0,
    windSpeedMax: 24,
    windDirectionDominant: 225,
    weatherCode: 63,
    ...overrides,
  };
}

function spread(overrides: Partial<EnsembleDaySpread> = {}): EnsembleDaySpread {
  return {
    date: "2026-12-09",
    temperatureLow: 0.5,
    temperatureHigh: 6.8,
    precipitationChance: 43,
    precipitationLow: 0.0,
    precipitationHigh: 6.8,
    ...overrides,
  };
}

describe("reconcileEnsembleDay", () => {
  it("widens the band when the deterministic value falls outside it", () => {
    // Real-data case: day row 7,0 mm while P10–P90 said 0,0–6,8 mm.
    const result = reconcileEnsembleDay(spread(), day());
    expect(result.precipitationHigh).toBe(7.0);
    expect(result.precipitationLow).toBe(0.0);
    expect(result.temperatureLow).toBe(0.5);
    expect(result.temperatureHigh).toBe(8.4);
  });

  it("widens the low bounds when the day is colder or drier than the band", () => {
    const result = reconcileEnsembleDay(
      spread({ temperatureLow: 4.2, precipitationLow: 1.5 }),
      day({ temperatureMin: 1.0, precipitationSum: 0.0 }),
    );
    expect(result.temperatureLow).toBe(1.0);
    expect(result.precipitationLow).toBe(0.0);
    expect(result.temperatureHigh).toBe(8.4);
    expect(result.precipitationHigh).toBe(6.8);
  });

  it("keeps bounds that already contain the day row", () => {
    const result = reconcileEnsembleDay(
      spread({
        temperatureLow: -1.3,
        temperatureHigh: 9.9,
        precipitationLow: 0.0,
        precipitationHigh: 12.4,
      }),
      day({ precipitationSum: 3.2 }),
    );
    expect(result).toEqual({
      date: "2026-12-09",
      temperatureLow: -1.3,
      temperatureHigh: 9.9,
      precipitationChance: 43,
      precipitationLow: 0.0,
      precipitationHigh: 12.4,
    });
  });

  it("does not mutate the input spread and keeps date and rain chance", () => {
    const original = spread();
    const result = reconcileEnsembleDay(original, day());
    expect(original.precipitationHigh).toBe(6.8);
    expect(result.date).toBe(original.date);
    expect(result.precipitationChance).toBe(43);
  });
});
