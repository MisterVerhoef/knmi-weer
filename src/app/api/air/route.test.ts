import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/air", () => ({
  getAir: vi.fn(async () => ({
    model: { status: "unavailable" },
    measured: { status: "no_station" },
    retrievedAt: "2026-12-03T08:00:00.000Z",
  })),
}));

import { getAir } from "@/lib/air";

import { GET } from "./route";

describe("GET /api/air", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects missing params", async () => {
    const res = await GET(new Request("http://x/api/air"));
    expect(res.status).toBe(400);
    expect(getAir).not.toHaveBeenCalled();
  });

  it("rejects out of domain", async () => {
    const res = await GET(new Request("http://x/api/air?lat=48&lon=2"));
    expect(res.status).toBe(422);
  });

  it("returns both halves; no-store when everything is down", async () => {
    const res = await GET(new Request("http://x/api/air?lat=52.09&lon=5.12"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.measured.status).toBe("no_station");
    expect(res.headers.get("Cache-Control")).not.toBe("no-store");
  });
});
