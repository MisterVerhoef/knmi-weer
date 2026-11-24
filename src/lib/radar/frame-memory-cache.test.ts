import { describe, expect, it } from "vitest";

import { createFrameMemoryCache } from "./frame-memory-cache";

function png(byte: number): ArrayBuffer {
  return new Uint8Array([137, 80, 78, 71, byte]).buffer;
}

describe("createFrameMemoryCache", () => {
  it("geeft de exacte key terug als die bestaat", () => {
    const cache = createFrameMemoryCache();
    cache.store("a", png(1), "image/png");
    cache.store("b", png(2), "image/png");
    const exact = cache.readLastGood("b");
    expect(exact?.cacheKey).toBe("b");
    expect(new Uint8Array(exact!.body)[4]).toBe(2);
  });

  it("valt terug op het laatst opgeslagen frame als de gevraagde key ontbreekt", () => {
    const cache = createFrameMemoryCache();
    cache.store("older", png(1), "image/png");
    cache.store("newer", png(9), "image/png");
    const stale = cache.readLastGood("missing");
    expect(stale?.cacheKey).toBe("newer");
    expect(new Uint8Array(stale!.body)[4]).toBe(9);
  });

  it("geeft null als de cache leeg is", () => {
    const cache = createFrameMemoryCache();
    expect(cache.readLastGood("anything")).toBeNull();
  });
});
