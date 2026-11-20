import { describe, expect, it, vi } from "vitest";

import { isTimeInRecentRadarWindow } from "./wms";

describe("isTimeInRecentRadarWindow", () => {
  it("accepts a recent 5-minute grid time without cached times list", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-19T22:00:00.000Z"));

    await expect(
      isTimeInRecentRadarWindow("2026-11-19T21:50:00Z"),
    ).resolves.toBe(true);

    vi.useRealTimers();
  });

  it("rejects invalid format", async () => {
    await expect(isTimeInRecentRadarWindow("not-a-time")).resolves.toBe(false);
  });

  it("rejects times older than the radar window", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-19T22:00:00.000Z"));

    await expect(
      isTimeInRecentRadarWindow("2026-11-19T12:00:00Z"),
    ).resolves.toBe(false);

    vi.useRealTimers();
  });
});