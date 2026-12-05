import { beforeEach, describe, expect, it, vi } from "vitest";

import { observationFrameCache } from "@/lib/radar/frame-memory-cache";

const PNG = [137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4];

vi.mock("@/lib/radar/wms", () => ({
  isTimeInRecentRadarWindow: vi.fn(async () => true),
  fetchRadarFramePng: vi.fn(async () => ({
    body: new Uint8Array(PNG).buffer,
    contentType: "image/png",
  })),
}));

import { fetchRadarFramePng } from "@/lib/radar/wms";
import { GET } from "./route";

describe("GET /api/radar/frame via de in-process geheugen-cache", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    observationFrameCache.clear();
  });

  it("geeft byte-identieke PNG's bij herhaalverzoeken en raakt KNMI maar één keer", async () => {
    // Frames worden niet meer in Next's data cache geschreven; een herhaalverzoek
    // voor hetzelfde frame is een exacte geheugen-hit.
    const url = "http://localhost/api/radar/frame?time=2026-11-19T18:50:00Z&v=3";
    for (let i = 0; i < 3; i++) {
      const response = await GET(new Request(url));
      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toBe("image/png");
      expect(response.headers.get("X-Radar-Stale")).toBeNull();
      expect(response.headers.get("Cache-Control")).toBe(
        "public, max-age=86400, s-maxage=86400, immutable",
      );
      const body = [...new Uint8Array(await response.arrayBuffer())];
      expect(body).toEqual(PNG);
      expect(new TextDecoder().decode(new Uint8Array(body))).not.toContain(
        "[object Object]",
      );
    }
    expect(fetchRadarFramePng).toHaveBeenCalledTimes(1);
  });
});
