import { beforeEach, describe, expect, it, vi } from "vitest";

import { forecastFrameCache } from "@/lib/radar/frame-memory-cache";

const PNG = [137, 80, 78, 71, 13, 10, 26, 10, 9, 8, 7];

vi.mock("@/lib/radar/wms", () => ({
  fetchForecastFramePng: vi.fn(async () => ({
    body: new Uint8Array(PNG).buffer,
    contentType: "image/png",
  })),
}));

import { fetchForecastFramePng } from "@/lib/radar/wms";
import { GET } from "./route";

function gridIso(ms: number): string {
  const rounded = Math.floor(ms / (5 * 60 * 1000)) * (5 * 60 * 1000);
  return new Date(rounded).toISOString().replace(/\.\d{3}Z$/, "Z");
}

describe("GET /api/radar/forecast/frame via de in-process geheugen-cache", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    forecastFrameCache.clear();
  });

  it("geeft byte-identieke PNG's bij herhaalverzoeken en raakt KNMI maar één keer", async () => {
    // Frames worden niet meer in Next's data cache geschreven; een herhaalverzoek
    // voor hetzelfde frame is een exacte geheugen-hit.
    const reference = gridIso(Date.now() - 10 * 60 * 1000);
    const time = gridIso(new Date(reference).getTime() + 30 * 60 * 1000);
    const url = `http://localhost/api/radar/forecast/frame?reference=${encodeURIComponent(reference)}&time=${encodeURIComponent(time)}&v=3`;
    for (let i = 0; i < 3; i++) {
      const response = await GET(new Request(url));
      expect(response.status).toBe(200);
      expect(response.headers.get("X-Radar-Stale")).toBeNull();
      expect(response.headers.get("Cache-Control")).toBe(
        "public, max-age=86400, s-maxage=86400, immutable",
      );
      expect([...new Uint8Array(await response.arrayBuffer())]).toEqual(PNG);
    }
    expect(fetchForecastFramePng).toHaveBeenCalledTimes(1);
  });
});
