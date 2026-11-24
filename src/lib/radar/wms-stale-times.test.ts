import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Regression: after a long idle period Next's data cache served the times
 * list from the previous visit (stale-while-revalidate). Its newest frame was
 * ~160 min old and its oldest frames were rejected by the frame route
 * ("Ongeldige regenradar-aanvraag").
 */
const cacheState = vi.hoisted(() => ({ value: null as unknown }));

vi.mock("next/cache", () => ({
  unstable_cache: () => async () => cacheState.value,
}));

import { getForecastTimes, getRadarTimes, isCachedPayloadStale } from "./wms";

function gridIso(ms: number): string {
  const rounded = Math.floor(ms / (5 * 60 * 1000)) * (5 * 60 * 1000);
  return new Date(rounded).toISOString().replace(/\.\d{3}Z$/, "Z");
}

const now = Date.now();
const liveEnd = gridIso(now - 10 * 60 * 1000);
const liveStart = gridIso(now - 6 * 60 * 60 * 1000);
const capabilities = `<?xml version="1.0"?>
<WMS_Capabilities version="1.1.1"><Capability><Layer><Title>KNMI</Title>
  <Layer><Name>precipitation_real_time</Name>
    <Dimension name="time" units="ISO8601">${liveStart}/${liveEnd}/PT5M</Dimension></Layer>
  <Layer><Name>precipitation_nowcast</Name>
    <Dimension name="time" units="ISO8601">${liveStart}/${gridIso(now + 2 * 3600 * 1000)}/PT5M</Dimension>
    <Dimension name="reference_time" units="ISO8601" default="${liveEnd}" multipleValues="0" nearestValue="0">${liveStart}/${liveEnd}/PT5M</Dimension>
  </Layer>
</Layer></Capability></WMS_Capabilities>`;

const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000).toISOString();

describe("isCachedPayloadStale", () => {
  it("accepts an entry within twice the cache lifetime", () => {
    expect(isCachedPayloadStale(new Date(now - 200_000).toISOString(), 180, now)).toBe(false);
  });
  it("rejects an entry from a previous visit hours ago", () => {
    expect(isCachedPayloadStale(hoursAgo(2.7), 180, now)).toBe(true);
  });
  it("rejects a missing or unreadable timestamp", () => {
    expect(isCachedPayloadStale(undefined, 180, now)).toBe(true);
    expect(isCachedPayloadStale("nonsense", 180, now)).toBe(true);
  });
});

describe("radar times never served from a stale data-cache entry", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(capabilities, { status: 200 })),
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    cacheState.value = null;
  });

  it("refetches live times (no-store) when the cached list is hours old", async () => {
    const staleNewest = gridIso(now - 160 * 60 * 1000);
    cacheState.value = {
      times: [staleNewest],
      defaultTime: staleNewest,
      source: { dataset: "nl_rdr_data_rtcor_5m_1.0", retrievedAt: hoursAgo(2.7) },
    };
    const payload = await getRadarTimes();
    expect(payload.defaultTime).toBe(liveEnd);
    expect(payload.times.length).toBeGreaterThan(1);
    const init = vi.mocked(fetch).mock.calls[0]?.[1] as RequestInit;
    expect(init.cache).toBe("no-store");
  });

  it("serves a fresh cached list without refetching", async () => {
    cacheState.value = {
      times: [liveEnd],
      defaultTime: liveEnd,
      source: { dataset: "x", retrievedAt: new Date(now - 30_000).toISOString() },
    };
    const payload = await getRadarTimes();
    expect(payload.defaultTime).toBe(liveEnd);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("refetches the forecast times too when their cache entry is stale", async () => {
    cacheState.value = {
      referenceTime: gridIso(now - 160 * 60 * 1000),
      times: [],
      source: { dataset: "radar_forecast_2.0a", retrievedAt: hoursAgo(2.7) },
    };
    const payload = await getForecastTimes();
    expect(payload.referenceTime).toBe(liveEnd);
    expect(payload.times[0]).toBe(liveEnd);
  });
});
