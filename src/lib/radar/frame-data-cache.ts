/**
 * Bump when the cached shape changes. Frames used to be stored in Next's data
 * cache (v1 raw ArrayBuffers, v2 base64); they now live only in the in-process
 * memory cache, so this version only tags frame URLs.
 */
export const RADAR_FRAME_CACHE_VERSION = 3;

/** Version param on frame URLs, so broken immutable browser/CDN copies are skipped. */
export const RADAR_FRAME_URL_VERSION = String(RADAR_FRAME_CACHE_VERSION);
