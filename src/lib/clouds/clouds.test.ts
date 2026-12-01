import { afterEach, describe, expect, it, vi } from "vitest";

import { OPEN_METEO_CUSTOMER_BASE, OPEN_METEO_PUBLIC_BASE } from "@/lib/weather/constants";

import {
  CLOUD_BANDS,
  CLOUD_HOURLY_FIELDS,
  CLOUDS_MODEL,
  CLOUDS_STEP_LAT,
  CLOUDS_STEP_LON,
  DEFAULT_CLOUD_BAND_ID,
  cloudBandById,
  cloudBandCaption,
} from "./constants";
import { buildCloudsGridCoordinates, buildCloudsUrl, mapCloudsPayload } from "./open-meteo";
import {
  CLOUD_COVER_STOPS,
  CLOUD_MIN_COVER_PCT,
  buildCloudCoverGradient,
  cloudCellPolygon,
  cloudFillColor,
  cloudSampleAtLngLat,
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
    expect(cloudBandById("mid")?.shortLabel).toBe("Middel");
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

describe("cloudCellPolygon", () => {
  it("spans the full grid step with only a tiny overlap, so cells leave no seam", () => {
    const lon = 5.1;
    const lat = 52.1;
    const polygon = cloudCellPolygon(lon, lat, 800);
    expect(polygon).toHaveLength(4);
    const lons = polygon.map((point) => point[0]);
    const lats = polygon.map((point) => point[1]);
    const width = Math.max(...lons) - Math.min(...lons);
    const height = Math.max(...lats) - Math.min(...lats);
    // Full step (or slightly more), never the old 0.92 hairline gap.
    expect(width).toBeGreaterThanOrEqual(CLOUDS_STEP_LON);
    expect(height).toBeGreaterThanOrEqual(CLOUDS_STEP_LAT);
    expect(width).toBeLessThan(CLOUDS_STEP_LON * 1.05);
    expect(height).toBeLessThan(CLOUDS_STEP_LAT * 1.05);
    // Still centred on the grid point, at the requested height.
    expect((Math.max(...lons) + Math.min(...lons)) / 2).toBeCloseTo(lon, 10);
    expect((Math.max(...lats) + Math.min(...lats)) / 2).toBeCloseTo(lat, 10);
    for (const point of polygon) {
      expect(point[2]).toBe(800);
    }
  });

  it("overlaps its grid neighbours instead of leaving a gap between them", () => {
    const west = cloudCellPolygon(5.1, 52.1, 0);
    const east = cloudCellPolygon(5.1 + CLOUDS_STEP_LON, 52.1, 0);
    const south = cloudCellPolygon(5.1, 52.1, 0);
    const north = cloudCellPolygon(5.1, 52.1 + CLOUDS_STEP_LAT, 0);
    const westEastEdge = Math.max(...west.map((point) => point[0]));
    const eastWestEdge = Math.min(...east.map((point) => point[0]));
    const southNorthEdge = Math.max(...south.map((point) => point[1]));
    const northSouthEdge = Math.min(...north.map((point) => point[1]));
    expect(westEastEdge).toBeGreaterThanOrEqual(eastWestEdge);
    expect(southNorthEdge).toBeGreaterThanOrEqual(northSouthEdge);
  });
});

describe("cloudFillColor and parseCloudsResponse", () => {
  it("grows more opaque and darker as cover increases", () => {
    const clear = cloudFillColor(0);
    const overcast = cloudFillColor(100);
    expect(overcast[3]).toBeGreaterThan(clear[3]);
    expect(overcast[0] + overcast[1] + overcast[2]).toBeLessThan(clear[0] + clear[1] + clear[2]);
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

describe("cloudFillColor cover scale readability", () => {
  const brightness = ([r, g, b]: [number, number, number, number]) => r + g + b;

  it("keeps 0% nearly transparent", () => {
    expect(cloudFillColor(0)[3]).toBeLessThan(0.25 * 255);
  });

  it("makes 25% a distinctly visible mid blue-grey, not near-white", () => {
    const [r, g, b, a] = cloudFillColor(25);
    expect(Math.max(r, g, b)).toBeLessThanOrEqual(180);
    expect(a / 255).toBeGreaterThanOrEqual(0.28);
    expect(a / 255).toBeLessThanOrEqual(0.45);
    expect(a).toBeGreaterThan(cloudFillColor(0)[3]);
    expect(brightness([r, g, b, a])).toBeLessThan(brightness(cloudFillColor(0)));
  });

  it("steps 50 / 75 / 100 to a darker, cooler tone so they stay distinguishable at a glance", () => {
    let prev = cloudFillColor(25);
    for (const pct of [50, 75, 100]) {
      const current = cloudFillColor(pct);
      expect(brightness(current)).toBeLessThan(brightness(prev));
      // Only a modest opacity rise, never above the 100 % cap.
      expect(current[3]).toBeGreaterThanOrEqual(prev[3]);
      expect(current[3]).toBeLessThanOrEqual(102);
      prev = current;
    }
    expect(brightness(cloudFillColor(100))).toBeLessThan(brightness(cloudFillColor(25)));
  });

  it("caps 100% alpha at 0.40 so place names and radar colours stay readable through full cover", () => {
    const [, , , a] = cloudFillColor(100);
    expect(a).toBeLessThanOrEqual(102);
    expect(a / 255).toBeLessThanOrEqual(0.4);
  });

  it("clamps out-of-range cover to the 0–100 ends of the ramp", () => {
    expect(cloudFillColor(-20)).toEqual(cloudFillColor(0));
    expect(cloudFillColor(250)).toEqual(cloudFillColor(100));
  });

  it("builds the legend gradient from the same cloudFillColor stops as the map cells", () => {
    const gradient = buildCloudCoverGradient();
    for (const stop of CLOUD_COVER_STOPS) {
      const [r, g, b, a] = cloudFillColor(stop);
      expect(gradient).toContain(`rgba(${r},${g},${b},${(a / 255).toFixed(3)}) ${stop}%`);
    }
  });
});

describe("cloudSampleAtLngLat", () => {
  it("hits a cell by its longitude/latitude rectangle and prefers the closest centre", () => {
    const data = mapCloudsPayload(
      payloadFor([
        { low: [40, 40], mid: [0, 0], high: [0, 0] },
        { low: [50, 50], mid: [0, 0], high: [0, 0] },
      ]),
      points,
      "2026-12-01T10:00:00.000Z",
    );
    const samples = cloudSamplesAt(data, "low", 0);
    expect(samples[0].validTime).toBe(data.times[0]);
    const hit = cloudSampleAtLngLat(samples, points[0].longitude + 0.01, points[0].latitude - 0.01);
    expect(hit?.id).toBe(`${points[0].id}-low`);
    expect(cloudSampleAtLngLat(samples, 0, 0)).toBeNull();
  });
});
