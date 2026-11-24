"use client";

import { useEffect, useId, useState, type CSSProperties, type ReactNode } from "react";

import {
  formatTimelineAriaValuetext,
  formatTimelineLabel,
  formatTimelineLabelCompact,
  timelineSplitPercent,
  type RadarTimelineEntry,
} from "@/lib/radar/timeline";
import { formatAmsterdamClock } from "@/lib/weather/format";

type RainRadarControlsProps = {
  timeline: RadarTimelineEntry[];
  nowIndex: number;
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
  /** Tighter layout in the map-first mobile chrome */
  mapFirst?: boolean;
  /** Extra control at the end of the first row (mobile collapse toggle). */
  trailing?: ReactNode;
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
  timeline,
  nowIndex,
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
  mapFirst,
  trailing,
}: RainRadarControlsProps) {
  const [now, setNow] = useState(() => new Date());
  const [showAnonInfo, setShowAnonInfo] = useState(false);
  const anonInfoId = useId();
  const currentEntry = timeline[index] ?? null;
  const clockLabel = currentEntry ? formatTimelineLabel(currentEntry, now) : "—";
  const clockLabelCompact = currentEntry ? formatTimelineLabelCompact(currentEntry, now) : "—";
  const maxIndex = Math.max(0, timeline.length - 1);
  const hasForecast = nowIndex >= 0 && nowIndex < timeline.length - 1;
  const splitPercent = timelineSplitPercent(nowIndex, timeline.length);
  const splitStyle = {
    "--radar-split": String(splitPercent / 100),
  } as CSSProperties;
  const nowEntry = nowIndex >= 0 ? (timeline[nowIndex] ?? null) : null;

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const playLabel = playing ? "Pauze" : "Afspelen";
  const buttonClass = mapFirst
    ? // Mobile: still a full 44×44 tap target (WCAG 2.5.5), just a lighter fill.
      `${controlButtonClass} max-lg:bg-[var(--background)] max-lg:px-2`
    : controlButtonClass;

  return (
    <div
      className={`radar-timeline-scope flex flex-col ${mapFirst ? "gap-1.5 max-lg:gap-0.5" : "gap-3"}`}
      data-testid="rain-radar-controls"
      data-variant={mapFirst ? "map-first" : "default"}
      data-phase={currentEntry?.phase}
      style={splitStyle}
    >
      <div
        className={`flex items-center gap-2 ${mapFirst ? "max-lg:min-w-0 max-lg:gap-1" : "flex-wrap"}`}
      >
        <button
          type="button"
          className={buttonClass}
          onClick={onStepBack}
          disabled={disabled || index <= 0}
          aria-label="Vorige radarbeeld"
        >
          ◀
        </button>
        <button
          type="button"
          className={`${buttonClass} ${mapFirst ? "" : "min-w-[7.5rem]"}`}
          onClick={onTogglePlay}
          disabled={disabled || playDisabled || timeline.length < 2}
          aria-label={playing ? "Pauzeer animatie" : "Speel animatie af"}
          aria-pressed={playing}
          data-testid="rain-radar-play"
        >
          {playing ? <IconPause /> : <IconPlay />}
          <span className={mapFirst ? "max-lg:sr-only" : undefined}>{playLabel}</span>
        </button>
        <button
          type="button"
          className={buttonClass}
          onClick={onStepForward}
          disabled={disabled || index >= maxIndex}
          aria-label="Volgende radarbeeld"
        >
          ▶
        </button>
        <time
          className={`${
            currentEntry?.phase === "forecast"
              ? "radar-timeline-clock--forecast "
              : ""
          }${
            mapFirst
              ? "ml-auto min-w-0 whitespace-nowrap text-sm font-semibold tabular-nums max-lg:ml-1 max-lg:flex-1"
              : "ml-auto text-sm font-semibold tabular-nums"
          }`}
          dateTime={currentEntry?.time ?? undefined}
          data-testid="rain-radar-clock"
          data-phase={currentEntry?.phase}
        >
          {mapFirst ? (
            <>
              <span className="max-lg:hidden">{clockLabel}</span>
              <span className="lg:hidden" aria-hidden data-testid="rain-radar-clock-compact">
                {clockLabelCompact}
              </span>
              <span className="sr-only lg:hidden">{clockLabel}</span>
            </>
          ) : (
            clockLabel
          )}
        </time>
        {mapFirst && anonFootnote ? (
          <button
            type="button"
            className={`${buttonClass} lg:hidden text-xs`}
            aria-expanded={showAnonInfo}
            aria-controls={anonInfoId}
            aria-label="Toelichting radargegevens"
            data-testid="rain-radar-anon-info"
            onClick={() => setShowAnonInfo((value) => !value)}
          >
            ℹ
          </button>
        ) : null}
        {trailing}
      </div>

      <label className={`flex flex-col gap-1 ${mapFirst ? "py-0.5 max-lg:gap-0 max-lg:py-0" : "py-2"}`}>
        <span className="sr-only">Tijdlijn regenradar</span>
        <div className="radar-timeline-slider">
          <div className="radar-timeline-track" aria-hidden="true" />
          <input
            type="range"
            className={`focus-ring radar-range-input radar-timeline-range ${mapFirst ? "radar-range-input--slim max-lg:h-1" : ""}`}
            min={0}
            max={maxIndex}
            step={1}
            value={index}
            onChange={(event) => onIndexChange(Number(event.target.value))}
            disabled={disabled || timeline.length === 0}
            aria-valuetext={
              currentEntry
                ? formatTimelineAriaValuetext(
                    currentEntry,
                    index,
                    timeline.length,
                    now,
                  )
                : `Beeld ${index + 1} van ${timeline.length}`
            }
            aria-label="Tijdlijn regenradar"
            data-testid="rain-radar-slider"
          />
        </div>
        <div
          className={`radar-timeline-labels ${mapFirst ? "radar-timeline-labels--compact" : ""}`}
        >
          <span
            className="radar-timeline-label"
            data-testid="rain-radar-label-observation"
          >
            waarneming
          </span>
          <span
            className="radar-timeline-now"
            data-testid="rain-radar-now-marker"
            aria-hidden="true"
          >
            <span className="radar-timeline-now-tick" />
            <span className="radar-timeline-now-text">nu</span>
          </span>
          {hasForecast ? (
            <span
              className="radar-timeline-label radar-timeline-label--forecast"
              data-testid="rain-radar-label-forecast"
            >
              verwachting
            </span>
          ) : null}
        </div>
        <div
          className={`radar-timeline-clocks justify-between text-xs text-[var(--muted)] ${mapFirst ? "hidden lg:flex" : "flex"}`}
        >
          <span>{timeline[0] ? formatAmsterdamClock(timeline[0].time) : "—"}</span>
          {hasForecast && nowEntry ? (
            <span className="radar-timeline-clock-now">
              {formatAmsterdamClock(nowEntry.time)}
            </span>
          ) : null}
          <span className="text-right">
            {timeline[timeline.length - 1]
              ? formatAmsterdamClock(timeline[timeline.length - 1].time)
              : "—"}
          </span>
        </div>
      </label>

      {lagNotice ? (
        <p
          className={`text-[var(--stale-fg)] ${mapFirst ? "text-[10px] max-lg:leading-tight" : "text-xs"}`}
          data-testid="rain-radar-lag-notice"
        >
          {lagNotice}
        </p>
      ) : null}

      {anonFootnote ? (
        <>
          <p
            className={`text-xs text-[var(--muted)] ${mapFirst ? "hidden lg:block" : ""}`}
            data-testid="rain-radar-anon-hint"
          >
            {anonFootnote}
          </p>
          {mapFirst && showAnonInfo ? (
            <p
              id={anonInfoId}
              className="text-[10px] text-[var(--muted)] lg:hidden"
              data-testid="rain-radar-anon-hint-mobile"
            >
              {anonFootnote}
            </p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
