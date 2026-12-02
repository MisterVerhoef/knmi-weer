import { formatAmsterdamClock } from "@/lib/weather/format";

/** Relative age label for a radar frame instant (Europe/Amsterdam display context). */
export function formatRadarFrameAgeNl(
  frameIsoUtc: string,
  now: Date = new Date(),
): string {
  const observed = new Date(frameIsoUtc);
  if (Number.isNaN(observed.getTime())) {
    return "—";
  }

  const ageMs = Math.max(0, now.getTime() - observed.getTime());
  const ageMinutes = Math.floor(ageMs / 60_000);

  if (ageMinutes < 5) {
    return "nu";
  }

  return `${ageMinutes} min geleden`;
}

export function formatRadarFrameClockWithAge(
  frameIsoUtc: string,
  now: Date = new Date(),
): string {
  return `${formatAmsterdamClock(frameIsoUtc)} · ${formatRadarFrameAgeNl(frameIsoUtc, now)}`;
}

export function formatRadarFrameAriaValuetext(
  frameIsoUtc: string,
  index: number,
  total: number,
  now: Date = new Date(),
): string {
  return `${formatRadarFrameClockWithAge(frameIsoUtc, now)}, beeld ${index + 1} van ${total}`;
}

const amsterdamDayKey = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Amsterdam",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const amsterdamDayMonth = new Intl.DateTimeFormat("nl-NL", {
  timeZone: "Europe/Amsterdam",
  weekday: "short",
  day: "numeric",
  month: "short",
});

/**
 * Clock label for a shared radar moment («19:10», Europe/Amsterdam). The date
 * is only added when the moment falls on another Amsterdam day than now
 * («do 20 nov 19:10»).
 */
export function formatSharedMomentLabel(
  isoTime: string,
  now: Date = new Date(),
): string {
  const date = new Date(isoTime);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  const clock = formatAmsterdamClock(isoTime);
  if (amsterdamDayKey.format(date) === amsterdamDayKey.format(now)) {
    return clock;
  }
  return `${amsterdamDayMonth.format(date)} ${clock}`;
}