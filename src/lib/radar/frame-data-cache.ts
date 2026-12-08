/** Bump so browsers and the CDN drop immutable frame copies from an older `v=`. */
export const RADAR_FRAME_CACHE_VERSION = 3;

/** Version param on frame URLs, so broken immutable browser/CDN copies are skipped. */
export const RADAR_FRAME_URL_VERSION = String(RADAR_FRAME_CACHE_VERSION);
