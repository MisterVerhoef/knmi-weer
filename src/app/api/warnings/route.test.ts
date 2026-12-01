import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/warnings/open-data", () => ({
  getWarnings: vi.fn(),
}));

import { GET } from "./route";
import { getWarnings } from "@/lib/warnings/open-data";
import type { WarningsResponse } from "@/lib/warnings/types";

const empty: WarningsResponse = {
  status: "ok",
  warnings: [],
  source: {
    provider: "knmi-public-weather-warnings",
    retrievedAt: "2026-12-01T16:00:00.000Z",
    generatedAt: "2026-12-01T16:00:00Z",
  },
};

describe("GET /api/warnings", () => {
  beforeEach(() => {
    vi.mocked(getWarnings).mockReset();
  });

  it("returns the snapshot with cache headers", async () => {
    vi.mocked(getWarnings).mockResolvedValue(empty);
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("s-maxage=450");
    await expect(response.json()).resolves.toEqual(empty);
  });

  it("returns 200 unavailable when the source is missing, not an error", async () => {
    vi.mocked(getWarnings).mockResolvedValue({
      ...empty,
      status: "unavailable",
      source: { ...empty.source, generatedAt: null },
    });
    const response = await GET();
    expect(response.status).toBe(200);
    const body = (await response.json()) as WarningsResponse;
    expect(body.status).toBe("unavailable");
    expect(body.warnings).toEqual([]);
  });
});
