import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { StationUpstreamError } from "./errors";
import { parseStationCoverage } from "./parse";

vi.mock("next/cache", () => ({
  unstable_cache: (fn: (...args: never[]) => unknown) => fn,
}));

import {
  STATION_COLLECTION,
  STATIONS_AREA_POLYGON_WKT,
  STATION_PARAMETERS,
} from "./constants";
import { getAllStationObservationsForTests } from "./knmi-edr";
import type { CoverageCollectionPayload, KnmiLocationsPayload } from "./types";

const areaFixture = JSON.parse(
  readFileSync(join(__dirname, "fixtures", "area-collection.json"), "utf8"),
) as CoverageCollectionPayload;

const locationsPayload: KnmiLocationsPayload = {
  type: "FeatureCollection",
  features: [
    {
      id: "0-20000-0-06260",
      geometry: { coordinates: [5.177, 52.101] },
      properties: { name: "De Bilt" },
    },
    {
      id: "0-20000-0-06240",
      geometry: { coordinates: [4.79, 52.308] },
      properties: { name: "Schiphol" },
    },
    {
      id: "0-20000-0-06380",
      geometry: { coordinates: [5.762, 50.906] },
      properties: { name: "Maastricht" },
    },
    {
      id: "0-20000-0-06290",
      geometry: { coordinates: [4.122, 51.992] },
      properties: { name: "Hoek van Holland" },
    },
  ],
};

describe("StationUpstreamError", () => {
  it("carries typed error codes", () => {
    const error = new StationUpstreamError("upstream_error", 502);
    expect(error.code).toBe("upstream_error");
    expect(error.httpStatus).toBe(502);
  });
});

describe("parseStationCoverage error mapping", () => {
  it("throws when no usable values exist", () => {
    expect(() =>
      parseStationCoverage({
        domain: { axes: { t: { values: ["2026-11-19T18:00:00Z"] } } },
        ranges: { ta: { values: [null], axisNames: ["t"] } },
      }),
    ).toThrow(StationUpstreamError);
  });
});

describe("getAllStationObservationsForTests", () => {
  const fetchMock = vi.fn();
  const apiKey = "test-secret-api-key-123";

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    process.env.KNMI_API_KEY = apiKey;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.KNMI_API_KEY;
  });

  function mockUpstream(areaStatus = 200) {
    fetchMock.mockImplementation(async (input: unknown) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/locations")) {
        return {
          ok: true,
          status: 200,
          json: async () => locationsPayload,
        };
      }
      if (url.pathname.endsWith("/area")) {
        return {
          ok: areaStatus === 200,
          status: areaStatus,
          json: async () => areaFixture,
        };
      }
      throw new Error(`Unexpected URL: ${url.pathname}`);
    });
  }

  it("makes exactly one /area request and returns all stations", async () => {
    mockUpstream();

    const result = await getAllStationObservationsForTests();

    const areaCalls = fetchMock.mock.calls.filter(([input]) =>
      String(input).includes("/area"),
    );
    expect(areaCalls).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2); // locations + area

    const url = new URL(String(areaCalls[0]?.[0]));
    expect(url.pathname).toBe(
      `/edr/v1/collections/${STATION_COLLECTION}/area`,
    );
    expect(url.searchParams.get("coords")).toBe(STATIONS_AREA_POLYGON_WKT);
    expect(url.searchParams.get("parameter-name")).toBe(
      STATION_PARAMETERS.join(","),
    );
    expect(url.searchParams.get("f")).toBe("CoverageJSON");
    expect(url.searchParams.get("datetime")).toContain("/");

    const init = areaCalls[0]?.[1] as RequestInit;
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe(apiKey);

    expect(result.stations.map((station) => station.name)).toEqual([
      "De Bilt",
      "Maastricht",
      "Schiphol",
    ]);
    expect(result.source).toMatchObject({
      provider: "knmi-edr",
      collection: STATION_COLLECTION,
      observationTime: "2026-11-19T18:10:00Z",
    });
    expect(typeof result.source.retrievedAt).toBe("string");

    // The API key must never leak into the response.
    expect(JSON.stringify(result)).not.toContain(apiKey);
  });

  it("throws station_unavailable without an API key and never fetches", async () => {
    delete process.env.KNMI_API_KEY;

    await expect(getAllStationObservationsForTests()).rejects.toMatchObject({
      code: "station_unavailable",
      httpStatus: 503,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps an upstream 429 on the area request to rate_limited", async () => {
    mockUpstream(429);

    await expect(getAllStationObservationsForTests()).rejects.toMatchObject({
      code: "rate_limited",
      httpStatus: 429,
    });
  });
});

describe("stale observation guard", () => {
  it("treats missing, unreadable and hour-old observations as too old", async () => {
    const { observationIsTooOld } = await import("./knmi-edr");
    const now = Date.parse("2026-11-24T21:40:00Z");
    expect(observationIsTooOld("2026-11-24T21:30:00Z", now)).toBe(false);
    expect(observationIsTooOld("2026-11-24T16:00:00Z", now)).toBe(true);
    expect(observationIsTooOld(null, now)).toBe(true);
    expect(observationIsTooOld("x", now)).toBe(true);
  });

  it("allows one live refetch per key per two minutes", async () => {
    const { claimLiveRefetch } = await import("./knmi-edr");
    const t = 1_000_000_000;
    expect(claimLiveRefetch("test-key", t)).toBe(true);
    expect(claimLiveRefetch("test-key", t + 60_000)).toBe(false);
    expect(claimLiveRefetch("other-key", t + 60_000)).toBe(true);
    expect(claimLiveRefetch("test-key", t + 121_000)).toBe(true);
  });
});
