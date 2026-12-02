import { afterEach, describe, expect, it, vi } from "vitest";

import { LONG_RANGE_MODEL } from "./constants";
import {
  buildLongRangeOpenMeteoUrl,
  fetchLongRangeForecastForTests,
  mapLongRangePayload,
} from "./open-meteo";
import type { OpenMeteoDailyPayload } from "./types";

function dailyPayload(days = 16): OpenMeteoDailyPayload {
  const start = new Date("2026-12-02T00:00:00Z");
  const time: string[] = [];
  const max: number[] = [];
  const min: number[] = [];
  const precip: number[] = [];
  const code: number[] = [];
  const wind: number[] = [];
  const dir: number[] = [];
  for (let i = 0; i < days; i += 1) {
    const date = new Date(start.getTime() + i * 24 * 60 * 60 * 1000);
    time.push(date.toISOString().slice(0, 10));
    max.push(8 + i);
    min.push(1 + i);
    precip.push(i === 3 ? 4.2 : 0);
    code.push(i === 3 ? 61 : 2);
    wind.push(20 + i);
    dir.push(225);
  }
  return {
    latitude: 52.37,
    longitude: 4.9,
    daily: {
      time,
      temperature_2m_max: max,
      temperature_2m_min: min,
      precipitation_sum: precip,
      weather_code: code,
      wind_speed_10m_max: wind,
      wind_direction_10m_dominant: dir,
    },
  };
}

describe("buildLongRangeOpenMeteoUrl", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("requests ECMWF IFS HRES 9 km daily values on the public API", () => {
    const url = new URL(buildLongRangeOpenMeteoUrl(52.37, 4.89));
    expect(url.origin + url.pathname).toBe(
      "https://api.open-meteo.com/v1/forecast",
    );
    expect(url.searchParams.get("models")).toBe(LONG_RANGE_MODEL);
    expect(url.searchParams.get("models")).toBe("ecmwf_ifs");
    expect(url.searchParams.get("timezone")).toBe("Europe/Amsterdam");
    expect(url.searchParams.get("forecast_days")).toBe("16");
    expect(url.searchParams.get("wind_speed_unit")).toBe("kmh");
    expect(url.searchParams.get("daily")).toContain("temperature_2m_max");
    expect(url.searchParams.get("daily")).toContain("temperature_2m_min");
    expect(url.searchParams.get("daily")).toContain("precipitation_sum");
    expect(url.searchParams.get("daily")).toContain("wind_speed_10m_max");
    expect(url.searchParams.get("daily")).toContain(
      "wind_direction_10m_dominant",
    );
    expect(url.searchParams.get("apikey")).toBeNull();
  });

  it("uses the customer endpoint when OPEN_METEO_API_KEY is set", () => {
    vi.stubEnv("OPEN_METEO_API_KEY", "test-key");
    const url = new URL(buildLongRangeOpenMeteoUrl(52.37, 4.89));
    expect(url.hostname).toBe("customer-api.open-meteo.com");
    expect(url.searchParams.get("apikey")).toBe("test-key");
  });
});

describe("mapLongRangePayload", () => {
  it("keeps days 3–15 and leaves HARMONIE days out", () => {
    const mapped = mapLongRangePayload(
      dailyPayload(),
      52.37,
      4.9,
      "2026-12-02T09:00:00.000Z",
    );
    expect(mapped.status).toBe("ok");
    expect(mapped.days).toHaveLength(13);
    expect(mapped.days[0]?.date).toBe("2026-12-04");
    expect(mapped.days.at(-1)?.date).toBe("2026-12-16");
    expect(mapped.days.some((day) => day.date === "2026-12-02")).toBe(false);
    expect(mapped.days.some((day) => day.date === "2026-12-03")).toBe(false);
    expect(mapped.days[1]?.precipitationSum).toBe(4.2);
    expect(mapped.days[1]?.weatherCode).toBe(61);
    expect(mapped.source.model).toBe("ecmwf_ifs");
  });
});

describe("fetchLongRangeForecastForTests", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("returns a calm unavailable state when upstream fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        json: async () => ({ error: true }),
      }),
    );
    const result = await fetchLongRangeForecastForTests(52.37, 4.89);
    expect(result.status).toBe("unavailable");
    expect(result.days).toEqual([]);
    expect(JSON.stringify(result)).not.toMatch(/api[_-]?key/i);
  });
});
