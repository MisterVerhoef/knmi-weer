import { beforeEach, describe, expect, it, vi } from "vitest";

import { RadarUpstreamError } from "@/lib/radar/errors";
import { forecastFrameCache } from "@/lib/radar/frame-memory-cache";

const SECRET = "super-secret-test-key-456";
process.env.KNMI_API_KEY = SECRET;

function gridIso(date: Date): string {
  const ms = date.getTime();
  const rounded = Math.floor(ms / (5 * 60 * 1000)) * (5 * 60 * 1000);
  return new Date(rounded).toISOString().replace(/\.\d{3}Z$/, "Z");
}

/** Een geldige reference: 10 minuten geleden, op het 5-minutenraster. */
function recentReference(): string {
  return gridIso(new Date(Date.now() - 10 * 60 * 1000));
}

function frameUrl(reference: string, leadMinutes: number): string {
  const time = gridIso(
    new Date(new Date(reference).getTime() + leadMinutes * 60 * 1000),
  );
  return `http://localhost/api/radar/forecast/frame?reference=${encodeURIComponent(reference)}&time=${encodeURIComponent(time)}`;
}

type FrameParams = {
  reference: string;
  time: string;
  width: number;
  height: number;
  layer?: string;
  style?: string;
};

const fetchForecastFramePngMock = vi.fn(async (_params: FrameParams) => ({
  body: new Uint8Array([137, 80, 78, 71]).buffer,
  contentType: "image/png",
}));

vi.mock("@/lib/radar/wms", () => ({
  fetchForecastFramePng: (params: FrameParams) => fetchForecastFramePngMock(params),
}));

import { GET } from "./route";

describe("GET /api/radar/forecast/frame", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    forecastFrameCache.clear();
    fetchForecastFramePngMock.mockImplementation(async () => ({
      body: new Uint8Array([137, 80, 78, 71]).buffer,
      contentType: "image/png",
    }));
  });

  it("zet immutable cache headers en X-Radar-Reference", async () => {
    const reference = recentReference();
    const response = await GET(new Request(frameUrl(reference, 35)));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe(
      "public, max-age=86400, s-maxage=86400, immutable",
    );
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(response.headers.get("X-Radar-Reference")).toBe(reference);
    expect(response.headers.get("X-Radar-Time")).toBe(
      gridIso(new Date(new Date(reference).getTime() + 35 * 60 * 1000)),
    );
    expect(fetchForecastFramePngMock).toHaveBeenCalledTimes(1);
    const call = fetchForecastFramePngMock.mock.calls[0][0];
    expect(call.reference).toBe(reference);
    expect(call.layer).toBe("precipitation_nowcast");
  });

  it("weigert ongeldige params met 400 zonder KNMI te raken", async () => {
    const response = await GET(
      new Request(
        "http://localhost/api/radar/forecast/frame?reference=invalid&time=2026-11-20T10:15:00Z",
      ),
    );
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("invalid_params");
    expect(fetchForecastFramePngMock).not.toHaveBeenCalled();
  });

  it("weigert een lead van meer dan 120 min (k=25) met 400", async () => {
    const reference = recentReference();
    const response = await GET(new Request(frameUrl(reference, 125)));
    expect(response.status).toBe(400);
    expect(fetchForecastFramePngMock).not.toHaveBeenCalled();
  });

  it("weigert te grote afbeeldingen met 400", async () => {
    const reference = recentReference();
    const response = await GET(
      new Request(`${frameUrl(reference, 10)}&width=2000&height=768`),
    );
    expect(response.status).toBe(400);
    expect(fetchForecastFramePngMock).not.toHaveBeenCalled();
  });

  it("geeft 429 JSON bij rate_limited zonder stale frame", async () => {
    const reference = recentReference();
    fetchForecastFramePngMock.mockRejectedValue(
      new RadarUpstreamError("rate_limited", 429),
    );
    const response = await GET(new Request(frameUrl(reference, 40)));
    expect(response.status).toBe(429);
    const body = await response.json();
    expect(body.error.code).toBe("rate_limited");
  });

  it("geeft 503 JSON bij upstream radar_unavailable", async () => {
    const reference = recentReference();
    fetchForecastFramePngMock.mockRejectedValue(
      new RadarUpstreamError("radar_unavailable", 503),
    );
    const response = await GET(new Request(frameUrl(reference, 45)));
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.error.code).toBe("radar_unavailable");
  });

  it("serveert bij een herhaalverzoek voor dezelfde URL het exacte frame uit het geheugen, zonder KNMI opnieuw te raken", async () => {
    const reference = recentReference();
    const url = frameUrl(reference, 50);

    const first = await GET(new Request(url));
    expect(first.status).toBe(200);
    expect(fetchForecastFramePngMock).toHaveBeenCalledTimes(1);

    // Na een 429 is de exacte key een geheugen-hit: 200 zonder X-Radar-Stale
    // en met de immutable long-TTL cache headers; KNMI wordt niet opnieuw geroepen.
    fetchForecastFramePngMock.mockRejectedValue(
      new RadarUpstreamError("rate_limited", 429),
    );
    const second = await GET(new Request(url));
    expect(second.status).toBe(200);
    expect(second.headers.get("X-Radar-Stale")).toBeNull();
    expect(second.headers.get("Cache-Control")).toBe(
      "public, max-age=86400, s-maxage=86400, immutable",
    );
    expect(second.headers.get("X-Radar-Reference")).toBe(reference);
    expect([...new Uint8Array(await second.arrayBuffer())]).toEqual([
      137, 80, 78, 71,
    ]);
    expect(fetchForecastFramePngMock).toHaveBeenCalledTimes(1);
  });

  it("serveert het laatste goede forecast-frame als een andere stap rate-limited is", async () => {
    const reference = recentReference();
    const first = await GET(new Request(frameUrl(reference, 50)));
    expect(first.status).toBe(200);

    fetchForecastFramePngMock.mockRejectedValue(
      new RadarUpstreamError("rate_limited", 429),
    );
    const second = await GET(new Request(frameUrl(reference, 55)));
    expect(second.status).toBe(200);
    expect(second.headers.get("X-Radar-Stale")).toBe("rate_limited");
  });

  it("lekt geen API-sleutel in response of headers", async () => {
    const reference = recentReference();
    const response = await GET(new Request(frameUrl(reference, 55)));
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toContain(SECRET);
    for (const [name, value] of response.headers.entries()) {
      expect(value).not.toContain(SECRET);
      expect(name.toLowerCase()).not.toBe("authorization");
    }
  });
});
