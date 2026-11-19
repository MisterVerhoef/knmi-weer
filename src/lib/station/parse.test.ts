import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  parseStationCoverage,
  parseStationLocations,
} from "./parse";

describe("parseStationLocations", () => {
  it("maps GeoJSON features to stations", () => {
    const stations = parseStationLocations({
      features: [
        {
          id: "0-20000-0-06260",
          geometry: { coordinates: [5.177, 52.101] },
          properties: { name: "De Bilt" },
        },
        {
          id: "skip",
          geometry: { coordinates: [5, 52] },
          properties: {},
        },
      ],
    });

    expect(stations).toEqual([
      {
        id: "0-20000-0-06260",
        name: "De Bilt",
        latitude: 52.101,
        longitude: 5.177,
      },
    ]);
  });
});

describe("parseStationCoverage", () => {
  it("reads the latest timestep and converts wind to km/h", () => {
    const coverageFixture = JSON.parse(
      readFileSync(
        join(__dirname, "fixtures", "coverage-de-bilt.json"),
        "utf8",
      ),
    );
    const observation = parseStationCoverage(coverageFixture);

    expect(observation.time).toBe("2026-11-19T18:10:00Z");
    expect(observation.temperatureC).toBe(9.4);
    expect(observation.windSpeed10mKmh).toBeCloseTo(3.8 * 3.6, 5);
    expect(observation.windGust10mKmh).toBeCloseTo(5.9 * 3.6, 5);
    expect(observation.precipitationLastHourMm).toBe(0);
    expect(observation.humidityPercent).toBe(86);
    expect(observation.pressureHpa).toBe(1013);
  });

  it("parses the checked-in fixture file", () => {
    const raw = JSON.parse(
      readFileSync(
        join(__dirname, "fixtures", "coverage-de-bilt.json"),
        "utf8",
      ),
    );
    const observation = parseStationCoverage(raw);
    expect(observation.temperatureC).toBeDefined();
  });
});