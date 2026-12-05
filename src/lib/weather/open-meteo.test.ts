import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FORECAST_MODEL } from "./constants";
import { WeatherUpstreamError } from "./errors";
import {
  buildOpenMeteoUrl,
  fetchWeatherForecastForTests,
  mapOpenMeteoPayload,
} from "./open-meteo";
import type { OpenMeteoForecastPayload } from "./types";

const samplePayload: OpenMeteoForecastPayload = {
  latitude: 52.366,
  longitude: 4.901,
  current: {
    time: "2026-11-19T18:30",
    temperature_2m: 9.7,
    precipitation: 0,
    wind_speed_10m: 6.8,
    wind_direction_10m: 162,
    cloud_cover: 100,
  },
  hourly: {
    time: ["2026-11-19T19:00", "2026-11-19T20:00"],
    temperature_2m: [9.0, 8.5],
    precipitation: [0, 0.3],
    wind_speed_10m: [7.1, 7.0],
    wind_direction_10m: [160, 158],
    cloud_cover: [100, 95],
  },
};

describe("buildOpenMeteoUrl", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("targets the Netherlands KNMI model on the public API", () => {
    const url = new URL(buildOpenMeteoUrl(52.37, 4.89));
    expect(url.origin + url.pathname).toBe(
      "https://api.open-meteo.com/v1/forecast",
    );
    expect(url.searchParams.get("models")).toBe(FORECAST_MODEL);
    expect(url.searchParams.get("timezone")).toBe("Europe/Amsterdam");
    expect(url.searchParams.get("forecast_days")).toBe("15");
    expect(url.searchParams.get("forecast_hours")).toBeNull();
    expect(url.searchParams.get("daily")).toContain("temperature_2m_min");
    expect(url.searchParams.get("daily")).toContain("precipitation_sum");
    expect(url.searchParams.get("current")).toContain("temperature_2m");
    expect(url.searchParams.get("hourly")).toContain("cloud_cover");
    expect(url.searchParams.get("current")).toContain("weather_code");
    expect(url.searchParams.get("current")).not.toContain("time");
    expect(url.searchParams.get("wind_speed_unit")).toBe("kmh");
  });

  it("uses the customer endpoint when OPEN_METEO_API_KEY is set", () => {
    vi.stubEnv("OPEN_METEO_API_KEY", "test-key");
    const url = new URL(buildOpenMeteoUrl(52.37, 4.89));
    expect(url.hostname).toBe("customer-api.open-meteo.com");
    expect(url.searchParams.get("apikey")).toBe("test-key");
  });
});

describe("mapOpenMeteoPayload", () => {
  it("normalizes current and hourly forecast rows", () => {
    const mapped = mapOpenMeteoPayload(
      samplePayload,
      52.37,
      4.89,
      "2026-11-19T17:00:00.000Z",
    );

    expect(mapped.location).toEqual({
      latitude: 52.366,
      longitude: 4.901,
      timezone: "Europe/Amsterdam",
    });
    expect(mapped.current.temperature2m).toBe(9.7);
    expect(mapped.current.weatherCode).toBe(3);
    expect(mapped.hourly).toHaveLength(2);
    expect(mapped.hourly[0]?.weatherCode).toBe(3);
    expect(mapped.hourly[1]?.precipitation).toBe(0.3);
    expect(mapped.daily).toEqual([]);
    expect(mapped.modelSwitchAt).toBe("2026-11-22T06:30");
    expect(mapped.source).toMatchObject({
      provider: "open-meteo",
      model: FORECAST_MODEL,
    });
  });

  it("passes Open-Meteo is_day through (moon at night) and omits it when absent", () => {
    const mapped = mapOpenMeteoPayload(
      {
        ...samplePayload,
        current: { ...samplePayload.current, is_day: 0 },
        hourly: { ...samplePayload.hourly, is_day: [0, null] },
      },
      52.37,
      4.89,
      "2026-11-19T17:00:00.000Z",
    );
    expect(mapped.current.isDay).toBe(false);
    expect(mapped.hourly[0]?.isDay).toBe(false);
    expect(mapped.hourly[1]).not.toHaveProperty("isDay");
    expect(mapOpenMeteoPayload(samplePayload, 52.37, 4.89, "x").current).not.toHaveProperty(
      "isDay",
    );
  });

  it("throws when required upstream fields are missing", () => {
    expect(() =>
      mapOpenMeteoPayload({}, 52.37, 4.89, "2026-11-19T17:00:00.000Z"),
    ).toThrow(WeatherUpstreamError);
  });
});

describe("fetchWeatherForecastForTests", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("maps a successful upstream response", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => samplePayload,
    });

    const result = await fetchWeatherForecastForTests(52.37, 4.89);
    expect(result.current.windDirection10m).toBe(162);
    expect(fetchMock).toHaveBeenCalledOnce();
    const requestUrl = String(fetchMock.mock.calls[0]?.[0]);
    expect(requestUrl).toContain("models=knmi_seamless");
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    expect(init?.cache).toBe("no-store");
    expect((init as { next?: unknown } | undefined)?.next).toBeUndefined();
  });

  it("maps upstream HTTP 429 to rate_limited", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 429 });

    await expect(fetchWeatherForecastForTests(52.37, 4.89)).rejects.toMatchObject(
      { code: "rate_limited", httpStatus: 429 },
    );
  });

  it("maps upstream HTTP 500 to upstream_error", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500 });

    await expect(fetchWeatherForecastForTests(52.37, 4.89)).rejects.toMatchObject(
      { code: "upstream_error", httpStatus: 503 },
    );
  });

  it("maps timeouts to upstream_error with status 503", async () => {
    fetchMock.mockRejectedValue(
      Object.assign(new Error("Timeout"), { name: "TimeoutError" }),
    );

    await expect(fetchWeatherForecastForTests(52.37, 4.89)).rejects.toMatchObject(
      { code: "upstream_error", httpStatus: 503 },
    );
  });

  it("does not leak raw upstream JSON on parse failures", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => {
        throw new Error("Unexpected token");
      },
    });

    await expect(fetchWeatherForecastForTests(52.37, 4.89)).rejects.toMatchObject(
      { code: "upstream_error", httpStatus: 502 },
    );
  });
});

describe("mapOpenMeteoPayload daily rows", () => {
  it("maps daily values and upgrades a sunny icon on a wet day", () => {
    const mapped = mapOpenMeteoPayload(
      {
        ...samplePayload,
        daily: {
          time: ["2026-11-22", "2026-11-23"],
          temperature_2m_max: [8, 7],
          temperature_2m_min: [3, 2],
          precipitation_sum: [4.8, 0],
          weather_code: [0, 2],
          wind_speed_10m_max: [28, 16],
          wind_direction_10m_dominant: [225, 90],
        },
      },
      52.37,
      4.89,
      "2026-11-19T17:00:00.000Z",
    );
    expect(mapped.daily).toHaveLength(2);
    expect(mapped.daily[0]).toMatchObject({
      date: "2026-11-22",
      temperatureMin: 3,
      temperatureMax: 8,
      precipitationSum: 4.8,
      weatherCode: 63,
      windSpeedMax: 28,
      windDirectionDominant: 225,
    });
    expect(mapped.daily[1]?.weatherCode).toBe(2);
  });
});
