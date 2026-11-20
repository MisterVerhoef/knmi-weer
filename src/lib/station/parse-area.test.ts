import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { StationUpstreamError } from "./errors";
import { buildAreaDatetimeRange, parseStationsArea } from "./parse";
import type { CoverageCollectionPayload, KnmiStation } from "./types";

const areaFixture = JSON.parse(
  readFileSync(join(__dirname, "fixtures", "area-collection.json"), "utf8"),
) as CoverageCollectionPayload;

const stationList: KnmiStation[] = [
  { id: "0-20000-0-06260", name: "De Bilt", latitude: 52.101, longitude: 5.177 },
  { id: "0-20000-0-06240", name: "Schiphol", latitude: 52.308, longitude: 4.79 },
  { id: "0-20000-0-06380", name: "Maastricht", latitude: 50.906, longitude: 5.762 },
  {
    id: "0-20000-0-06290",
    name: "Hoek van Holland",
    latitude: 51.992,
    longitude: 4.122,
  },
];

describe("parseStationsArea", () => {
  it("parses the area collection fixture, skipping null-only and id-less coverages", () => {
    const stations = parseStationsArea(areaFixture, stationList);

    expect(stations.map((station) => station.name)).toEqual([
      "De Bilt",
      "Maastricht",
      "Schiphol",
    ]);
    expect(stations.map((station) => station.id)).toEqual([
      "0-20000-0-06260",
      "0-20000-0-06380",
      "0-20000-0-06240",
    ]);
  });

  it("joins names and coordinates from the station list", () => {
    const stations = parseStationsArea(areaFixture, stationList);
    const deBilt = stations.find((station) => station.id === "0-20000-0-06260");

    expect(deBilt).toMatchObject({
      name: "De Bilt",
      latitude: 52.101,
      longitude: 5.177,
    });
  });

  it("uses the newest time index and converts wind from m/s to km/h", () => {
    const stations = parseStationsArea(areaFixture, stationList);
    const deBilt = stations.find((station) => station.id === "0-20000-0-06260");

    expect(deBilt?.observation.time).toBe("2026-11-19T18:10:00Z");
    expect(deBilt?.observation.temperatureC).toBe(9.4);
    expect(deBilt?.observation.windSpeed10mKmh).toBeCloseTo(3.8 * 3.6, 5);
    expect(deBilt?.observation.windGust10mKmh).toBeCloseTo(5.9 * 3.6, 5);
    expect(deBilt?.observation.windDirectionDeg).toBe(200);
    expect(deBilt?.observation.precipitationLastHourMm).toBe(0);
  });

  it("skips parameters whose latest value is null", () => {
    const stations = parseStationsArea(areaFixture, stationList);
    const schiphol = stations.find((station) => station.id === "0-20000-0-06240");
    const maastricht = stations.find(
      (station) => station.id === "0-20000-0-06380",
    );

    expect(schiphol?.observation.precipitationIntensityMmH).toBeUndefined();
    expect(schiphol?.observation.temperatureC).toBe(9.8);
    expect(maastricht?.observation.windGust10mKmh).toBeUndefined();
    expect(maastricht?.observation.windSpeed10mKmh).toBeCloseTo(2.4 * 3.6, 5);
  });

  it("sorts stations by name in Dutch locale order", () => {
    const stations = parseStationsArea(areaFixture, stationList);
    const names = stations.map((station) => station.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "nl")));
  });

  it("falls back to the coverage axes and id when the station is unknown", () => {
    const stations = parseStationsArea(areaFixture, []);
    const unknown = stations.find(
      (station) => station.id === "0-20000-0-06260",
    );

    expect(unknown).toMatchObject({
      id: "0-20000-0-06260",
      name: "0-20000-0-06260",
      latitude: 52.101,
      longitude: 5.177,
    });
  });

  it("accepts a single Coverage payload", () => {
    const single = areaFixture.coverages?.[0];
    expect(single).toBeDefined();

    const stations = parseStationsArea(single as CoverageCollectionPayload, stationList);
    expect(stations).toHaveLength(1);
    expect(stations[0]?.name).toBe("De Bilt");
    expect(stations[0]?.observation.temperatureC).toBe(9.4);
  });

  it("throws upstream_error for a non-object payload", () => {
    expect(() => parseStationsArea(null as unknown as CoverageCollectionPayload, stationList)).toThrow(
      StationUpstreamError,
    );
    try {
      parseStationsArea("nope" as unknown as CoverageCollectionPayload, stationList);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(StationUpstreamError);
      expect((error as StationUpstreamError).code).toBe("upstream_error");
      expect((error as StationUpstreamError).httpStatus).toBe(502);
    }
  });

  it("throws upstream_error when nothing usable is returned", () => {
    expect(() =>
      parseStationsArea({ type: "CoverageCollection", coverages: [] }, stationList),
    ).toThrow(StationUpstreamError);

    const nullsOnly = {
      type: "CoverageCollection",
      coverages: [areaFixture.coverages?.[3]],
    };
    expect(() =>
      parseStationsArea(nullsOnly as CoverageCollectionPayload, stationList),
    ).toThrow(StationUpstreamError);
  });
});

describe("buildAreaDatetimeRange", () => {
  it("builds a one-hour lookback range", () => {
    const now = new Date("2026-11-19T18:10:00.000Z");
    expect(buildAreaDatetimeRange(now)).toBe(
      "2026-11-19T17:10:00.000Z/2026-11-19T18:10:00.000Z",
    );
  });
});
