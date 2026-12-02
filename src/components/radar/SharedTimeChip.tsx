"use client";

import { formatSharedMomentLabel } from "@/lib/radar/format";

type SharedTimeChipProps = {
  /** ISO time (UTC) of the shared radar moment currently on screen. */
  time: string;
  /** Jump the radar back to the current ("nu") frame. */
  onJumpToNow: () => void;
};

/**
 * Chip shown while a shared radar moment («t» in the URL) is on screen:
 * «Gedeeld beeld van 19:10» plus a «Naar nu» button that returns to the
 * current frame. Rendered floating just above the radar chrome.
 */
export function SharedTimeChip({ time, onJumpToNow }: SharedTimeChipProps) {
  return (
    <div className="shared-time-chip" role="status" data-testid="shared-time-chip">
      <span className="shared-time-chip__label">
        Gedeeld beeld van {formatSharedMomentLabel(time)}
      </span>
      <button
        type="button"
        className="shared-time-chip__now focus-ring"
        onClick={onJumpToNow}
        data-testid="shared-time-now"
      >
        Naar nu
      </button>
    </div>
  );
}
