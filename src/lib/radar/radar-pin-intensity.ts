import { RADAR_FRAME_HEIGHT, RADAR_FRAME_WIDTH, RADAR_NL_BBOX } from "./constants";
import { RADAR_LEGEND_STOPS } from "./legend";

export type RadarPinIntensity = {
  hasPrecip: boolean;
  /** Human label for the plate, e.g. «2–5 mm/u» or «0 mm». */
  label: string;
};

type Rgb = { r: number; g: number; b: number };

const LEGEND_RGB: Rgb[] = RADAR_LEGEND_STOPS.map((stop) => hexToRgb(stop.color));

/** Upper bounds (mm/u) per legend stop index. */
const STOP_MM = [0, 0.2, 1, 2, 5, 10, 20, 40] as const;

function hexToRgb(hex: string): Rgb {
  const normalized = hex.replace("#", "");
  const value = Number.parseInt(normalized, 16);
  return {
    r: (value >> 16) & 0xff,
    g: (value >> 8) & 0xff,
    b: value & 0xff,
  };
}

function colorDistance(a: Rgb, b: Rgb): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return dr * dr + dg * dg + db * db;
}

function nearestStopIndex(rgb: Rgb): number {
  let best = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < LEGEND_RGB.length; i++) {
    const dist = colorDistance(rgb, LEGEND_RGB[i]!);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return best;
}

function formatIntensityRange(lowMm: number, highMm: number | null): string {
  if (!highMm || highMm <= 0.2) {
    return "0 mm";
  }
  if (highMm >= 40) {
    return ">40 mm/u";
  }
  const low = formatMm(lowMm);
  const high = formatMm(highMm);
  return `${low}–${high} mm/u`;
}

function formatMm(value: number): string {
  return value.toFixed(1).replace(/\.0$/, "").replace(".", ",");
}

/** Map WGS84 to pixel coordinates in the radar frame image. */
export function lonLatToRadarPixel(
  lon: number,
  lat: number,
  width = RADAR_FRAME_WIDTH,
  height = RADAR_FRAME_HEIGHT,
): { x: number; y: number } {
  const { minLon, minLat, maxLon, maxLat } = RADAR_NL_BBOX;
  const x = ((lon - minLon) / (maxLon - minLon)) * (width - 1);
  const y = ((maxLat - lat) / (maxLat - minLat)) * (height - 1);
  return {
    x: Math.min(width - 1, Math.max(0, Math.round(x))),
    y: Math.min(height - 1, Math.max(0, Math.round(y))),
  };
}

function isBackgroundPixel(r: number, g: number, b: number, a: number): boolean {
  if (a < 40) {
    return true;
  }
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max - min < 8 && max > 200) {
    return true;
  }
  return false;
}

/** Sample instantaneous rain rate at the pin from a radar frame PNG. */
export async function radarPinIntensityFromBlob(
  blob: Blob,
  lon: number,
  lat: number,
): Promise<RadarPinIntensity> {
  if (typeof createImageBitmap !== "function") {
    return { hasPrecip: false, label: "0 mm" };
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    return { hasPrecip: false, label: "0 mm" };
  }

  const width = bitmap.width;
  const height = bitmap.height;
  const { x, y } = lonLatToRadarPixel(lon, lat, width, height);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    bitmap.close();
    return { hasPrecip: false, label: "0 mm" };
  }

  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();

  const { data } = ctx.getImageData(x, y, 1, 1);
  const r = data[0]!;
  const g = data[1]!;
  const b = data[2]!;
  const a = data[3]!;

  if (isBackgroundPixel(r, g, b, a)) {
    return { hasPrecip: false, label: "0 mm" };
  }

  const stop = nearestStopIndex({ r, g, b });
  if (stop <= 0) {
    return { hasPrecip: false, label: "0 mm" };
  }

  const low = STOP_MM[stop - 1] ?? 0;
  const high = STOP_MM[stop] ?? 40;
  const label = formatIntensityRange(Math.max(low, 0.2), high);
  return { hasPrecip: true, label };
}