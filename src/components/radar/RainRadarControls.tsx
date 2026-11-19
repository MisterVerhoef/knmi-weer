"use client";

import { useEffect, useState } from "react";

import {
  formatRadarFrameAriaValuetext,
  formatRadarFrameClockWithAge,
} from "@/lib/radar/format";
import { formatAmsterdamClock } from "@/lib/weather/format";

type RainRadarControlsProps = {
  times: string[];
  index: number;
  playing: boolean;
  onIndexChange: (index: number) => void;
  onTogglePlay: () => void;
  onStepBack: () => void;
  onStepForward: () => void;
  disabled?: boolean;
  playDisabled?: boolean;
  lagNotice?: string | null;
  anonFootnote?: string | null;
};

function IconPlay() {
  return (
    <svg aria-hidden className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

function IconPause() {
  return (
    <svg aria-hidden className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
      <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
    </svg>
  );
}

const controlButtonClass =
  "focus-ring inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-md border border-[var(--border)] bg-[var(--card)] px-3 text-sm font-medium";

export function RainRadarControls({
  times,
  index,
  playing,
  onIndexChange,
  onTogglePlay,
  onStepBack,
  onStepForward,
  disabled,
  playDisabled,
  lagNotice,
  anonFootnote,
}: RainRadarControlsProps) {
  const [now, setNow] = useState(() => new Date());
  const currentTime = times[index] ?? null;
  const clockWithAge = currentTime
    ? formatRadarFrameClockWithAge(currentTime, now)
    : "—";
  const maxIndex = Math.max(0, times.length - 1);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="flex flex-col gap-3" data-testid="rain-radar-controls">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={controlButtonClass}
          onClick={onStepBack}
          disabled={disabled || index <= 0}
          aria-label="Vorige radarbeeld"
        >
          ◀
        </button>
        <button
          type="button"
          className={`${controlButtonClass} min-w-[7.5rem]`}
          onClick={onTogglePlay}
          disabled={disabled || playDisabled || times.length < 2}
          aria-label={playing ? "Pauzeer animatie" : "Speel animatie af"}
          aria-pressed={playing}
          data-testid="rain-radar-play"
        >
          {playing ? (
            <>
              <IconPause />
              Pauze
            </>
          ) : (
            <>
              <IconPlay />
              Afspelen
            </>
          )}
        </button>
        <button
          type="button"
          className={controlButtonClass}
          onClick={onStepForward}
          disabled={disabled || index >= maxIndex}
          aria-label="Volgende radarbeeld"
        >
          ▶
        </button>
        <time
          className="ml-auto text-sm font-semibold tabular-nums"
          dateTime={currentTime ?? undefined}
          data-testid="rain-radar-clock"
        >
          {clockWithAge}
        </time>
      </div>

      <label className="flex flex-col gap-1 py-2">
        <span className="sr-only">Tijdlijn regenradar</span>
        <input
          type="range"
          className="focus-ring radar-range-input w-full accent-[var(--accent)]"
          min={0}
          max={maxIndex}
          step={1}
          value={index}
          onChange={(event) => onIndexChange(Number(event.target.value))}
          disabled={disabled || times.length === 0}
          aria-valuetext={
            currentTime
              ? formatRadarFrameAriaValuetext(currentTime, index, times.length, now)
              : `Beeld ${index + 1} van ${times.length}`
          }
          aria-label="Tijdlijn regenradar"
          data-testid="rain-radar-slider"
        />
        <div className="flex justify-between text-xs text-[var(--muted)]">
          <span>
            {times[0] ? formatAmsterdamClock(times[0]) : "—"}
          </span>
          <span>
            {times[times.length - 1]
              ? formatAmsterdamClock(times[times.length - 1])
              : "—"}
          </span>
        </div>
      </label>

      {lagNotice ? (
        <p
          className="text-xs text-[var(--stale-fg)]"
          data-testid="rain-radar-lag-notice"
        >
          {lagNotice}
        </p>
      ) : null}

      {anonFootnote ? (
        <p
          className="text-xs text-[var(--muted)]"
          data-testid="rain-radar-anon-hint"
        >
          {anonFootnote}
        </p>
      ) : null}
    </div>
  );
}