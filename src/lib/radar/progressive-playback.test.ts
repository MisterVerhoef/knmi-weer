import { describe, expect, it } from "vitest";

import { FRAME_HOLD_LAST_MS, FRAME_PLAY_MS } from "@/lib/radar/constants";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  canAutoStart,
  decidePlaybackTick,
  initialPlaybackSession,
  loadedIndicesForTimes,
  MIN_FRAMES_TO_START,
  nextLoadedAfter,
  playbackOrder,
  playbackSessionReducer,
  UNLOADED_FRAME_WAIT_MS,
  type PlaybackSession,
  type PlaybackSessionAction,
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

function run(
  actions: PlaybackSessionAction[],
  start: PlaybackSession = initialPlaybackSession,
): PlaybackSession {
  return actions.reduce(playbackSessionReducer, start);
}

const ready = {
  type: "consider-auto-start",
  framesReady: true,
  reducedMotion: false,
  holdForSharedLink: false,
} as const;

/**
 * Auto-start as it behaved at af15ffe (after #32, before #33).
 * Landing on a shared link and «Naar nu» paused, but left autoStartedRef false,
 * so the next consider-auto-start started playback again.
 */
function legacyBefore33(state: PlaybackSession, action: PlaybackSessionAction): PlaybackSession {
  switch (action.type) {
    case "shared-link-landed":
      return { ...state, playing: false, sharedView: true };
    case "jump-to-now":
      return { ...state, playing: false, sharedView: false };
    case "user-seek":
      return { ...state, playing: false };
    case "user-toggle-play":
      if (action.reducedMotion) {
        return state;
      }
      return { ...state, playing: !state.playing };
    case "consider-auto-start":
      if (
        state.userControlled ||
        action.reducedMotion ||
        action.holdForSharedLink ||
        !action.framesReady
      ) {
        return state;
      }
      return { ...state, playing: true, userControlled: true };
    case "shared-view-ended":
      return { ...state, sharedView: false };
    default: {
      const unreachable: never = action;
      return unreachable;
    }
  }
}

/**
 * Auto-start as it behaved at 982d38b (#33, before #34).
 * Shared land and «Naar nu» set the ref. Scrub, step, and play/pause did not,
 * so a control used before the first auto-start was overwritten once frames loaded.
 */
function legacyBefore34(state: PlaybackSession, action: PlaybackSessionAction): PlaybackSession {
  switch (action.type) {
    case "shared-link-landed":
    case "jump-to-now":
      return { playing: false, userControlled: true, sharedView: action.type === "shared-link-landed" };
    case "user-seek":
      return { ...state, playing: false };
    case "user-toggle-play":
      if (action.reducedMotion) {
        return state;
      }
      return { ...state, playing: !state.playing };
    default:
      return legacyBefore33(state, action);
  }
}

describe("playbackSessionReducer", () => {
  const naarNu = [
    { type: "shared-link-landed" },
    { ...ready, holdForSharedLink: true },
    { type: "jump-to-now" },
    ready,
  ] as const;

  it("does not resume after «Naar nu» leaves a shared link (#33)", () => {
    const legacy = naarNu.reduce(legacyBefore33, initialPlaybackSession);
    expect(legacy.playing).toBe(true);
    const next = run([...naarNu]);
    expect(next).toEqual({ playing: false, userControlled: true, sharedView: false });
  });

  it("does not auto-start after a scrub that happened before frames were ready (#34)", () => {
    const actions = [
      { type: "user-seek" },
      { ...ready, framesReady: false },
      ready,
    ] as const;
    const legacy = actions.reduce(legacyBefore34, initialPlaybackSession);
    expect(legacy.playing).toBe(true);
    expect(run([...actions]).playing).toBe(false);
  });

  it("does not auto-start after play/pause that happened before frames were ready (#34)", () => {
    const actions = [
      { type: "user-toggle-play", reducedMotion: false },
      { type: "user-toggle-play", reducedMotion: false },
      ready,
    ] as const;
    const legacy = actions.reduce(legacyBefore34, initialPlaybackSession);
    expect(legacy.playing).toBe(true);
    expect(run([...actions])).toEqual({
      playing: false,
      userControlled: true,
      sharedView: false,
    });
  });

  it("still auto-starts a normal visit once two frames are ready", () => {
    expect(run([{ ...ready, framesReady: false }]).playing).toBe(false);
    expect(run([ready])).toEqual({
      playing: true,
      userControlled: true,
      sharedView: false,
    });
    expect(run([ready, ready]).playing).toBe(true);
  });

  it("does not auto-start under reduced motion, and still can once that is lifted", () => {
    const held = run([{ ...ready, reducedMotion: true }]);
    expect(held.playing).toBe(false);
    expect(held.userControlled).toBe(false);
    expect(run([{ ...ready, reducedMotion: true }, ready]).playing).toBe(true);
  });

  it("keeps auto-start for an expired shared time", () => {
    expect(run([ready]).playing).toBe(true);
  });

  it("pauses on a shared link and stays paused when that view ends on now", () => {
    const landed = run([{ type: "shared-link-landed" }, { ...ready, holdForSharedLink: true }]);
    expect(landed).toEqual({ playing: false, userControlled: true, sharedView: true });
    expect(run([{ type: "shared-link-landed" }, { type: "shared-view-ended" }, ready])).toEqual({
      playing: false,
      userControlled: true,
      sharedView: false,
    });
  });

  it("play under reduced motion counts as user control and does not start", () => {
    expect(run([{ type: "user-toggle-play", reducedMotion: true }, ready])).toEqual({
      playing: false,
      userControlled: true,
      sharedView: false,
    });
  });
});

describe("RainRadarSection uses the playback session", () => {
  const source = readFileSync(
    join(process.cwd(), "src/components/radar/RainRadarSection.tsx"),
    "utf8",
  );

  it("starts and stops playback only through playbackSessionReducer actions", () => {
    expect(source).toContain('type: "consider-auto-start"');
    expect(source).toContain('type: "shared-link-landed"');
    expect(source).toContain('type: "jump-to-now"');
    expect(source).toContain('type: "user-seek"');
    expect(source).toContain('type: "user-toggle-play"');
    expect(source).not.toContain("autoStartedRef");
    expect(source).not.toContain("markUserControlled");
    expect(source).not.toContain("setPlaying");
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
