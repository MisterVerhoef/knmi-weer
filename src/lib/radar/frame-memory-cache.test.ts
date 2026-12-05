import { describe, expect, it } from "vitest";

import { createFrameMemoryCache } from "./frame-memory-cache";

function png(byte: number): ArrayBuffer {
  return new Uint8Array([137, 80, 78, 71, byte]).buffer;
}

describe("createFrameMemoryCache", () => {
  it("read() geeft de exacte key terug als die bestaat", () => {
    const cache = createFrameMemoryCache();
    cache.store("a", png(1), "image/png");
    cache.store("b", png(2), "image/png");
    const hit = cache.read("b");
    expect(hit?.cacheKey).toBe("b");
    expect(new Uint8Array(hit!.body)[4]).toBe(2);
    expect(hit?.contentType).toBe("image/png");
  });

  it("read() geeft null voor een missende key", () => {
    const cache = createFrameMemoryCache();
    cache.store("a", png(1), "image/png");
    expect(cache.read("missing")).toBeNull();
  });

  it("readLastGood geeft de exacte key terug als die bestaat", () => {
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

  it("evict de oudste entry (LRU) als het maximum is bereikt", () => {
    const cache = createFrameMemoryCache(60_000, 3);
    cache.store("a", png(1), "image/png");
    cache.store("b", png(2), "image/png");
    cache.store("c", png(3), "image/png");
    cache.store("d", png(4), "image/png");
    expect(cache.read("a")).toBeNull();
    expect(cache.read("b")?.cacheKey).toBe("b");
    expect(cache.read("c")?.cacheKey).toBe("c");
    expect(cache.read("d")?.cacheKey).toBe("d");
    // De geëvicte key valt ook niet meer terug als last-good.
    expect(cache.readLastGood("a")?.cacheKey).toBe("d");
  });

  it("her-saven van een bestaande key telt als recentste en evict niets", () => {
    const cache = createFrameMemoryCache(60_000, 2);
    cache.store("a", png(1), "image/png");
    cache.store("b", png(2), "image/png");
    cache.store("a", png(5), "image/png"); // ververs a
    cache.store("c", png(3), "image/png"); // evict b (oudste)
    expect(cache.read("a")?.cacheKey).toBe("a");
    expect(new Uint8Array(cache.read("a")!.body)[4]).toBe(5);
    expect(cache.read("b")).toBeNull();
    expect(cache.read("c")?.cacheKey).toBe("c");
  });
});
