import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "./route";

const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);

function callGet(z: string, x: string, y: string): Promise<Response> {
  return GET(new Request(`http://localhost/api/terrain/dem/${z}/${x}/${y}`), {
    params: Promise.resolve({ z, x, y }),
  }) as Promise<Response>;
}

describe("GET /api/terrain/dem/[z]/[x]/[y]", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(PNG, { status: 200 })),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("geeft 200 PNG met CDN-cache header en fetcht upstream met no-store", async () => {
    const response = await callGet("8", "132", "84");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(response.headers.get("Cache-Control")).toBe(
      "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
    );
    const body = new Uint8Array(await response.arrayBuffer());
    expect([...body]).toEqual([...PNG]);

    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = vi.mocked(fetch).mock.calls[0] as unknown as [
      string,
      RequestInit & { next?: unknown },
    ];
    expect(url).toBe(
      "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/8/132/84.png",
    );
    expect(init.cache).toBe("no-store");
    expect(init.next).toBeUndefined();
  });

  it("geeft 400 bij ongeldige coördinaten zonder upstream-fetch", async () => {
    const response = await callGet("16", "0", "0");
    expect(response.status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("geeft 502 als de upstream niet ok is", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("nope", { status: 404 })),
    );
    const response = await callGet("8", "132", "84");
    expect(response.status).toBe(502);
  });

  it("geeft 502 als de upstream-fetch faalt", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    const response = await callGet("8", "132", "84");
    expect(response.status).toBe(502);
  });
});
