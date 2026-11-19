import { describe, expect, it } from "vitest";

import { describeWeather, resolveWeatherCode } from "./weather-code";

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