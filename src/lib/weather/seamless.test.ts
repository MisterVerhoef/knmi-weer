import { describe, expect, it } from "vitest";

import {
  addHoursToLocalIso,
  dailyFromStart,
  dailyStartDateFromSwitch,
  hourlyBeforeDailyStart,
  modelSwitchAtFromCurrent,
} from "./seamless";
import type { DailyForecast, WeatherConditions } from "./types";

function hour(time: string): WeatherConditions {
  return {
    time,
    temperature2m: 8,
    precipitation: 0,
    windSpeed10m: 10,
    windDirection10m: 200,
    cloudCover: 50,
    weatherCode: 3,
  };
}

function day(date: string): DailyForecast {
  return {
    date,
    temperatureMin: 3,
    temperatureMax: 8,
    precipitationSum: 0,
    windSpeedMax: 20,
    windDirectionDominant: 225,
    weatherCode: 3,
  };
}

describe("modelSwitchAtFromCurrent", () => {
  it("is 60 hours after the current model time (documented 2.5 days)", () => {
    // 2 Dec 11:00 + 60 h = 4 Dec 23:00
    expect(modelSwitchAtFromCurrent("2026-12-02T11:00")).toBe("2026-12-04T23:00");
    expect(addHoursToLocalIso("2026-12-02T14:00", 60)).toBe("2026-12-05T02:00");
  });
});

describe("dailyStartDateFromSwitch", () => {
  it("starts day rows the next morning when the switch is in the evening", () => {
    expect(dailyStartDateFromSwitch("2026-12-04T23:00")).toBe("2026-12-05");
  });

  it("starts day rows on the switch date when the switch is before noon", () => {
    expect(dailyStartDateFromSwitch("2026-12-05T02:00")).toBe("2026-12-05");
    expect(dailyStartDateFromSwitch("2026-12-05T11:00")).toBe("2026-12-05");
  });

  it("starts the next day when the switch is at noon", () => {
    expect(dailyStartDateFromSwitch("2026-12-05T12:00")).toBe("2026-12-06");
  });
});

describe("hourlyBeforeDailyStart and dailyFromStart", () => {
  it("does not duplicate a calendar day across the hourly table and day rows", () => {
    const hourly = [
      hour("2026-12-04T22:00"),
      hour("2026-12-04T23:00"),
      hour("2026-12-05T00:00"),
      hour("2026-12-05T01:00"),
    ];
    const start = dailyStartDateFromSwitch("2026-12-04T23:00");
    expect(start).toBe("2026-12-05");
    expect(hourlyBeforeDailyStart(hourly, start).map((h) => h.time)).toEqual([
      "2026-12-04T22:00",
      "2026-12-04T23:00",
    ]);
    expect(
      dailyFromStart([day("2026-12-04"), day("2026-12-05"), day("2026-12-06")], start).map(
        (d) => d.date,
      ),
    ).toEqual(["2026-12-05", "2026-12-06"]);
  });
});
