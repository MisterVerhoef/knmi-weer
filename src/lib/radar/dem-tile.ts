/** Terrarium elevation tiles (Mapzen / AWS Open Data). No CORS on the bucket, so the browser reads them through our route. */
export const DEM_TILE_Z_MIN = 0;
export const DEM_TILE_Z_MAX = 15;

const DEM_UPSTREAM =
  "https://s3.amazonaws.com/elevation-tiles-prod/terrarium";

export function parseDemTileCoords(
  zRaw: string,
  xRaw: string,
  yRaw: string,
): { z: number; x: number; y: number } | null {
  if (!/^\d+$/.test(zRaw) || !/^\d+$/.test(xRaw) || !/^\d+$/.test(yRaw)) {
    return null;
  }
  const z = Number(zRaw);
  const x = Number(xRaw);
  const y = Number(yRaw);
  if (z < DEM_TILE_Z_MIN || z > DEM_TILE_Z_MAX) {
    return null;
  }
  const n = 2 ** z;
  if (x >= n || y >= n) {
    return null;
  }
  return { z, x, y };
}

/** Fixed upstream URL. Callers must pass coords from {@link parseDemTileCoords}. */
export function demTileUpstreamUrl(z: number, x: number, y: number): string {
  return `${DEM_UPSTREAM}/${z}/${x}/${y}.png`;
}

export function demTileApiPath(z: number, x: number, y: number): string {
  return `/api/terrain/dem/${z}/${x}/${y}`;
}
