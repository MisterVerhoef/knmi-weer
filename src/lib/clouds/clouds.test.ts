import { afterEach, describe, expect, it, vi } from "vitest";

import { OPEN_METEO_CUSTOMER_BASE, OPEN_METEO_PUBLIC_BASE } from "@/lib/weather/constants";

import {
  CLOUD_BANDS,
  CLOUD_HOURLY_FIELDS,
  CLOUDS_MODEL,
  DEFAULT_CLOUD_BAND_ID,
  cloudBandById,
  cloudBandCaption,
} from "./constants";
import { buildCloudsGridCoordinates, buildCloudsUrl, mapCloudsPayload } from "./open-meteo";
import {
  CLOUD_MIN_COVER_PCT,
  cloudFillColor,
  cloudSamplesAt,
  cloudsHourIndex,
  parseCloudsResponse,
} from "./samples";

const points = [
  { id: "52.10_5.10", latitude: 52.1, longitude: 5.1 },
  { id: "52.40_5.50", latitude: 52.4, longitude: 5.5 },
];

function payloadFor(cover: { low: number[]; mid: number[]; high: number[] }[]) {
  const times = [1_700_000_000, 1_700_003_600];
  return cover.map((series) => ({
    hourly: {
      time: times,
      cloud_cover_low: series.low,
      cloud_cover_mid: series.mid,
      cloud_cover_high: series.high,
    },
  }));
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("cloud bands", () => {
  it("labels the three HARMONIE layers in Dutch and defaults to laag", () => {
    expect(CLOUD_BANDS).toHaveLength(3);
    expect(DEFAULT_CLOUD_BAND_ID).toBe("low");
    expect(cloudBandById("mid")?.shortLabel).toBe("Midden");
    expect(cloudBandCaption(cloudBandById("high")!)).toBe(
      "Hoge bewolking · NL-model (2 km)",
    );
  });
});

describe("buildCloudsUrl", () => {
  it("requests only NL HARMONIE low/mid/high cloud cover, without a key by default", () => {
    const url = new URL(buildCloudsUrl(points));
    expect(url.origin + url.pathname).toBe(new URL(OPEN_METEO_PUBLIC_BASE).origin + new URL(OPEN_METEO_PUBLIC_BASE).pathname);
    expect(url.searchParams.get("models")).toBe(CLOUDS_MODEL);
    expect(url.searchParams.get("hourly")).toBe(CLOUD_HOURLY_FIELDS);
    expect(url.searchParams.get("hourly")).not.toContain("hPa");
    expect(url.searchParams.has("apikey")).toBe(false);
  });

  it("uses the customer host when OPEN_METEO_API_KEY is set, without leaking the key into assertions on other fields", () => {
    vi.stubEnv("OPEN_METEO_API_KEY", "test-key-not-for-logs");
    const url = new URL(buildCloudsUrl(points));
    expect(url.origin).toBe(new URL(OPEN_METEO_CUSTOMER_BASE).origin);
    expect(url.searchParams.has("apikey")).toBe(true);
    expect(url.searchParams.get("models")).toBe(CLOUDS_MODEL);
  });
});

describe("grid size", () => {
  it("stays coarse enough for a phone (well under 200 points)", () => {
    const grid = buildCloudsGridCoordinates();
    expect(grid.length).toBeGreaterThan(40);
    expect(grid.length).toBeLessThan(160);
  });
});

describe("mapCloudsPayload", () => {
  it("maps each band onto the shared times and points", () => {
    const data = mapCloudsPayload(
      payloadFor([
        { low: [10, 40], mid: [0, 80], high: [95, 0] },
        { low: [5, 6], mid: [50, 50], high: [0, 12] },
      ]),
      points,
      "2026-12-01T10:00:00.000Z",
    );
    expect(data.times).toEqual([
      "2023-11-14T22:13:20.000Z",
      "2023-11-14T23:13:20.000Z",
    ]);
    expect(data.points[0].bands.low.coverPct).toEqual([10, 40]);
    expect(data.points[0].bands.high.coverPct).toEqual([95, 0]);
    expect(data.source.model).toBe(CLOUDS_MODEL);
    expect(data.bands.map((band) => band.id)).toEqual(["low", "mid", "high"]);

    const withNull = mapCloudsPayload(
      [
        {
          hourly: {
            time: [1_700_000_000, 1_700_003_600],
            cloud_cover_low: [10, 40],
            cloud_cover_mid: [0, 80],
            cloud_cover_high: [95, null],
          },
        },
        {
          hourly: {
            time: [1_700_000_000, 1_700_003_600],
            cloud_cover_low: [5, 6],
            cloud_cover_mid: [50, 50],
            cloud_cover_high: [0, 12],
          },
        },
      ],
      points,
      "2026-12-01T10:00:00.000Z",
    );
    expect(withNull.points[0].bands.high.coverPct).toEqual([95, null]);
  });

  it("rejects a payload whose location count does not match the grid", () => {
    expect(() =>
      mapCloudsPayload(payloadFor([{ low: [1, 1], mid: [1, 1], high: [1, 1] }]), points, "x"),
    ).toThrow(/Expected 2 locations/);
  });
});

describe("cloudSamplesAt", () => {
  it("keeps only cells at or above the visibility threshold for the chosen band and hour", () => {
    const data = mapCloudsPayload(
      payloadFor([
        { low: [CLOUD_MIN_COVER_PCT - 1, 40], mid: [90, 10], high: [0, 0] },
        { low: [CLOUD_MIN_COVER_PCT, 3], mid: [0, 0], high: [0, 0] },
      ]),
      points,
      "2026-12-01T10:00:00.000Z",
    );
    const hour0Low = cloudSamplesAt(data, "low", 0);
    expect(hour0Low).toHaveLength(1);
    expect(hour0Low[0].id).toBe("52.40_5.50-low");
    expect(hour0Low[0].coverPct).toBe(CLOUD_MIN_COVER_PCT);
    expect(hour0Low[0].heightM).toBe(800);

    const hour1Low = cloudSamplesAt(data, "low", 1);
    expect(hour1Low).toHaveLength(1);
    expect(hour1Low[0].coverPct).toBe(40);

    expect(cloudSamplesAt(data, "mid", 0)).toHaveLength(1);
    expect(cloudSamplesAt(data, "missing", 0)).toEqual([]);
  });

  it("picks the closest hour, same as the model grid", () => {
    const times = ["2026-12-01T10:00:00.000Z", "2026-12-01T11:00:00.000Z"];
    expect(cloudsHourIndex(times, Date.parse("2026-12-01T10:20:00.000Z"))).toBe(0);
    expect(cloudsHourIndex(times, Date.parse("2026-12-01T11:10:00.000Z"))).toBe(1);
  });
});

describe("cloudFillColor and parseCloudsResponse", () => {
  it("grows more opaque as cover increases", () => {
    const clear = cloudFillColor(0);
    const overcast = cloudFillColor(100);
    expect(overcast[3]).toBeGreaterThan(clear[3]);
    expect(overcast[0]).toBeGreaterThanOrEqual(clear[0]);
  });

  it("rejects empty or malformed payloads", () => {
    expect(parseCloudsResponse(null)).toBeNull();
    expect(parseCloudsResponse({ times: [], points: [], bands: [] })).toBeNull();
    expect(
      parseCloudsResponse({
        times: ["2026-12-01T10:00:00.000Z"],
        points: [{ id: "a", latitude: 1, longitude: 2, bands: {} }],
        bands: [{ id: "low" }],
      }),
    ).not.toBeNull();
  });
});
