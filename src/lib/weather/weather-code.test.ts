import { describe, expect, it } from "vitest";

import {
  DRY_ICON_MAX_RAIN_CHANCE_PCT,
  describeWeather,
  describeWeatherWithPinRain,
  resolveDailyWeatherCode,
  resolveWeatherCode,
  weatherCodeForFrost,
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
describe("describeWeatherWithPinRain", () => {
  it("zet een bewolkte model-conditie om in «Regen» bij een regenbucket op de pin", () => {
    const result = describeWeatherWithPinRain(describeWeather(3), 4);
    expect(result).toEqual({ code: 63, label: "Regen", icon: "rain" });
  });

  it("laat de model-conditie ongemoeid bij null, «unknown» of undefined", () => {
    const cloudy = describeWeather(3);
    expect(describeWeatherWithPinRain(cloudy, null)).toBe(cloudy);
    expect(describeWeatherWithPinRain(cloudy, "unknown")).toBe(cloudy);
    expect(describeWeatherWithPinRain(cloudy, undefined)).toBe(cloudy);
  });

  it("zet élke model-conditie om in «Regen» met een regenicoon bij een regenbucket op de pin", () => {
    // Ook rijkere labels als «Lichte motregen», «Zware regen», «Buien»,
    // «Onweer» en «Sneeuw» gaan naar «Regen», zodat plaat en «Nu»-chip
    // altijd overeenkomen.
    for (const code of [51, 53, 55, 61, 63, 65, 80, 81, 82, 85, 86, 95, 96, 99, 73, 75]) {
      expect(describeWeatherWithPinRain(describeWeather(code), 4)).toEqual({
        code: 63,
        label: "Regen",
        icon: "rain",
      });
    }
  });

  it("zet ook andere «droge» iconen (helder, halfbewolkt, mist) om bij regen op de pin", () => {
    expect(describeWeatherWithPinRain(describeWeather(0), 2).icon).toBe("rain");
    expect(describeWeatherWithPinRain(describeWeather(2), 0).label).toBe("Regen");
    expect(describeWeatherWithPinRain(describeWeather(45), 8).icon).toBe("rain");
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

  it("upgrades a dry-looking icon to showers when the ensemble rain chance is >= 50%", () => {
    // Real-data case: 0,0 mm day row with a 71% ensemble rain chance.
    expect(resolveDailyWeatherCode(0, 0, 71)).toBe(80);
    expect(resolveDailyWeatherCode(2, 0, DRY_ICON_MAX_RAIN_CHANCE_PCT)).toBe(80);
    expect(resolveDailyWeatherCode(1, 0, 50)).toBe(80);
    expect(describeWeather(resolveDailyWeatherCode(0, 0, 71)).icon).toBe("showers");
  });

  it("keeps a dry-looking icon below the 50% rain chance", () => {
    expect(resolveDailyWeatherCode(0, 0, DRY_ICON_MAX_RAIN_CHANCE_PCT - 1)).toBe(0);
    expect(resolveDailyWeatherCode(2, 0, 0)).toBe(2);
  });

  it("leaves already-wet icons alone regardless of rain chance", () => {
    expect(resolveDailyWeatherCode(63, 0, 95)).toBe(63);
    expect(resolveDailyWeatherCode(81, 0, 50)).toBe(81);
    expect(resolveDailyWeatherCode(95, 0, 80)).toBe(95);
    expect(resolveDailyWeatherCode(3, 0, 80)).toBe(3);
  });

  it("behaves as before when no rain chance is given", () => {
    expect(resolveDailyWeatherCode(0, 0)).toBe(0);
    expect(resolveDailyWeatherCode(0, 4.8)).toBe(63);
  });
});

describe("weatherCodeForFrost", () => {
  it("turns rain and showers into snow when the temperature is at or below 0°", () => {
    expect(weatherCodeForFrost(81, 0)).toBe(85);
    expect(weatherCodeForFrost(63, -2)).toBe(73);
    expect(weatherCodeForFrost(51, -1)).toBe(71);
    expect(describeWeather(weatherCodeForFrost(81, -2)).icon).toBe("snow");
  });

  it("leaves rain alone above freezing, and leaves snow or thunder unchanged", () => {
    expect(weatherCodeForFrost(81, 1)).toBe(81);
    expect(weatherCodeForFrost(73, -4)).toBe(73);
    expect(weatherCodeForFrost(95, -2)).toBe(95);
  });
});

describe("resolveDailyWeatherCode frost", () => {
  it("uses a snow code for a freezing wet day, also when upgrading a dry icon", () => {
    expect(resolveDailyWeatherCode(81, 4.8, undefined, -2)).toBe(85);
    expect(resolveDailyWeatherCode(0, 4.8, undefined, 0)).toBe(73);
    expect(describeWeather(resolveDailyWeatherCode(0, 0, 71, -1)).icon).toBe("snow");
  });

  it("keeps rain or showers when the day's maximum is above 0°", () => {
    expect(resolveDailyWeatherCode(81, 4.8, undefined, 6)).toBe(81);
    expect(resolveDailyWeatherCode(0, 4.8, undefined, 4)).toBe(63);
  });
});
