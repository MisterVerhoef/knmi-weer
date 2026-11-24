import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WMS_ANONYMOUS_BASE, WMS_AUTH_BASE } from "./constants";
import {
  classifyWmsHttpStatus,
  fetchRadarFramePng,
  isQuotaExceededBody,
  resolveWmsAuth,
  resolveWmsAuthCandidates,
} from "./wms";

const SECRET = "super-secret-wms-key-do-not-leak";
const EDR_SECRET = "super-secret-edr-key-do-not-leak";

const ORIGINAL_WMS_KEY = process.env.KNMI_WMS_API_KEY;
const ORIGINAL_API_KEY = process.env.KNMI_API_KEY;

function setEnv(name: "KNMI_WMS_API_KEY" | "KNMI_API_KEY", value: string | undefined) {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

describe("resolveWmsAuth", () => {
  afterEach(() => {
    setEnv("KNMI_WMS_API_KEY", ORIGINAL_WMS_KEY);
    setEnv("KNMI_API_KEY", ORIGINAL_API_KEY);
  });

  it("gebruikt KNMI_WMS_API_KEY op het authentieke WMS-endpoint", () => {
    setEnv("KNMI_WMS_API_KEY", SECRET);
    setEnv("KNMI_API_KEY", EDR_SECRET);
    const auth = resolveWmsAuth();
    expect(auth.usingApiKey).toBe(true);
    expect(auth.baseUrl).toBe(WMS_AUTH_BASE);
    expect(auth.headers).toEqual({ Authorization: SECRET });
  });

  it("negeert KNMI_API_KEY (alleen EDR) en valt terug op anonieme WMS", () => {
    setEnv("KNMI_WMS_API_KEY", undefined);
    setEnv("KNMI_API_KEY", EDR_SECRET);
    const auth = resolveWmsAuth();
    expect(auth.usingApiKey).toBe(false);
    expect(auth.baseUrl).toBe(WMS_ANONYMOUS_BASE);
    expect(auth.headers).toEqual({});
    const json = JSON.stringify(auth);
    expect(json).not.toContain(EDR_SECRET);
  });

  it("behandelt een lege of whitespace WMS-sleutel als afwezig", () => {
    setEnv("KNMI_WMS_API_KEY", "   ");
    setEnv("KNMI_API_KEY", EDR_SECRET);
    expect(resolveWmsAuth().usingApiKey).toBe(false);
    expect(resolveWmsAuth().baseUrl).toBe(WMS_ANONYMOUS_BASE);
  });

  it("zet anonieme WMS als enige kandidaat zonder WMS-sleutel", () => {
    setEnv("KNMI_WMS_API_KEY", undefined);
    setEnv("KNMI_API_KEY", EDR_SECRET);
    const candidates = resolveWmsAuthCandidates();
    expect(candidates).toHaveLength(1);
    expect(candidates[0]?.usingApiKey).toBe(false);
    expect(candidates[0]?.baseUrl).toBe(WMS_ANONYMOUS_BASE);
  });

  it("houdt anonieme WMS als fallback naast een WMS-sleutel", () => {
    setEnv("KNMI_WMS_API_KEY", SECRET);
    const candidates = resolveWmsAuthCandidates();
    expect(candidates).toHaveLength(2);
    expect(candidates[0]?.usingApiKey).toBe(true);
    expect(candidates[1]?.usingApiKey).toBe(false);
  });
});

describe("classifyWmsHttpStatus", () => {
  it("mapt 429 naar rate_limited", () => {
    expect(classifyWmsHttpStatus(429)).toEqual({
      code: "rate_limited",
      httpStatus: 429,
    });
  });

  it("mapt 403 met body Quota exceeded naar rate_limited", () => {
    expect(classifyWmsHttpStatus(403, "Quota exceeded")).toEqual({
      code: "rate_limited",
      httpStatus: 429,
    });
  });

  it("herkent Quota exceeded ook in omliggende tekst of andere casing", () => {
    expect(classifyWmsHttpStatus(403, "Error: QUOTA EXCEEDED\n").code).toBe(
      "rate_limited",
    );
  });

  it("mapt andere 403 en 401 naar missing_key, niet naar rate_limited", () => {
    expect(classifyWmsHttpStatus(403, "Forbidden")).toEqual({
      code: "missing_key",
      httpStatus: 503,
    });
    expect(classifyWmsHttpStatus(401, "")).toEqual({
      code: "missing_key",
      httpStatus: 503,
    });
  });

  it("isQuotaExceededBody is alleen waar bij quota-tekst", () => {
    expect(isQuotaExceededBody("Quota exceeded")).toBe(true);
    expect(isQuotaExceededBody("Forbidden")).toBe(false);
  });
});

describe("fetchRadarFramePng WMS errors", () => {
  const params = {
    time: "2026-11-24T10:00:00Z",
    width: 768,
    height: 768,
  };

  beforeEach(() => {
    setEnv("KNMI_WMS_API_KEY", undefined);
    setEnv("KNMI_API_KEY", EDR_SECRET);
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    setEnv("KNMI_WMS_API_KEY", ORIGINAL_WMS_KEY);
    setEnv("KNMI_API_KEY", ORIGINAL_API_KEY);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("gooit rate_limited bij 403 Quota exceeded en raakt alleen anonieme WMS zonder WMS-sleutel", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue(
      new Response("Quota exceeded", { status: 403, statusText: "Forbidden" }),
    );

    await expect(fetchRadarFramePng(params)).rejects.toMatchObject({
      code: "rate_limited",
      httpStatus: 429,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const calledUrl = String(fetchMock.mock.calls[0]?.[0]);
    expect(calledUrl.startsWith(WMS_ANONYMOUS_BASE)).toBe(true);
    expect(calledUrl).not.toContain(EDR_SECRET);
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    const headers = new Headers(init?.headers);
    expect(headers.get("Authorization")).toBeNull();
  });

  it("gooit rate_limited bij 429", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response("Too Many Requests", { status: 429 }));
    await expect(fetchRadarFramePng(params)).rejects.toMatchObject({
      code: "rate_limited",
      httpStatus: 429,
    });
  });

  it("gooit missing_key bij 403 zonder quota-tekst", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response("Forbidden", { status: 403 }));
    await expect(fetchRadarFramePng(params)).rejects.toMatchObject({
      code: "missing_key",
      httpStatus: 503,
    });
  });

  it("gebruikt de WMS-sleutel op het auth-endpoint en lekt die niet in de fout", async () => {
    setEnv("KNMI_WMS_API_KEY", SECRET);
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue(new Response("Quota exceeded", { status: 403 }));

    await expect(fetchRadarFramePng(params)).rejects.toMatchObject({
      code: "rate_limited",
      httpStatus: 429,
    });

    const calledUrl = String(fetchMock.mock.calls[0]?.[0]);
    expect(calledUrl.startsWith(WMS_AUTH_BASE)).toBe(true);
    expect(calledUrl).not.toContain(SECRET);
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    const headers = new Headers(init?.headers);
    expect(headers.get("Authorization")).toBe(SECRET);
    try {
      await fetchRadarFramePng(params);
    } catch (error) {
      expect(String(error)).not.toContain(SECRET);
      expect(JSON.stringify(error)).not.toContain(SECRET);
    }
  });
});
