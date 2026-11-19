import type { WeatherConditions } from "./types";

export const FORECAST_HOUR_COUNT = 48;
export const AMSTERDAM_TZ = "Europe/Amsterdam";

export type HourlyDayGroup = {
  dayKey: string;
  dayLabel: string;
  hours: WeatherConditions[];
};

/** Local date key (YYYY-MM-DD) in Europe/Amsterdam for a Date. */
export function amsterdamDateKey(date: Date): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: AMSTERDAM_TZ }).format(
    date,
  );
}

/** Date key from model local ISO time, e.g. 2026-11-19T14:00. */
export function hourLocalDateKey(time: string): string {
  const match = time.match(/^(\d{4}-\d{2}-\d{2})/);
  return match?.[1] ?? time.slice(0, 10);
}

export function formatHourlyClock(time: string): string {
  const match = time.match(/T(\d{2}:\d{2})/);
  if (match) {
    return match[1];
  }
  try {
    return new Intl.DateTimeFormat("nl-NL", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: AMSTERDAM_TZ,
    }).format(new Date(time));
  } catch {
    return "—";
  }
}

/** Vandaag / Morgen / weekday name (long, nl-NL). */
export function daySeparatorLabel(dayKey: string, reference: Date): string {
  const today = amsterdamDateKey(reference);
  if (dayKey === today) {
    return "Vandaag";
  }

  const tomorrow = new Date(reference.getTime() + 24 * 60 * 60 * 1000);
  if (dayKey === amsterdamDateKey(tomorrow)) {
    return "Morgen";
  }

  const midday = new Date(`${dayKey}T12:00:00`);
  return new Intl.DateTimeFormat("nl-NL", {
    weekday: "long",
    timeZone: AMSTERDAM_TZ,
  }).format(midday);
}

export function takeNextHours(
  hourly: WeatherConditions[],
  count: number = FORECAST_HOUR_COUNT,
): WeatherConditions[] {
  return hourly.slice(0, count);
}

/** Chart/table boundary label: Vandaag, Morgen, or short weekday (Za, …). */
export function daySeparatorChartLabel(
  dayKey: string,
  reference: Date,
): string {
  const today = amsterdamDateKey(reference);
  if (dayKey === today) {
    return "Vandaag";
  }

  const tomorrow = new Date(reference.getTime() + 24 * 60 * 60 * 1000);
  if (dayKey === amsterdamDateKey(tomorrow)) {
    return "Morgen";
  }

  const midday = new Date(`${dayKey}T12:00:00`);
  const short = new Intl.DateTimeFormat("nl-NL", {
    weekday: "short",
    timeZone: AMSTERDAM_TZ,
  }).format(midday);
  const trimmed = short.replace(/\.$/u, "").trim();
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export function isThreeHourSlot(time: string): boolean {
  const match = time.match(/T(\d{2}):(\d{2})/);
  if (!match) {
    return true;
  }
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return minute === 0 && hour % 3 === 0;
}

export function filterThreeHourSlots(
  hourly: WeatherConditions[],
): WeatherConditions[] {
  return hourly.filter((h) => isThreeHourSlot(h.time));
}

export function chartSixHourTickIndices(hourly: WeatherConditions[]): number[] {
  return hourly.reduce<number[]>((indices, h, i) => {
    const match = h.time.match(/T(\d{2}):(\d{2})/);
    if (match && Number(match[2]) === 0 && Number(match[1]) % 6 === 0) {
      indices.push(i);
    }
    return indices;
  }, []);
}

export type DayBoundaryMarker = {
  index: number;
  dayKey: string;
  label: string;
};

export function chartDayBoundaryMarkers(
  hourly: WeatherConditions[],
  reference: Date = new Date(),
): DayBoundaryMarker[] {
  const markers: DayBoundaryMarker[] = [];
  for (let i = 1; i < hourly.length; i++) {
    const prevKey = hourLocalDateKey(hourly[i - 1]?.time ?? "");
    const key = hourLocalDateKey(hourly[i]?.time ?? "");
    if (key !== prevKey) {
      markers.push({
        index: i,
        dayKey: key,
        label: daySeparatorChartLabel(key, reference),
      });
    }
  }
  return markers;
}

export function groupHourlyByDay(
  hourly: WeatherConditions[],
  reference: Date = new Date(),
): HourlyDayGroup[] {
  const slice = takeNextHours(hourly);
  const groups = new Map<string, WeatherConditions[]>();

  for (const hour of slice) {
    const key = hourLocalDateKey(hour.time);
    const list = groups.get(key) ?? [];
    list.push(hour);
    groups.set(key, list);
  }

  return [...groups.entries()].map(([dayKey, hours]) => ({
    dayKey,
    dayLabel: daySeparatorLabel(dayKey, reference),
    hours,
  }));
}