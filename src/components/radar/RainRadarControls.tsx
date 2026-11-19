"use client";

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
};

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
}: RainRadarControlsProps) {
  const currentTime = times[index] ?? null;
  const clockLabel = currentTime ? formatAmsterdamClock(currentTime) : "—";
  const maxIndex = Math.max(0, times.length - 1);

  return (
    <div className="flex flex-col gap-3" data-testid="rain-radar-controls">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="focus-ring rounded-md border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm font-medium"
          onClick={onStepBack}
          disabled={disabled || index <= 0}
          aria-label="Vorige radarbeeld"
        >
          ◀
        </button>
        <button
          type="button"
          className="focus-ring rounded-md border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm font-medium"
          onClick={onTogglePlay}
          disabled={disabled || playDisabled || times.length < 2}
          aria-label={playing ? "Pauzeer animatie" : "Speel animatie af"}
          aria-pressed={playing}
          data-testid="rain-radar-play"
        >
          {playing ? "Pauze" : "Afspelen"}
        </button>
        <button
          type="button"
          className="focus-ring rounded-md border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm font-medium"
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
          {clockLabel}
        </time>
      </div>

      <label className="flex flex-col gap-1">
        <span className="sr-only">Tijdlijn regenradar</span>
        <input
          type="range"
          className="focus-ring w-full accent-[var(--accent)]"
          min={0}
          max={maxIndex}
          step={1}
          value={index}
          onChange={(event) => onIndexChange(Number(event.target.value))}
          disabled={disabled || times.length === 0}
          aria-valuetext={`${clockLabel}, beeld ${index + 1} van ${times.length}`}
          aria-label="Tijdlijn regenradar"
          data-testid="rain-radar-slider"
        />
        <div className="flex justify-between text-xs text-[var(--muted)]">
          <span>{times[0] ? formatAmsterdamClock(times[0]) : "—"}</span>
          <span>
            {times[times.length - 1]
              ? formatAmsterdamClock(times[times.length - 1])
              : "—"}
          </span>
        </div>
      </label>
    </div>
  );
}