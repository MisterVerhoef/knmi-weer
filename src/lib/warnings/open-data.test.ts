import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({
  unstable_cache: <T extends (...args: unknown[]) => unknown>(fn: T) => fn,
}));

import { OPEN_DATA_API_BASE } from "./constants";
import { getWarningsUncached } from "./open-data";

const snapshot = {
  metadata: { generated_at: "2026-12-01T16:05:00Z", publication_type: "manual" },
  warnings: [
    {
      phenomenon: "Wind",
      onset: "2026-12-01T17:00:00Z",
      expires: "2026-12-01T22:00:00Z",
      texts: { nl: { headline: "Code geel voor windstoten", description: "Zware windstoten." } },
      warning_type: "warning",
      status: "active",
      operational_status: "Actual",
      warning_set_uuid: "set-1",
      version_dt: "2026-12-01T16:00:00Z",
      parts: [
        {
          part_uuid: "part-1",
          severity: "Moderate",
          color: "yellow",
          area: {
            type: "Polygon",
            coordinates: [[[4.6, 52.2], [5.2, 52.2], [5.2, 52.6], [4.6, 52.6], [4.6, 52.2]]],
          },
          area_description: { nl: "Noord-Holland" },
          onset: "2026-12-01T17:00:00Z",
          expires: "2026-12-01T22:00:00Z",
          status: "active",
        },
      ],
    },
  ],
};

describe("getWarningsUncached", () => {
  const originalKey = process.env.KNMI_OPENDATA_API_KEY;

  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
    delete process.env.KNMI_OPENDATA_API_KEY;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalKey === undefined) {
      delete process.env.KNMI_OPENDATA_API_KEY;
    } else {
      process.env.KNMI_OPENDATA_API_KEY = originalKey;
    }
  });

  it("returns unavailable and does not call KNMI when the key is missing", async () => {
    const result = await getWarningsUncached();
    expect(result.status).toBe("unavailable");
    expect(result.warnings).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("lists the latest file, downloads it, and returns Actual warnings", async () => {
    process.env.KNMI_OPENDATA_API_KEY = "test-key-not-real";
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith(`${OPEN_DATA_API_BASE}/`) && url.includes("/files?") ) {
        return new Response(JSON.stringify({ files: [{ filename: "public_warnings_2026-12-01T160500000000Z.json" }] }), {
          status: 200,
        });
      }
      if (url.includes("/files/public_warnings_2026-12-01T160500000000Z.json/url")) {
        return new Response(JSON.stringify({ temporaryDownloadUrl: "https://example.test/snapshot.json" }), {
          status: 200,
        });
      }
      if (url === "https://example.test/snapshot.json") {
        return new Response(JSON.stringify(snapshot), { status: 200 });
      }
      return new Response("nope", { status: 404 });
    });

    const result = await getWarningsUncached();
    expect(result.status).toBe("ok");
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]?.headline).toBe("Code geel voor windstoten");
    expect(result.source.generatedAt).toBe("2026-12-01T16:05:00Z");

    const authCalls = fetchMock.mock.calls.filter(([input]) =>
      String(input).startsWith(`${OPEN_DATA_API_BASE}/`),
    );
    expect(authCalls).toHaveLength(2);
    for (const [, init] of authCalls) {
      expect((init as RequestInit).headers).toEqual({ Authorization: "test-key-not-real" });
    }
    // The presigned download must not carry the API key.
    const downloadInit = fetchMock.mock.calls.find(([input]) =>
      String(input) === "https://example.test/snapshot.json",
    )?.[1] as RequestInit;
    expect(downloadInit.headers).toBeUndefined();
  });

  it("returns unavailable when the upstream list fails, without leaking the key", async () => {
    process.env.KNMI_OPENDATA_API_KEY = "test-key-not-real";
    vi.mocked(fetch).mockResolvedValue(new Response("denied", { status: 401 }));
    const result = await getWarningsUncached();
    expect(result.status).toBe("unavailable");
    expect(result.warnings).toEqual([]);
    expect(JSON.stringify(result)).not.toContain("test-key-not-real");
  });
});
