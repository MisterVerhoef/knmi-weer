import { FRAME_HOLD_LAST_MS, FRAME_PLAY_MS } from "@/lib/radar/constants";

/** Start autoplay once the current frame and at least one other are ready. */
export const MIN_FRAMES_TO_START = 2;

/** Parallel background fetches for frames that are not yet on screen. */
export const PLAYBACK_FETCH_CONCURRENCY = 3;

/**
 * After the normal hold on the current frame, wait this long for the next
 * frame before skipping it. The loop must not freeze on a hole.
 */
export const UNLOADED_FRAME_WAIT_MS = 250;

export type PlaybackTick =
  | { kind: "advance"; delayMs: number; nextIndex: number }
  | { kind: "wait"; delayMs: number };

export function playbackOrder(startIndex: number, length: number): number[] {
  if (length <= 0) {
    return [];
  }
  const start = ((startIndex % length) + length) % length;
  return Array.from({ length }, (_, step) => (start + step) % length);
}

export function nextLoadedAfter(
  currentIndex: number,
  loaded: ReadonlySet<number>,
  length: number,
): number | null {
  if (length < 2) {
    return null;
  }
  for (let step = 1; step < length; step += 1) {
    const index = (currentIndex + step) % length;
    if (loaded.has(index)) {
      return index;
    }
  }
  return null;
}

export function loadedIndicesForTimes(
  times: readonly string[],
  loadedTimes: ReadonlySet<string>,
): Set<number> {
  const loaded = new Set<number>();
  times.forEach((time, index) => {
    if (loadedTimes.has(time)) {
      loaded.add(index);
    }
  });
  return loaded;
}

export function canAutoStart(input: {
  length: number;
  currentIndex: number;
  loaded: ReadonlySet<number>;
  minReady?: number;
  prefersReducedMotion?: boolean;
  sharedView?: boolean;
}): boolean {
  if (input.prefersReducedMotion || input.sharedView) {
    return false;
  }
  if (input.length < 2) {
    return false;
  }
  if (!input.loaded.has(input.currentIndex)) {
    return false;
  }
  const minReady = input.minReady ?? MIN_FRAMES_TO_START;
  if (input.loaded.size < minReady) {
    return false;
  }
  return nextLoadedAfter(input.currentIndex, input.loaded, input.length) !== null;
}

export type PlaybackSession = {
  playing: boolean;
  userControlled: boolean;
  sharedView: boolean;
};

export const initialPlaybackSession: PlaybackSession = {
  playing: false,
  userControlled: false,
  sharedView: false,
};

export type PlaybackSessionAction =
  | {
      type: "consider-auto-start";
      framesReady: boolean;
      reducedMotion: boolean;
      /** True while a shared `t` is pending or the shared view is on screen. */
      holdForSharedLink: boolean;
    }
  | { type: "shared-link-landed" }
  | { type: "shared-view-ended" }
  | { type: "user-seek" }
  | { type: "user-toggle-play"; reducedMotion: boolean }
  | { type: "jump-to-now" };

export function playbackSessionReducer(
  state: PlaybackSession,
  action: PlaybackSessionAction,
): PlaybackSession {
  switch (action.type) {
    case "consider-auto-start": {
      if (
        state.userControlled ||
        state.playing ||
        action.reducedMotion ||
        action.holdForSharedLink ||
        !action.framesReady
      ) {
        return state;
      }
      return { ...state, playing: true, userControlled: true };
    }
    case "shared-link-landed":
      return { playing: false, userControlled: true, sharedView: true };
    case "shared-view-ended":
      if (!state.sharedView) {
        return state;
      }
      return { ...state, sharedView: false };
    case "user-seek":
      if (!state.playing && state.userControlled) {
        return state;
      }
      return { ...state, playing: false, userControlled: true };
    case "user-toggle-play": {
      if (action.reducedMotion) {
        if (state.userControlled) {
          return state;
        }
        return { ...state, userControlled: true };
      }
      return { ...state, playing: !state.playing, userControlled: true };
    }
    case "jump-to-now":
      if (!state.playing && state.userControlled && !state.sharedView) {
        return state;
      }
      return { playing: false, userControlled: true, sharedView: false };
    default: {
      const unreachable: never = action;
      return unreachable;
    }
  }
}

export function decidePlaybackTick(input: {
  currentIndex: number;
  length: number;
  loaded: ReadonlySet<number>;
  playMs?: number;
  holdLastMs?: number;
  unloadWaitMs?: number;
  alreadyWaitedMs?: number;
}): PlaybackTick {
  const length = input.length;
  const playMs = input.playMs ?? FRAME_PLAY_MS;
  const holdLastMs = input.holdLastMs ?? FRAME_HOLD_LAST_MS;
  const unloadWaitMs = input.unloadWaitMs ?? UNLOADED_FRAME_WAIT_MS;
  const alreadyWaitedMs = input.alreadyWaitedMs ?? 0;

  if (length < 2) {
    return { kind: "wait", delayMs: playMs };
  }

  const dwellMs = input.currentIndex >= length - 1 ? holdLastMs : playMs;
  const nextPreferred = input.currentIndex >= length - 1 ? 0 : input.currentIndex + 1;

  if (input.loaded.has(nextPreferred)) {
    return { kind: "advance", delayMs: dwellMs, nextIndex: nextPreferred };
  }

  // Keep the current frame on screen for its normal dwell time, then briefly
  // wait for the next one, then skip holes so the loop never freezes.
  if (alreadyWaitedMs < dwellMs) {
    return { kind: "wait", delayMs: dwellMs - alreadyWaitedMs };
  }
  if (alreadyWaitedMs < dwellMs + unloadWaitMs) {
    return { kind: "wait", delayMs: dwellMs + unloadWaitMs - alreadyWaitedMs };
  }

  const skipped = nextLoadedAfter(input.currentIndex, input.loaded, length);
  if (skipped !== null) {
    return { kind: "advance", delayMs: 0, nextIndex: skipped };
  }

  return { kind: "wait", delayMs: unloadWaitMs };
}
