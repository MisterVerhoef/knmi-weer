import { describe, expect, it } from "vitest";

import { findNearestStation, haversineDistanceKm } from "./haversine";

describe("haversineDistanceKm", () => {
  it("returns zero for identical coordinates", () => {
    expect(haversineDistanceKm(52.09, 5.12, 52.09, 5.12)).toBe(0);
  });

  it("computes a plausible distance between De Bilt and Utrecht", () => {
    const km = haversineDistanceKm(52.101, 5.177, 52.09, 5.12);
    expect(km).toBeGreaterThan(3);
    expect(km).toBeLessThan(8);
  });
});

describe("findNearestStation", () => {
  const stations = [
    { id: "a", name: "De Bilt", latitude: 52.101, longitude: 5.177 },
    { id: "b", name: "Vlissingen", latitude: 51.442, longitude: 3.596 },
    { id: "c", name: "Twenthe", latitude: 52.271, longitude: 6.874 },
  ];

  it("picks the closest station", () => {
    const result = findNearestStation(52.09, 5.12, stations);
    expect(result.station.id).toBe("a");
    expect(result.distanceKm).toBeLessThan(10);
  });
});