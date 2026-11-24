import { beforeEach, describe, expect, it, vi } from "vitest";

const cache = vi.hoisted(() => ({ impl: null as null | ReturnType<typeof import("@/test-utils/json-data-cache").createJsonDataCache> }));

vi.mock("next/cache", async () => {
  const { createJsonDataCache } = await import("@/test-utils/json-data-cache");
  cache.impl = createJsonDataCache();
  return { unstable_cache: cache.impl.unstable_cache };
});

import {
  decodeFramePayload,
  encodeFramePayload,
  fetchFrameThroughDataCache,
} from "./frame-data-cache";

const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 255, 0, 7]);

function bytes(buffer: ArrayBuffer) {
  return [...new Uint8Array(buffer)];
}

describe("radar frame data cache (JSON round-trip)", () => {
  beforeEach(() => {
    cache.impl?.store.clear();
  });

  it("returns identical PNG bytes on a miss and on every later hit", async () => {
    const fetchFrame = vi.fn(async () => ({ body: PNG.slice().buffer, contentType: "image/png" }));
    const first = await fetchFrameThroughDataCache(["radar-frame-v2", "k1"], fetchFrame, 300);
    const second = await fetchFrameThroughDataCache(["radar-frame-v2", "k1"], fetchFrame, 300);
    const third = await fetchFrameThroughDataCache(["radar-frame-v2", "k1"], fetchFrame, 300);
    expect(fetchFrame).toHaveBeenCalledTimes(1);
    for (const frame of [first, second, third]) {
      expect(bytes(frame.body)).toEqual([...PNG]);
      expect(frame.contentType).toBe("image/png");
    }
  });

  it("documents the v1 bug: a raw ArrayBuffer does not survive JSON", () => {
    expect(JSON.parse(JSON.stringify({ body: PNG.buffer })).body).toEqual({});
  });

  it("encodes to JSON-safe base64 and back", () => {
    const encoded = encodeFramePayload({ body: PNG.slice().buffer, contentType: "image/png" });
    const roundTripped = JSON.parse(JSON.stringify(encoded));
    expect(bytes(decodeFramePayload(roundTripped).body)).toEqual([...PNG]);
  });

  it("refuses a cached entry without image data", () => {
    expect(() => decodeFramePayload({ base64: "", contentType: "image/png" })).toThrow();
  });
});
