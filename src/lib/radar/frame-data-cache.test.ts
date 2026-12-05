import { describe, expect, it } from "vitest";

import { RADAR_FRAME_CACHE_VERSION, RADAR_FRAME_URL_VERSION } from "./frame-data-cache";

describe("radar frame URL version", () => {
  it("exporteert RADAR_FRAME_URL_VERSION als string van de cache-versie", () => {
    // Frames are no longer stored in Next's data cache; the version only tags
    // frame URLs (v= param) so stale immutable browser/CDN copies are skipped.
    expect(RADAR_FRAME_URL_VERSION).toBe(String(RADAR_FRAME_CACHE_VERSION));
    expect(RADAR_FRAME_URL_VERSION).toMatch(/^\d+$/);
  });
});
