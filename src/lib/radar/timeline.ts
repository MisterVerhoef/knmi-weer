import { formatAmsterdamClock } from "@/lib/weather/format";

import { forecastLeadMinutes } from "./forecast";
import {
  formatRadarFrameAgeNl,
  formatRadarFrameClockWithAge,
  radarFrameAgeMinutes,
} from "./format";

export type RadarTimelineEntry = {
  /** Valid time of the frame (ISO8601 UTC, Z suffix). */
  time: string;
  phase: "observation" | "forecast";
  /** Forecast lead in minutes; null for observations. */
  leadMinutes: number | null;
  /** Forecast issue (reference) time; null for observations. */
  reference: string | null;
};

export type RadarForecastTimeline = {
  referenceTime: string;
  times: string[];
};

/**
 * Combined observation + forecast timeline for the animation slider.
 * Observation entries come first; forecast entries follow, excluding the
 * +0 step (duplicates the latest observation) and any forecast step whose
 * valid time is not after the latest observation time.
 */
export function buildRadarTimeline(
  observationTimes: string[],
  forecast: RadarForecastTimeline | null,
): RadarTimelineEntry[] {
  const entries: RadarTimelineEntry[] = observationTimes.map((time) => ({
    time,
    phase: "observation",
    leadMinutes: null,
    reference: null,
  }));

  if (forecast) {
    let latestObservationMs = Number.NEGATIVE_INFINITY;
    for (const time of observationTimes) {
      const ms = new Date(time).getTime();
      if (!Number.isNaN(ms) && ms > latestObservationMs) {
        latestObservationMs = ms;
      }
    }

    for (const time of forecast.times) {
      const timeMs = new Date(time).getTime();
      if (Number.isNaN(timeMs)) {
        continue;
      }
      const lead = forecastLeadMinutes(forecast.referenceTime, time);
      if (lead <= 0) {
        continue;
      }
      if (timeMs <= latestObservationMs) {
        continue;
      }
      entries.push({
        time,
        phase: "forecast",
        leadMinutes: lead,
        reference: forecast.referenceTime,
      });
    }
  }

  return entries;
}

/**
 * Index of the timeline entry matching a shared time («t» in the URL);
 * -1 when the moment is not on the timeline (aged out or unknown step).
 */
export function findSharedTimeIndex(
  timeline: RadarTimelineEntry[],
  isoTime: string,
): number {
  const target = Date.parse(isoTime);
  if (Number.isNaN(target)) {
    return -1;
  }
  return timeline.findIndex((entry) => Date.parse(entry.time) === target);
}

/** Index of the last observation entry (-1 when there are none). */
export function nowIndexOf(timeline: RadarTimelineEntry[]): number {
  let index = -1;
  for (let i = 0; i < timeline.length; i += 1) {
    if (timeline[i].phase === "observation") {
      index = i;
    }
  }
  return index;
}

/** Slider label: observations get clock + age, forecasts clock + lead. */
export function formatTimelineLabel(
  entry: RadarTimelineEntry,
  now: Date = new Date(),
): string {
  if (entry.phase === "observation") {
    return formatRadarFrameClockWithAge(entry.time, now);
  }
  return `${formatAmsterdamClock(entry.time)} · +${entry.leadMinutes ?? 0} min (verwachting)`;
}

/**
 * Short clock for the narrow mobile radar bar: "15:40 · 14 min geleden",
 * "15:52 · nu" or "16:05 · +25 min". Observations use the same relative
 * phrase as the desktop label; the full label stays the accessible text.
 */
export function formatTimelineLabelCompact(
  entry: RadarTimelineEntry,
  now: Date = new Date(),
): string {
  const clock = formatAmsterdamClock(entry.time);
  if (entry.phase === "forecast") {
    return `${clock} · +${entry.leadMinutes ?? 0} min`;
  }
  return `${clock} · ${formatRadarFrameAgeNl(entry.time, now)}`;
}

/**
 * Extra-short clock for the narrowest phones (≤375 px): "15:40 · −14 min"
 * (Unicode minus), "15:52 · nu" or "16:05 · +25 min". Only used below 376 px;
 * the accessible text keeps the full «min geleden» wording.
 */
export function formatTimelineLabelCompactShort(
  entry: RadarTimelineEntry,
  now: Date = new Date(),
): string {
  const clock = formatAmsterdamClock(entry.time);
  if (entry.phase === "forecast") {
    return `${clock} · +${entry.leadMinutes ?? 0} min`;
  }
  const ageMinutes = radarFrameAgeMinutes(entry.time, now);
  if (ageMinutes < 5) {
    return `${clock} · nu`;
  }
  return `${clock} · −${ageMinutes} min`;
}

/** Accessible valuetext for the timeline slider. */
export function formatTimelineAriaValuetext(
  entry: RadarTimelineEntry,
  index: number,
  total: number,
  now: Date = new Date(),
): string {
  return `${formatTimelineLabel(entry, now)}, beeld ${index + 1} van ${total}`;
}

/**
 * Split position of the "nu" marker as a percentage of the slider track
 * (0..100). With a single entry (or none) the split sits at the end.
 */
export function timelineSplitPercent(nowIndex: number, total: number): number {
  if (total <= 1) {
    return 100;
  }
  const clamped = Math.min(Math.max(nowIndex, 0), total - 1);
  return (clamped / (total - 1)) * 100;
}

/**
 * Validates an unknown `/api/radar/forecast/times` response body.
 * Returns null for non-JSON shapes, missing/invalid reference or an
 * empty/invalid times array — callers then fall back to observations only.
 */
export function parseForecastTimesPayload(body: unknown): RadarForecastTimeline | null {
  if (typeof body !== "object" || body === null) {
    return null;
  }
  const candidate = body as { referenceTime?: unknown; times?: unknown };
  if (
    typeof candidate.referenceTime !== "string" ||
    Number.isNaN(new Date(candidate.referenceTime).getTime())
  ) {
    return null;
  }
  if (!Array.isArray(candidate.times) || candidate.times.length === 0) {
    return null;
  }
  const times = candidate.times.filter(
    (time): time is string =>
      typeof time === "string" && !Number.isNaN(new Date(time).getTime()),
  );
  if (times.length === 0) {
    return null;
  }
  return { referenceTime: candidate.referenceTime, times };
}
