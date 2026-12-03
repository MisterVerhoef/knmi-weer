import { beforeEach, describe, expect, it, vi } from "vitest";

import { amsterdamHourKey, getAirModel, parseCamsPayload, resetCamsCache } from "./cams";
import { eaqiBand, pollenLevel, pollutantBand } from "./eaqi";
import {
  getAirMeasured,
  nearestAirStation,
  parseLatestMeasurement,
  resetMeasuredCache,
  type LuchtmeetnetStation,
} from "./luchtmeetnet";
import { formatMeasuredStationSubtitle } from "./subtitle";
import { createTtlCache } from "./ttl-cache";

const NOW = new Date("2026-12-03T08:20:00Z"); // 09:20 Amsterdam

function camsPayload(over: Record<string, (number | null)[]> = {}) {
  return {
    hourly: {
      time: ["2026-12-03T08:00", "2026-12-03T09:00", "2026-12-03T10:00"],
      european_aqi: [30, 45, 50],
      pm2_5: [8, 12.4, 13],
      pm10: [14, 20, 21],
      nitrogen_dioxide: [10, 15, 16],
      alder_pollen: [null, null, null],
      birch_pollen: [0, 0, 0],
      grass_pollen: [null, null, null],
      ...over,
    },
  };
}

describe("eaqi", () => {
  it("maps bands to Dutch labels", () => {
    expect(eaqiBand(0).label).toBe("Goed");
    expect(eaqiBand(20).label).toBe("Goed");
    expect(eaqiBand(21).label).toBe("Redelijk");
    expect(eaqiBand(55).label).toBe("Matig");
    expect(eaqiBand(61).label).toBe("Slecht");
    expect(eaqiBand(100).label).toBe("Zeer slecht");
    expect(eaqiBand(101).label).toBe("Extreem slecht");
  });
  it("levels pollen", () => {
    expect([pollenLevel(3), pollenLevel(20), pollenLevel(80)]).toEqual(["laag", "matig", "hoog"]);
  });
  it("maps pollutant concentrations to the same Dutch labels", () => {
    expect(pollutantBand("pm25", 8).label).toBe("Goed");
    expect(pollutantBand("pm25", 18).label).toBe("Redelijk");
    expect(pollutantBand("pm10", 24.5).label).toBe("Redelijk");
    expect(pollutantBand("no2", 21.2).label).toBe("Goed");
    expect(pollutantBand("no2", 400).label).toBe("Extreem slecht");
  });
});

describe("parseCamsPayload", () => {
  it("uses Amsterdam local hour", () => {
    expect(amsterdamHourKey(NOW)).toBe("2026-12-03T09:00");
  });
  it("picks the current hour and omits pollen out of season", () => {
    const m = parseCamsPayload(camsPayload(), NOW);
    expect(m).toMatchObject({
      status: "ok",
      time: "2026-12-03T09:00",
      eaqi: 45,
      eaqiLabel: "Matig",
      pm25: 12.4,
      no2: 15,
      pollen: [],
    });
  });
  it("lists pollen in season, skipping nulls and zeros", () => {
    const m = parseCamsPayload(
      camsPayload({ birch_pollen: [0, 120, 0], grass_pollen: [0, 4, 0] }),
      NOW,
    );
    if (m.status !== "ok") throw new Error("expected ok");
    expect(m.pollen.map((p) => [p.key, p.level])).toEqual([
      ["birch", "hoog"],
      ["grass", "laag"],
    ]);
  });
  it("is unavailable for empty, mismatching or all-null data", () => {
    expect(parseCamsPayload({}, NOW).status).toBe("unavailable");
    expect(parseCamsPayload(camsPayload(), new Date("2027-01-01T00:00:00Z")).status).toBe("unavailable");
    const nulls = camsPayload({
      european_aqi: [null, null, null],
      pm2_5: [null, null, null],
      pm10: [null, null, null],
      nitrogen_dioxide: [null, null, null],
    });
    expect(parseCamsPayload(nulls, NOW).status).toBe("unavailable");
  });
});

describe("nearestAirStation", () => {
  const stations: LuchtmeetnetStation[] = [
    { id: "A", name: "Utrecht", lat: 52.105, lon: 5.124, components: ["PM25"] },
    { id: "B", name: "Groningen", lat: 53.2, lon: 6.56, components: ["NO2"] },
  ];
  it("picks the closest and rounds nothing away", () => {
    const r = nearestAirStation(52.09, 5.12, stations);
    expect(r?.station.id).toBe("A");
    expect(r?.distanceKm).toBeLessThan(3);
  });
  it("returns null beyond the max distance", () => {
    expect(nearestAirStation(51.4, 3.6, stations)).toBeNull();
  });
  it("bundled catalog finds a station in Utrecht", () => {
    expect(nearestAirStation(52.09, 5.12)?.station.name).toMatch(/Utrecht/);
  });
  it.each([
    ["Amsterdam", 52.37, 4.9],
    ["Utrecht", 52.09, 5.12],
    ["Rotterdam", 51.92, 4.48],
    ["Groningen", 53.22, 6.57],
  ] as const)("bundled catalog resolves %s to a nearby station of that city", (_city, lat, lon) => {
    const r = nearestAirStation(lat, lon);
    expect(r).not.toBeNull();
    expect(r!.station.name).toMatch(new RegExp(_city));
    expect(r!.distanceKm).toBeLessThan(5);
  });
});

describe("formatMeasuredStationSubtitle", () => {
  const time = "2026-12-03T08:20:00+00:00"; // 09:20 Amsterdam
  it("keeps the short form under the far threshold", () => {
    expect(formatMeasuredStationSubtitle(1.3, time, false)).toBe("1 km · gemeten 09:20");
    expect(formatMeasuredStationSubtitle(15, time, false)).toBe("15 km · gemeten 09:20");
  });
  it("flags the distance beyond the far threshold", () => {
    expect(formatMeasuredStationSubtitle(18.2, time, false)).toBe(
      "dichtstbijzijnde station op 18 km · gemeten 09:20",
    );
  });
  it("keeps the stale flag for a far station", () => {
    const later = new Date("2026-12-03T14:20:00Z");
    expect(formatMeasuredStationSubtitle(18.2, time, true, later)).toMatch(
      /^dichtstbijzijnde station op 18 km · gemeten 09:20 · verouderd \(/,
    );
  });
});

describe("parseLatestMeasurement", () => {
  it("takes the newest finite value", () => {
    expect(
      parseLatestMeasurement({
        data: [
          { value: Number.NaN, timestamp_measured: "2026-12-03T08:00:00+00:00" },
          { value: 18.04, timestamp_measured: "2026-12-03T07:00:00+00:00" },
        ],
      }),
    ).toEqual({ value: 18.04, time: "2026-12-03T07:00:00+00:00" });
    expect(parseLatestMeasurement({ data: [] })).toBeNull();
    expect(parseLatestMeasurement({})).toBeNull();
  });
});

describe("ttl cache", () => {
  it("serves from cache within ttl and coalesces", async () => {
    let t = 0;
    const cache = createTtlCache<number>({ ttlMs: 100, staleIfErrorMs: 1000, now: () => t });
    const load = vi.fn(async () => 1);
    await Promise.all([cache.get("k", load), cache.get("k", load)]);
    await cache.get("k", load);
    expect(load).toHaveBeenCalledTimes(1);
    t = 150;
    await cache.get("k", load);
    expect(load).toHaveBeenCalledTimes(2);
  });
  it("serves stale on error until staleIfError, then throws", async () => {
    let t = 0;
    const cache = createTtlCache<number>({ ttlMs: 100, staleIfErrorMs: 1000, now: () => t });
    await cache.get("k", async () => 7);
    t = 500;
    await expect(cache.get("k", async () => Promise.reject(new Error("x")))).resolves.toBe(7);
    t = 2000;
    await expect(cache.get("k", async () => Promise.reject(new Error("x")))).rejects.toThrow("x");
  });
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

describe("getAirModel / getAirMeasured", () => {
  beforeEach(() => {
    resetCamsCache();
    resetMeasuredCache();
  });

  it("caches the CAMS call per rounded coordinate", async () => {
    const f = vi.fn(async () => jsonResponse(camsPayload()));
    await getAirModel(52.0912, 5.1201, NOW, f as unknown as typeof fetch);
    await getAirModel(52.0949, 5.1249, NOW, f as unknown as typeof fetch);
    expect(f).toHaveBeenCalledTimes(1);
    const url = String((f.mock.calls as unknown[][])[0][0]);
    expect(url).toContain("air-quality-api.open-meteo.com");
    expect(url).toContain("cams_europe");
  });

  it("falls back to unavailable on upstream failure", async () => {
    const f = vi.fn(async () => jsonResponse({}, 500));
    expect((await getAirModel(52.1, 5.1, NOW, f as unknown as typeof fetch)).status).toBe("unavailable");
  });

  it("reads the nearest station and flags staleness", async () => {
    const f = vi.fn(async (input: URL | string) => {
      const formula = new URL(String(input)).searchParams.get("formula");
      return jsonResponse({
        data: [{ value: formula === "NO2" ? 22 : 9, timestamp_measured: "2026-12-03T08:00:00+00:00" }],
      });
    });
    const ok = await getAirMeasured(52.09, 5.12, NOW, f as unknown as typeof fetch);
    expect(ok.status).toBe("ok");
    if (ok.status === "ok") {
      expect(ok.station.name).toMatch(/Utrecht/);
      expect(ok.values.no2).toBe(22);
    }
    const later = new Date("2026-12-03T14:00:00Z");
    const stale = await getAirMeasured(52.09, 5.12, later, f as unknown as typeof fetch);
    expect(stale.status).toBe("stale");
    const dropped = await getAirMeasured(52.09, 5.12, new Date("2026-12-05T08:00:00Z"), f as unknown as typeof fetch);
    expect(dropped.status).toBe("unavailable");
  });

  it("reports no_station far from any station and unavailable on failure", async () => {
    const f = vi.fn(async () => jsonResponse({}, 503));
    expect((await getAirMeasured(52.09, 5.12, NOW, f as unknown as typeof fetch)).status).toBe("unavailable");
    expect((await getAirMeasured(54.5, 2.0, NOW, f as unknown as typeof fetch)).status).toBe("no_station");
  });
});
