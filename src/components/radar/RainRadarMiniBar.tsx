"use client";

import { useEffect, useState } from "react";

import { IconChevronUp } from "@/components/icons/ChromeIcons";
import {
  formatTimelineLabel,
  formatTimelineLabelCompact,
  type RadarTimelineEntry,
} from "@/lib/radar/timeline";

type RainRadarMiniBarProps = {
  entry: RadarTimelineEntry | null;
  playing: boolean;
  playDisabled: boolean;
  lagNotice?: string | null;
  /** Rain headline for the pin («Regen verwacht over …»), truncated after the clock. */
  headline?: string | null;
  onTogglePlay: () => void;
  onExpand: () => void;
  controlsId: string;
};

/** Folded mobile radar bar: play/pause, the shown time and an unfold button. */
export function RainRadarMiniBar({
  entry,
  playing,
  playDisabled,
  lagNotice,
  headline,
  onTogglePlay,
  onExpand,
  controlsId,
}: RainRadarMiniBarProps) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <>
      <button
        type="button"
        className="map-first-chrome-icon-button focus-ring"
        onClick={onTogglePlay}
        disabled={playDisabled}
        aria-label={playing ? "Pauzeer animatie" : "Speel animatie af"}
        aria-pressed={playing}
        data-testid="rain-radar-mini-play"
      >
        <svg aria-hidden className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
          {playing ? <path d="M6 5h4v14H6zm8 0h4v14h-4z" /> : <path d="M8 5v14l11-7z" />}
        </svg>
      </button>
      {/* D6-02: klok en kop elk op eigen regel in een tekstkolom; side-by-side
          past bij 375/390 px niet (klok alleen al ~161px), dus stacken we. */}
      <div className="rain-radar-mini-text">
        <time
          className={`flex-none whitespace-nowrap text-sm font-semibold tabular-nums ${
            entry?.phase === "forecast" ? "radar-timeline-clock--forecast" : ""
          }`}
          dateTime={entry?.time ?? undefined}
          data-testid="rain-radar-mini-clock"
        >
          <span aria-hidden>{entry ? formatTimelineLabelCompact(entry, now) : "—"}</span>
          <span className="sr-only">{entry ? formatTimelineLabel(entry, now) : "—"}</span>
          {lagNotice ? (
            <span className="ml-1.5 text-xs font-medium text-[var(--stale-fg)]">· achter</span>
          ) : null}
        </time>
        {headline ? (
          <span
            className="rain-radar-mini-headline"
            data-testid="rain-radar-mini-headline"
          >
            {headline}
          </span>
        ) : null}
      </div>
      <button
        type="button"
        className="map-first-chrome-icon-button map-first-chrome-icon-button--bottom focus-ring"
        onClick={onExpand}
        aria-label="Radarbalk uitklappen"
        aria-expanded={false}
        aria-controls={controlsId}
        data-testid="rain-radar-bar-toggle"
      >
        <IconChevronUp />
      </button>
    </>
  );
}
