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