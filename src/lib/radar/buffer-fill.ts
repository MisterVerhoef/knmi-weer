/**
 * Buffer-fill mask for the radar timeline track.
 *
 * While frames are still loading, the full-colour track is masked so only
 * loaded frames show their full colour; the still-loading remainder shows a
 * dimmed track underneath (same hue, pending token). Frame i sits at
 * i / (length - 1) percent of the track; its band runs halfway to the
 * neighbouring frames, and the first/last bands extend to 0% / 100%.
 */

/** Percent rounded to 2 decimals so the generated CSS stays clean. */
function roundPercent(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Band (start, end) in percent of the track width for frame `index`.
 * Out-of-range indices are clamped; a single-frame timeline spans 0..100.
 */
export function frameBandPercent(index: number, length: number): [number, number] {
  if (length <= 1) {
    return [0, 100];
  }
  const maxIndex = length - 1;
  const clamped = Math.min(Math.max(index, 0), maxIndex);
  const pos = (clamped / maxIndex) * 100;
  const start =
    clamped === 0 ? 0 : roundPercent((((clamped - 1) / maxIndex) * 100 + pos) / 2);
  const end =
    clamped === maxIndex
      ? 100
      : roundPercent((pos + ((clamped + 1) / maxIndex) * 100) / 2);
  return [start, end];
}

/**
 * CSS mask-image value that reveals only the loaded frames of the
 * full-colour track, as a linear-gradient with hard stops (one band per
 * loaded frame). Returns null when every frame is loaded (or the timeline
 * has at most one frame) — callers then show the track without a mask.
 */
export function loadedBufferMask(
  loaded: ReadonlySet<number>,
  length: number,
): string | null {
  if (length <= 1) {
    return null;
  }
  const loadedInRange = Array.from(loaded)
    .filter((index) => index >= 0 && index < length)
    .sort((a, b) => a - b);
  if (loadedInRange.length >= length) {
    return null;
  }
  const stops: string[] = ["transparent 0%"];
  for (const index of loadedInRange) {
    const [start, end] = frameBandPercent(index, length);
    stops.push(`black ${start}%, black ${end}%, transparent ${end}%`);
  }
  stops.push("transparent 100%");
  return `linear-gradient(to right, ${stops.join(", ")})`;
}
