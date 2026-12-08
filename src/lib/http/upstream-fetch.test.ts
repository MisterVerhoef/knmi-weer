import { afterEach, describe, expect, it, vi } from "vitest";

import { upstreamFetch } from "./upstream-fetch";

describe("upstreamFetch", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("always bypasses the Next.js Data Cache", async () => {
    const fetchMock = vi.fn<(url: string | URL, init?: RequestInit) => Promise<Response>>(
      async () => new Response("ok"),
    );
    vi.stubGlobal("fetch", fetchMock);

    await upstreamFetch("https://example.test/frame.png", {
      headers: { Authorization: "secret" },
      signal: AbortSignal.timeout(1000),
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    const init = fetchMock.mock.calls[0]?.[1] as (RequestInit & { next?: unknown }) | undefined;
    if (!init) {
      throw new Error("expected fetch init");
    }
    expect(init.cache).toBe("no-store");
    expect(init.next).toBeUndefined();
    expect(new Headers(init.headers).get("Authorization")).toBe("secret");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });
});
