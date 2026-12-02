import { describe, expect, it } from "vitest";

import {
  describeWeather,
  resolveDailyWeatherCode, resolveWeatherCode,
  weatherConditionText,
  weatherGlyphFor,
} from "./weather-code";

describe("resolveWeatherCode", () => {
  it("keeps upstream weather_code when present", () => {
    expect(resolveWeatherCode(63, 0, 50)).toBe(63);
  });

  it("derives rain from precipitation", () => {
    expect(resolveWeatherCode(null, 0.5, 20)).toBe(61);
    expect(resolveWeatherCode(undefined, 3, 20)).toBe(63);
  });

  it("derives cloud codes when dry", () => {
    expect(resolveWeatherCode(null, 0, 90)).toBe(3);
    expect(resolveWeatherCode(null, 0, 50)).toBe(2);
    expect(resolveWeatherCode(null, 0, 10)).toBe(0);
  });
});

describe("describeWeather", () => {
  it("maps WMO codes to Dutch labels", () => {
    expect(describeWeather(3).label).toBe("Bewolkt");
    expect(describeWeather(61).label).toBe("Lichte regen");
    expect(describeWeather(0).icon).toBe("clear");
  });
});
describe("weatherGlyphFor", () => {
  it("draws the sun by day and the moon at night when clear", () => {
    expect(weatherGlyphFor(describeWeather(0).icon, true)).toBe("sun");
    expect(weatherGlyphFor(describeWeather(1).icon, false)).toBe("moon");
    expect(weatherGlyphFor(describeWeather(2).icon, false)).toBe("partly-cloudy-night");
  });

  it("distinguishes rain, showers, thunder, snow and fog", () => {
    expect(weatherGlyphFor(describeWeather(63).icon)).toBe("rain");
    expect(weatherGlyphFor(describeWeather(53).icon)).toBe("drizzle");
    expect(weatherGlyphFor(describeWeather(81).icon, true)).toBe("showers-day");
    expect(weatherGlyphFor(describeWeather(81).icon, false)).toBe("showers-night");
    expect(weatherGlyphFor(describeWeather(95).icon)).toBe("thunder");
    expect(weatherGlyphFor(describeWeather(73).icon)).toBe("snow");
    expect(weatherGlyphFor(describeWeather(45).icon)).toBe("fog");
    expect(weatherGlyphFor(describeWeather(3).icon)).toBe("cloudy");
  });
});

describe("weatherConditionText", () => {
  it("lower-cases the label and marks clear nights", () => {
    expect(weatherConditionText(95)).toBe("onweer");
    expect(weatherConditionText(0, false)).toBe("helder (nacht)");
    expect(weatherConditionText(61, false)).toBe("lichte regen");
  });
});

describe("resolveDailyWeatherCode", () => {
  it("keeps a rain or shower code as-is", () => {
    expect(resolveDailyWeatherCode(81, 4.8)).toBe(81);
    expect(resolveDailyWeatherCode(63, 3)).toBe(63);
  });

  it("upgrades a sunny or cloudy code when the day is wet", () => {
    expect(resolveDailyWeatherCode(0, 4.8)).toBe(63);
    expect(resolveDailyWeatherCode(2, 1.2)).toBe(61);
    expect(resolveDailyWeatherCode(3, 0.6)).toBe(51);
  });

  it("leaves a dry day with a clear or cloudy icon", () => {
    expect(resolveDailyWeatherCode(0, 0)).toBe(0);
    expect(resolveDailyWeatherCode(2, 0.2)).toBe(2);
  });
});
