import { demTileApiPath } from "@/lib/radar/dem-tile";
import {
  mercatorMetersPerPixel,
  renderHillshadeTile,
  tileIntersectsNlCoverage,
  tilePixelLonLat,
} from "@/lib/radar/hillshade";

const TILE_SIZE = 256;
const HALO = TILE_SIZE + 2;

type MapLibreNamespace = {
  addProtocol: (
    name: string,
    loadFn: (
      params: { url: string },
      abortController: AbortController,
    ) => Promise<{ data: ArrayBuffer }>,
  ) => void;
};

const elevationCache = new Map<string, Float32Array>();
const ELEVATION_CACHE_MAX = 180;

let registered = false;
let transparentPng: ArrayBuffer | null = null;

function rememberElevation(key: string, elevations: Float32Array): void {
  if (elevationCache.has(key)) {
    elevationCache.delete(key);
  }
  elevationCache.set(key, elevations);
  while (elevationCache.size > ELEVATION_CACHE_MAX) {
    const oldest = elevationCache.keys().next().value;
    if (oldest === undefined) {
      break;
    }
    elevationCache.delete(oldest);
  }
}

function parseTileUrl(url: string): { z: number; x: number; y: number } | null {
  const match = /nlhillshade:\/\/(\d+)\/(\d+)\/(\d+)/.exec(url);
  if (!match) {
    return null;
  }
  const z = Number(match[1]);
  const x = Number(match[2]);
  const y = Number(match[3]);
  const n = 2 ** z;
  if (!Number.isInteger(z) || z < 0 || z > 15 || x >= n || y >= n) {
    return null;
  }
  return { z, x, y };
}

async function transparentTile(): Promise<ArrayBuffer> {
  if (!transparentPng) {
    const canvas = new OffscreenCanvas(TILE_SIZE, TILE_SIZE);
    const blob = await canvas.convertToBlob({ type: "image/png" });
    transparentPng = await blob.arrayBuffer();
  }
  return transparentPng;
}

function decodeTerrariumPixels(data: Uint8ClampedArray, width: number, height: number): Float32Array {
  const out = new Float32Array(width * height);
  for (let i = 0, p = 0; i < out.length; i += 1, p += 4) {
    out[i] = (data[p] ?? 0) * 256 + (data[p + 1] ?? 0) + (data[p + 2] ?? 0) / 256 - 32_768;
  }
  return out;
}

async function loadElevation(
  z: number,
  x: number,
  y: number,
  signal: AbortSignal,
): Promise<Float32Array | null> {
  const n = 2 ** z;
  if (x < 0 || y < 0 || x >= n || y >= n) {
    return null;
  }
  const key = `${z}/${x}/${y}`;
  const cached = elevationCache.get(key);
  if (cached) {
    rememberElevation(key, cached);
    return cached;
  }
  const response = await fetch(demTileApiPath(z, x, y), { signal });
  if (!response.ok) {
    return null;
  }
  const blob = await response.blob();
  const bitmap = await createImageBitmap(blob);
  if (bitmap.width !== TILE_SIZE || bitmap.height !== TILE_SIZE) {
    bitmap.close();
    return null;
  }
  const canvas = new OffscreenCanvas(TILE_SIZE, TILE_SIZE);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    bitmap.close();
    return null;
  }
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const pixels = context.getImageData(0, 0, TILE_SIZE, TILE_SIZE).data;
  const elevations = decodeTerrariumPixels(pixels, TILE_SIZE, TILE_SIZE);
  rememberElevation(key, elevations);
  return elevations;
}

function withHalo(
  center: Float32Array,
  west: Float32Array | null,
  east: Float32Array | null,
  north: Float32Array | null,
  south: Float32Array | null,
): Float32Array {
  const out = new Float32Array(HALO * HALO);
  const clamp = (value: number) => Math.min(TILE_SIZE - 1, Math.max(0, value));
  const from = (grid: Float32Array, x: number, y: number) =>
    grid[clamp(y) * TILE_SIZE + clamp(x)] ?? 0;
  for (let y = 0; y < HALO; y += 1) {
    for (let x = 0; x < HALO; x += 1) {
      const gx = x - 1;
      const gy = y - 1;
      let value: number;
      if (gx >= 0 && gx < TILE_SIZE && gy >= 0 && gy < TILE_SIZE) {
        value = center[gy * TILE_SIZE + gx] ?? 0;
      } else if (gx < 0 && west) {
        value = from(west, TILE_SIZE - 1, gy);
      } else if (gx >= TILE_SIZE && east) {
        value = from(east, 0, gy);
      } else if (gy < 0 && north) {
        value = from(north, gx, TILE_SIZE - 1);
      } else if (gy >= TILE_SIZE && south) {
        value = from(south, gx, 0);
      } else {
        value = from(center, gx, gy);
      }
      out[y * HALO + x] = value;
    }
  }
  return out;
}

async function encodeRgba(pixels: Uint8ClampedArray): Promise<ArrayBuffer> {
  const canvas = new OffscreenCanvas(TILE_SIZE, TILE_SIZE);
  const context = canvas.getContext("2d");
  if (!context) {
    return transparentTile();
  }
  const image = context.createImageData(TILE_SIZE, TILE_SIZE);
  image.data.set(pixels);
  context.putImageData(image, 0, 0);
  const blob = await canvas.convertToBlob({ type: "image/png" });
  return blob.arrayBuffer();
}

async function loadHillshadeTile(url: string, signal: AbortSignal): Promise<ArrayBuffer> {
  const tile = parseTileUrl(url);
  if (!tile || !tileIntersectsNlCoverage(tile.z, tile.x, tile.y)) {
    return transparentTile();
  }
  const [center, west, east, north, south] = await Promise.all([
    loadElevation(tile.z, tile.x, tile.y, signal),
    loadElevation(tile.z, tile.x - 1, tile.y, signal),
    loadElevation(tile.z, tile.x + 1, tile.y, signal),
    loadElevation(tile.z, tile.x, tile.y - 1, signal),
    loadElevation(tile.z, tile.x, tile.y + 1, signal),
  ]);
  if (!center) {
    return transparentTile();
  }
  const { lat } = tilePixelLonLat(tile.z, tile.x, tile.y, TILE_SIZE / 2, TILE_SIZE / 2);
  const image = renderHillshadeTile({
    elevations: withHalo(center, west, east, north, south),
    haloSize: HALO,
    tileSize: TILE_SIZE,
    cellMeters: mercatorMetersPerPixel(lat, tile.z, TILE_SIZE),
    zoom: tile.z,
    tileX: tile.x,
    tileY: tile.y,
  });
  return encodeRgba(image.pixels);
}

/** Register the `nlhillshade://` raster protocol once per page. */
export function registerHillshadeProtocol(maplibregl: MapLibreNamespace): void {
  if (registered) {
    return;
  }
  registered = true;
  maplibregl.addProtocol("nlhillshade", async (params, abortController) => {
    try {
      const data = await loadHillshadeTile(params.url, abortController.signal);
      return { data };
    } catch {
      return { data: await transparentTile() };
    }
  });
}
