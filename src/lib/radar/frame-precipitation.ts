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