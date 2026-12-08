import { RADAR_NL_BBOX } from "./constants";
import { classifyRadarPixel, radarPixelForLonLat } from "./pin-rain";

/**
 * Heuristic: sample downscaled radar PNG for non-transparent, non-background pixels.
 */
export async function radarBlobHasPrecipitation(blob: Blob): Promise<boolean> {
  if (typeof createImageBitmap !== "function") {
    return true;
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    return true;
  }

  const sampleW = Math.min(bitmap.width, 200);
  const sampleH = Math.min(bitmap.height, 200);

  const canvas = document.createElement("canvas");
  canvas.width = sampleW;
  canvas.height = sampleH;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    bitmap.close();
    return true;
  }

  ctx.drawImage(bitmap, 0, 0, sampleW, sampleH);
  bitmap.close();

  const { data } = ctx.getImageData(0, 0, sampleW, sampleH);

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];

    if (a < 40) {
      continue;
    }

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max - min < 8 && max > 200) {
      continue;
    }

    return true;
  }

  return false;
}
/**
 * Rain bucket at the location pin, read from the radar frame image itself
 * (the same pixels the user sees on the map). The blob is decoded once at
 * full resolution; a 3×3 window around the pin pixel is read and the highest
 * rain bucket in that window wins. A fully transparent window means no rain
 * (null); a window with only unrecognised colours is "unknown".
 * Missing createImageBitmap/canvas support → "unknown".
 */
export async function samplePinBucket(
  blob: Blob,
  lon: number,
  lat: number,
): Promise<number | null | "unknown"> {
  if (typeof createImageBitmap !== "function") {
    return "unknown";
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    return "unknown";
  }

  // Read the size before close(): a closed ImageBitmap reports 0×0.
  const { width, height } = bitmap;
  const pixel = radarPixelForLonLat(lon, lat, width, height, RADAR_NL_BBOX);
  if (!pixel) {
    bitmap.close();
    return null;
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    bitmap.close();
    return "unknown";
  }

  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();

  const x0 = Math.max(0, pixel.x - 1);
  const y0 = Math.max(0, pixel.y - 1);
  const x1 = Math.min(width - 1, pixel.x + 1);
  const y1 = Math.min(height - 1, pixel.y + 1);
  const { data } = ctx.getImageData(x0, y0, x1 - x0 + 1, y1 - y0 + 1);

  let highest: number | null = null;
  let sawUnknown = false;
  for (let i = 0; i < data.length; i += 4) {
    const bucket = classifyRadarPixel(data[i], data[i + 1], data[i + 2], data[i + 3]);
    if (bucket === null) {
      continue;
    }
    if (bucket === "unknown") {
      sawUnknown = true;
      continue;
    }
    if (highest === null || bucket > highest) {
      highest = bucket;
    }
  }
  if (highest !== null) {
    return highest;
  }
  return sawUnknown ? "unknown" : null;
}
