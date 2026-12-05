import { afterEach, describe, expect, it, vi } from "vitest";

import { WeatherUpstreamError } from "@/lib/weather/errors";

import { ENSEMBLE_MODEL } from "./constants";
import {
  buildEnsembleUrl,
  fetchEnsembleSpreadForTests,
  mapEnsemblePayload,
} from "./open-meteo";
import type { OpenMeteoEnsemblePayload } from "./types";

function memberSeries(prefix: string, control: number[], members: number[][]) {
  const daily: Record<string, (number | null)[]> = { [prefix]: control };
  members.forEach((series, index) => {
    daily[`${prefix}_member${String(index + 1).padStart(2, "0")}`] = series;
  });
  return daily;
}

function buildPayload(): OpenMeteoEnsemblePayload {
  const days = 12;
  const times = Array.from({ length: days }, (_, i) => `2026-12-${String(i + 2).padStart(2, "0")}`);
  const minControl = times.map((_, i) => 3 - i * 0.2);
  const maxControl = times.map((_, i) => 8 - i * 0.1);
  const precipControl = times.map((_, i) => (i === 1 ? 8 : i % 3 === 0 ? 0.4 : 0));
  const minMembers = Array.from({ length: 12 }, (_, m) =>
    minControl.map((value) => value - 2 + m * 0.3),
  );
  const maxMembers = Array.from({ length: 12 }, (_, m) =>
    maxControl.map((value) => value - 1 + m * 0.4),
  );
  const precipMembers = Array.from({ length: 12 }, (_, m) =>
    precipControl.map((value, i) => (m < 4 && i !== 1 ? 0 : value + m * 0.2)),
  );
  return {
    daily: {
      time: times,
      ...memberSeries("temperature_2m_min", minControl, minMembers),
      ...memberSeries("temperature_2m_max", maxControl, maxMembers),
      ...memberSeries("precipitation_sum", precipControl, precipMembers),
    },
  };
}

describe("buildEnsembleUrl", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("requests the ECMWF IFS 0.25° ensemble daily series on the public host", () => {
    vi.stubEnv("OPEN_METEO_API_KEY", "");
    const url = buildEnsembleUrl(52.37, 4.89);
    expect(url).toContain("https://ensemble-api.open-meteo.com/v1/ensemble?");
    expect(url).toContain(`models=${ENSEMBLE_MODEL}`);
    expect(url).toContain("forecast_days=15");
    expect(url).toContain("daily=temperature_2m_min");
    expect(url).toContain("precipitation_sum");
    expect(url).not.toContain("apikey=");
  });

  it("uses the customer host when a key is set, without exposing it in assertions", () => {
    vi.stubEnv("OPEN_METEO_API_KEY", "test-key");
    const url = buildEnsembleUrl(52.37, 4.89);
    expect(url.startsWith("https://customer-ensemble-api.open-meteo.com/v1/ensemble?")).toBe(
      true,
    );
    expect(url).toContain("apikey=");
    expect(url).not.toContain("https://ensemble-api.open-meteo.com/");
  });
});

describe("mapEnsemblePayload", () => {
  it("maps member series to a compact 10th–90th percentile envelope", () => {
    const mapped = mapEnsemblePayload(buildPayload(), "2026-12-02T13:00:00.000Z");
    expect(mapped.status).toBe("ok");
    expect(mapped.source.model).toBe("ecmwf_ifs025");
    expect(mapped.days.length).toBe(12);
    const first = mapped.days[0];
    expect(first?.date).toBe("2026-12-02");
    expect(first?.temperatureLow).toBeLessThan(first?.temperatureHigh ?? 0);
    expect(first?.precipitationChance).toBeGreaterThanOrEqual(0);
    expect(first?.precipitationChance).toBeLessThanOrEqual(100);
    expect(JSON.stringify(mapped)).not.toMatch(/member0/);
  });

  it("throws when daily data is missing", () => {
    expect(() =>
      mapEnsemblePayload({ daily: { time: [] } }, "2026-12-02T13:00:00.000Z"),
    ).toThrow(WeatherUpstreamError);
  });
});

describe("fetchEnsembleSpreadForTests", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("maps a successful upstream response", async () => {
    vi.stubEnv("OPEN_METEO_API_KEY", "");
    const payload = buildPayload();
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchEnsembleSpreadForTests(52.37, 4.89);
    expect(result.status).toBe("ok");
    expect(result.days).toHaveLength(12);
    const requested = String(fetchMock.mock.calls.at(0)?.at(0) ?? "");
    expect(requested).toContain("ensemble-api.open-meteo.com");
    expect(requested).toContain("models=ecmwf_ifs025");
    expect(requested).not.toContain("apikey=");
    const init = fetchMock.mock.calls.at(0)?.at(1) as RequestInit | undefined;
    expect(init?.cache).toBe("no-store");
    expect((init as { next?: unknown } | undefined)?.next).toBeUndefined();
  });

  it("maps a 429 to a rate-limit error", async () => {
    vi.stubEnv("OPEN_METEO_API_KEY", "");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("nope", { status: 429 })),
    );
    await expect(fetchEnsembleSpreadForTests(52.37, 4.89)).rejects.toMatchObject({
      code: "rate_limited",
      httpStatus: 429,
    });
  });
});
