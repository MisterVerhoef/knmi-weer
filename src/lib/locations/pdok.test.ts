import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getLocationSuggestions, lookupLocation } from "./pdok";

describe("pdok fetch", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("getLocationSuggestions fetches upstream with cache no-store (CDN caches the route)", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(
        JSON.stringify({
          response: {
            docs: [
              {
                id: "gemeente-0268",
                type: "gemeente",
                weergavenaam: "Amsterdam",
              },
            ],
          },
        }),
        { status: 200 },
      ),
    );

    const results = await getLocationSuggestions("ams");
    expect(results).toHaveLength(1);
    const init = vi.mocked(fetch).mock.calls[0]?.[1] as RequestInit | undefined;
    expect(init?.cache).toBe("no-store");
    expect((init as { next?: unknown } | undefined)?.next).toBeUndefined();
  });

  it("lookupLocation fetches upstream with cache no-store (CDN caches the route)", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(
        JSON.stringify({
          response: {
            docs: [
              {
                id: "woonplaats-0363",
                type: "woonplaats",
                weergavenaam: "Amsterdam",
                centroide_ll: "POINT(4.895 52.370)",
              },
            ],
          },
        }),
        { status: 200 },
      ),
    );

    const location = await lookupLocation("woonplaats-0363");
    expect(location.id).toBe("woonplaats-0363");
    expect(location.latitude).toBeCloseTo(52.37);
    const init = vi.mocked(fetch).mock.calls[0]?.[1] as RequestInit | undefined;
    expect(init?.cache).toBe("no-store");
    expect((init as { next?: unknown } | undefined)?.next).toBeUndefined();
  });
});
