import { describe, expect, it } from "vitest";

import {
  stationsObservationIsStale,
  stationMarkerKind,
  stationMeasuresOnlyWind,
  stationMarkerWindText,
  windArrowRotation,
  stationDisplayTemperature,
  stationMarkerLabel,
  freshestMeasurement,
  nearestMeasuringStation,
  stationMarkerShowsTemperature,
  stationToResponse,
  stationsInView,
  STATION_MARKER_CHIP_MIN_ZOOM,
} from "./map-stations";
import type { MapStation } from "./types";

const deBilt: MapStation = {
  id: "0-20000-0-06260",
  name: "De Bilt",
  latitude: 52.101,
  longitude: 5.177,
  observation: {
    time: "2026-11-19T18:10:00Z",
    temperatureC: 11.4,
    windSpeed10mKmh: 18.2,
    windDirectionDeg: 200,
  },
};

const maastricht: MapStation = {
  id: "0-20000-0-06380",
  name: "Maastricht",
  latitude: 50.906,
  longitude: 5.762,
  observation: {
    time: "2026-11-19T18:10:00Z",
    temperatureC: 9.6,
    windSpeed10mKmh: 8.6,
  },
};

const emptyStation: MapStation = {
  id: "0-20000-0-06290",
  name: "Hoek van Holland",
  latitude: 51.992,
  longitude: 4.122,
  observation: { time: "2026-11-19T18:10:00Z" },
};

const allStations = [deBilt, maastricht, emptyStation];

describe("stationsInView", () => {
  const bounds = { west: 5.0, south: 51.9, east: 5.3, north: 52.2 };

  it("keeps stations inside the bounds", () => {
    expect(stationsInView(allStations, bounds, 0).map((s) => s.name)).toEqual([
      "De Bilt",
    ]);
  });

  it("expands the bounds by the margin ratio on every side", () => {
    // span lon = 0.3 -> margin 0.045; span lat = 0.3 -> margin 0.045
    // expanded: west 4.955, east 5.345, south 51.855, north 52.245
    expect(stationsInView(allStations, bounds, 0.15).map((s) => s.name)).toEqual([
      "De Bilt",
    ]);

    const wider = { west: 4.5, south: 50.5, east: 6.0, north: 52.5 };
    // margin lon = 0.225 -> west 4.275, east 6.225; margin lat = 0.3 -> south 50.2, north 52.8
    // De Bilt and Maastricht included; Hoek van Holland (4.122) still outside.
    expect(
      stationsInView(allStations, wider, 0.15).map((s) => s.name),
    ).toEqual(["De Bilt", "Maastricht"]);
  });

  it("includes stations exactly on the expanded edge", () => {
    const edge = { west: 5.177, south: 51.9, east: 5.3, north: 52.2 };
    // margin lon = 0.15 * 0.123 = 0.01845 -> west 5.15855 < 5.177
    expect(stationsInView([deBilt], edge, 0.15)).toHaveLength(1);
    expect(stationsInView([deBilt], edge, 0)).toHaveLength(1);
    expect(
      stationsInView([deBilt], { west: 5.2, south: 51.9, east: 5.3, north: 52.2 }, 0),
    ).toHaveLength(0);
  });
});

describe("stationMarkerLabel", () => {
  it("formats temperature and wind in Dutch", () => {
    expect(stationMarkerLabel(deBilt)).toBe(
      "Station De Bilt: 11 °C, wind Bft 3 (matig)",
    );
  });

  it("names the model weather picture next to the temperature", () => {
    expect(
      stationMarkerLabel({ ...deBilt, condition: { code: 95, isDay: true, source: "model" } }),
    ).toBe("Station De Bilt: 11 °C, volgens model onweer, wind Bft 3 (matig)");
    expect(
      stationMarkerLabel({ ...deBilt, condition: { code: 0, isDay: false, source: "model" } }),
    ).toBe("Station De Bilt: 11 °C, volgens model helder (nacht), wind Bft 3 (matig)");
  });

  it("leaves out missing values", () => {
    const tempOnly: MapStation = {
      ...deBilt,
      observation: { time: "2026-11-19T18:10:00Z", temperatureC: 7.2 },
    };
    expect(stationMarkerLabel(tempOnly)).toBe("Station De Bilt: 7 °C");

    const windOnly: MapStation = {
      ...deBilt,
      observation: { time: "2026-11-19T18:10:00Z", windSpeed10mKmh: 5.4 },
    };
    expect(stationMarkerLabel(windOnly)).toBe(
      "Station De Bilt: wind Bft 1 (zwak), meet alleen wind",
    );
  });

  it("reports stations without measurements", () => {
    expect(stationMarkerLabel(emptyStation)).toBe(
      "Station Hoek van Holland: geen meting",
    );
  });
});

describe("stationToResponse", () => {
  it("builds the /api/station response shape with distance", () => {
    const response = stationToResponse(
      deBilt,
      { latitude: 52.09, longitude: 5.12 },
      "2026-11-19T18:15:00.000Z",
    );

    expect(response.station).toEqual({
      id: "0-20000-0-06260",
      name: "De Bilt",
      latitude: 52.101,
      longitude: 5.177,
      distanceKm: expect.any(Number),
    });
    expect(response.station.distanceKm).toBeGreaterThan(0);
    expect(response.station.distanceKm).toBeLessThan(5);
    expect(response.observation).toEqual(deBilt.observation);
    expect(response.source).toEqual({
      provider: "knmi-edr",
      collection: "10-minute-in-situ-meteorological-observations",
      retrievedAt: "2026-11-19T18:15:00.000Z",
    });
  });

  it("rounds the distance to 0.1 km", () => {
    const response = stationToResponse(
      maastricht,
      { latitude: 52.101, longitude: 5.177 },
      "2026-11-19T18:15:00.000Z",
    );
    expect(response.station.distanceKm).toBe(
      Math.round(response.station.distanceKm * 10) / 10,
    );
    expect(response.station.distanceKm).toBeGreaterThan(130);
  });

  it("uses distance 0 when no reference position is given", () => {
    const response = stationToResponse(deBilt, null, "2026-11-19T18:15:00.000Z");
    expect(response.station.distanceKm).toBe(0);
  });
});

describe("stationDisplayTemperature", () => {
  it("formats the temperature as an integer with degree sign", () => {
    expect(stationDisplayTemperature(deBilt)).toBe("11°");
    expect(stationDisplayTemperature(maastricht)).toBe("10°");
  });

  it("returns a dash when the temperature is missing", () => {
    expect(stationDisplayTemperature(emptyStation)).toBe("–");
  });
});

describe("stationMarkerShowsTemperature", () => {
  it("shows the chip at or above the app zoom threshold", () => {
    expect(STATION_MARKER_CHIP_MIN_ZOOM).toBe(7);
    expect(stationMarkerShowsTemperature(7)).toBe(true);
    expect(stationMarkerShowsTemperature(10.4)).toBe(true);
  });

  it("shows only a dot below the threshold", () => {
    expect(stationMarkerShowsTemperature(6.9)).toBe(false);
    expect(stationMarkerShowsTemperature(6)).toBe(false);
  });
});

describe("stationsObservationIsStale", () => {
  const now = Date.parse("2026-11-24T10:00:00Z");
  it("is fresh within an hour", () => {
    expect(stationsObservationIsStale("2026-11-24T09:20:00Z", now)).toBe(false);
  });
  it("is stale after an hour, when missing or invalid", () => {
    expect(stationsObservationIsStale("2026-11-20T13:10:00Z", now)).toBe(true);
    expect(stationsObservationIsStale(null, now)).toBe(true);
    expect(stationsObservationIsStale("nope", now)).toBe(true);
  });
});

describe("wind-only stations", () => {
  const windOnly = { time: "2026-11-24T10:00:00Z", windSpeed10mKmh: 15.2, windDirectionDeg: 135 };
  it("classifies the marker kind", () => {
    expect(stationMarkerKind({ time: "t", temperatureC: 3 })).toBe("temperature");
    expect(stationMarkerKind(windOnly)).toBe("wind");
    expect(stationMarkerKind({ time: "t" })).toBe("none");
    expect(stationMeasuresOnlyWind(windOnly)).toBe(true);
  });
  it("formats wind text and arrow rotation (blowing towards)", () => {
    expect(stationMarkerWindText(windOnly)).toBe("Bft 3");
    expect(windArrowRotation(windOnly)).toBe(315);
    expect(windArrowRotation({ time: "t", windSpeed10mKmh: 3 })).toBeNull();
    expect(
      windArrowRotation({ time: "t", windSpeed10mKmh: 0, windDirectionDeg: 180 }),
    ).toBeNull();
    expect(stationMarkerWindText({ time: "t", windSpeed10mKmh: 0 })).toBe("Windstil");
  });
  it("rotates the chip arrow to the 'towards' bearing (225° ZW → 45° NO)", () => {
    expect(
      windArrowRotation({ time: "t", windSpeed10mKmh: 15, windDirectionDeg: 225 }),
    ).toBe(45);
  });
});

describe("nearestMeasuringStation / freshestMeasurement", () => {
  const schiphol: MapStation = {
    id: "0-20000-0-06240",
    name: "Amsterdam/Schiphol",
    latitude: 52.318,
    longitude: 4.79,
    observation: { time: "2026-11-24T21:10:00Z", temperatureC: 9 },
  };
  const windOnlyNearby: MapStation = {
    id: "w",
    name: "Windmeter",
    latitude: 52.37,
    longitude: 4.9,
    observation: { time: "2026-11-24T21:10:00Z", windSpeed10mKmh: 20 },
  };

  it("skips stations without temperature", () => {
    expect(nearestMeasuringStation([windOnlyNearby, schiphol, deBilt], 52.37, 4.9)?.id).toBe(
      schiphol.id,
    );
    expect(nearestMeasuringStation([windOnlyNearby], 52.37, 4.9)).toBeNull();
  });

  it("uses the map list when the per-location route failed (the 'niet beschikbaar' bug)", () => {
    const fromStations = stationToResponse(schiphol, { latitude: 52.37, longitude: 4.9 }, "x");
    expect(freshestMeasurement(null, fromStations)).toBe(fromStations);
  });

  it("prefers the newer observation when the route serves an old cache entry", () => {
    const fromStations = stationToResponse(schiphol, { latitude: 52.37, longitude: 4.9 }, "x");
    const oldRoute = {
      ...fromStations,
      observation: { ...fromStations.observation, time: "2026-11-24T16:00:00Z" },
    };
    expect(freshestMeasurement(oldRoute, fromStations)).toBe(fromStations);
    const newerRoute = {
      ...fromStations,
      observation: { ...fromStations.observation, time: "2026-11-24T21:20:00Z" },
    };
    expect(freshestMeasurement(newerRoute, fromStations)).toBe(newerRoute);
    expect(freshestMeasurement(newerRoute, null)).toBe(newerRoute);
    expect(freshestMeasurement(null, null)).toBeNull();
  });
});
