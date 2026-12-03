import { describe, expect, it } from "vitest";

import { FRAME_HOLD_LAST_MS, FRAME_PLAY_MS } from "@/lib/radar/constants";
import {
  canAutoStart,
  decidePlaybackTick,
  loadedIndicesForTimes,
  MIN_FRAMES_TO_START,
  nextLoadedAfter,
  playbackOrder,
  UNLOADED_FRAME_WAIT_MS,
} from "@/lib/radar/progressive-playback";

describe("playbackOrder", () => {
  it("starts at the shown frame and then walks forward, wrapping to the start", () => {
    expect(playbackOrder(23, 48)).toEqual([
      ...Array.from({ length: 25 }, (_, i) => 23 + i),
      ...Array.from({ length: 23 }, (_, i) => i),
    ]);
  });

  it("returns an empty list for an empty timeline", () => {
    expect(playbackOrder(0, 0)).toEqual([]);
  });
});

describe("nextLoadedAfter", () => {
  it("picks the next loaded frame and wraps past holes", () => {
    expect(nextLoadedAfter(3, new Set([3, 4, 7]), 8)).toBe(4);
    expect(nextLoadedAfter(4, new Set([3, 4, 7]), 8)).toBe(7);
    expect(nextLoadedAfter(7, new Set([3, 4, 7]), 8)).toBe(3);
  });

  it("returns null when nothing else is loaded", () => {
    expect(nextLoadedAfter(2, new Set([2]), 5)).toBeNull();
    expect(nextLoadedAfter(0, new Set(), 5)).toBeNull();
  });
});

describe("loadedIndicesForTimes", () => {
  it("maps loaded timestamps back to timeline indices", () => {
    expect(loadedIndicesForTimes(["a", "b", "c"], new Set(["c", "a"]))).toEqual(
      new Set([0, 2]),
    );
  });
});

describe("canAutoStart", () => {
  const ready = {
    length: 8,
    currentIndex: 3,
    loaded: new Set([3, 4]),
  };

  it("starts when the current frame and one neighbour are ready", () => {
    expect(canAutoStart(ready)).toBe(true);
    expect(MIN_FRAMES_TO_START).toBe(2);
  });

  it("waits until the current frame itself is loaded", () => {
    expect(canAutoStart({ ...ready, loaded: new Set([4, 5]) })).toBe(false);
  });

  it("does not start under reduced motion, a shared view, or a short timeline", () => {
    expect(canAutoStart({ ...ready, prefersReducedMotion: true })).toBe(false);
    expect(canAutoStart({ ...ready, sharedView: true })).toBe(false);
    expect(canAutoStart({ ...ready, length: 1, currentIndex: 0, loaded: new Set([0]) })).toBe(
      false,
    );
  });
});

describe("decidePlaybackTick", () => {
  it("advances to the next frame after the normal dwell when it is loaded", () => {
    expect(
      decidePlaybackTick({ currentIndex: 2, length: 10, loaded: new Set([2, 3]) }),
    ).toEqual({ kind: "advance", delayMs: FRAME_PLAY_MS, nextIndex: 3 });
  });

  it("holds the last frame longer before wrapping to a loaded start", () => {
    expect(
      decidePlaybackTick({ currentIndex: 9, length: 10, loaded: new Set([0, 9]) }),
    ).toEqual({ kind: "advance", delayMs: FRAME_HOLD_LAST_MS, nextIndex: 0 });
  });

  it("dwells on the current frame first when the next one is still loading", () => {
    expect(
      decidePlaybackTick({
        currentIndex: 2,
        length: 10,
        loaded: new Set([2, 5]),
        alreadyWaitedMs: 0,
      }),
    ).toEqual({ kind: "wait", delayMs: FRAME_PLAY_MS });
  });

  it("waits briefly after the dwell, then skips holes without freezing", () => {
    expect(
      decidePlaybackTick({
        currentIndex: 2,
        length: 10,
        loaded: new Set([2, 5]),
        alreadyWaitedMs: FRAME_PLAY_MS,
      }),
    ).toEqual({ kind: "wait", delayMs: UNLOADED_FRAME_WAIT_MS });

    expect(
      decidePlaybackTick({
        currentIndex: 2,
        length: 10,
        loaded: new Set([2, 5]),
        alreadyWaitedMs: FRAME_PLAY_MS + UNLOADED_FRAME_WAIT_MS,
      }),
    ).toEqual({ kind: "advance", delayMs: 0, nextIndex: 5 });
  });

  it("keeps polling when no other frame is loaded yet", () => {
    expect(
      decidePlaybackTick({
        currentIndex: 2,
        length: 10,
        loaded: new Set([2]),
        alreadyWaitedMs: FRAME_PLAY_MS + UNLOADED_FRAME_WAIT_MS,
      }),
    ).toEqual({ kind: "wait", delayMs: UNLOADED_FRAME_WAIT_MS });
  });
});
