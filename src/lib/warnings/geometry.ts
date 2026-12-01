import type { WarningGeometry } from "./types";

type Ring = number[][];

function ringContains(ring: Ring, lon: number, lat: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const xi = ring[i]?.[0];
    const yi = ring[i]?.[1];
    const xj = ring[j]?.[0];
    const yj = ring[j]?.[1];
    if (xi === undefined || yi === undefined || xj === undefined || yj === undefined) {
      continue;
    }
    const crosses =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (crosses) {
      inside = !inside;
    }
  }
  return inside;
}

function polygonContains(coordinates: number[][][], lon: number, lat: number): boolean {
  const outer = coordinates[0];
  if (!outer || !ringContains(outer, lon, lat)) {
    return false;
  }
  for (const hole of coordinates.slice(1)) {
    if (hole && ringContains(hole, lon, lat)) {
      return false;
    }
  }
  return true;
}

/** Point-in-polygon for a GeoJSON Polygon or MultiPolygon (lon/lat, WGS 84). */
export function geometryContains(
  geometry: WarningGeometry | null,
  lon: number,
  lat: number,
): boolean {
  if (!geometry) {
    return false;
  }
  if (geometry.type === "Polygon") {
    return polygonContains(geometry.coordinates as number[][][], lon, lat);
  }
  return (geometry.coordinates as number[][][][]).some((polygon) =>
    polygonContains(polygon, lon, lat),
  );
}

export function isWarningGeometry(value: unknown): value is WarningGeometry {
  if (!value || typeof value !== "object") {
    return false;
  }
  const record = value as { type?: unknown; coordinates?: unknown };
  if (record.type !== "Polygon" && record.type !== "MultiPolygon") {
    return false;
  }
  return Array.isArray(record.coordinates);
}
