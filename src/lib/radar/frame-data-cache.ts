import { unstable_cache } from "next/cache";

/**
 * Bump when the cached shape changes. v1 stored raw ArrayBuffers, which Next's
 * data cache JSON-serialises to `{}`: every cache hit then returned the text
 * "[object Object]" as a PNG. v2 stores base64.
 */
export const RADAR_FRAME_CACHE_VERSION = 2;

/** Version param on frame URLs, so broken immutable browser/CDN copies are skipped. */
export const RADAR_FRAME_URL_VERSION = String(RADAR_FRAME_CACHE_VERSION);

export type FramePayload = { body: ArrayBuffer; contentType: string };

/** JSON-safe form of a frame for Next's data cache. */
export type CachedFramePayload = { base64: string; contentType: string };

export function encodeFramePayload(frame: FramePayload): CachedFramePayload {
  return {
    base64: Buffer.from(frame.body).toString("base64"),
    contentType: frame.contentType,
  };
}

export function decodeFramePayload(cached: CachedFramePayload): FramePayload {
  if (typeof cached?.base64 !== "string" || cached.base64.length === 0) {
    throw new Error("Cached radar frame has no image data");
  }
  const bytes = Buffer.from(cached.base64, "base64");
  // Copy into a standalone ArrayBuffer (Buffer may share a pooled one).
  const body = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(body).set(bytes);
  return { body, contentType: cached.contentType };
}

/**
 * Fetches a frame through Next's data cache, stored as base64 so it survives
 * the cache's JSON serialisation byte for byte.
 */
export async function fetchFrameThroughDataCache(
  keyParts: string[],
  fetchFrame: () => Promise<FramePayload>,
  revalidateSeconds: number,
): Promise<FramePayload> {
  const cached = await unstable_cache(
    async () => encodeFramePayload(await fetchFrame()),
    [...keyParts, `v${RADAR_FRAME_CACHE_VERSION}`],
    { revalidate: revalidateSeconds },
  )();
  return decodeFramePayload(cached);
}
