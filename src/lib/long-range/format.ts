import { LONG_RANGE_TIMEZONE } from "./constants";

/** Compact Dutch date for a daily row, e.g. "vr 4 dec". */
export function formatLongRangeDateNl(dateKey: string): string {
  const midday = new Date(`${dateKey}T12:00:00`);
  if (Number.isNaN(midday.getTime())) {
    return dateKey;
  }
  const formatted = new Intl.DateTimeFormat("nl-NL", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: LONG_RANGE_TIMEZONE,
  }).format(midday);
  return formatted.replace(/\./g, "");
}
