import { WEATHER_TIMEZONE } from "@/lib/weather/constants";

import { WARNING_COLOR_LABEL_NL, WARNING_TYPE_LABEL_NL } from "./constants";
import type { WarningColor, WarningType } from "./types";

const datePart = new Intl.DateTimeFormat("nl-NL", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: WEATHER_TIMEZONE,
});

const clockPart = new Intl.DateTimeFormat("nl-NL", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: WEATHER_TIMEZONE,
});

const dayKey = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: WEATHER_TIMEZONE,
});

function cleanDate(iso: string): Date | null {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDayTime(date: Date): string {
  const day = datePart.format(date).replace(/\.$/, "");
  const clock = clockPart.format(date);
  return `${day} ${clock}`;
}

/** Dutch validity range in Europe/Amsterdam, e.g. "di 1 dec 18:00 – wo 2 dec 06:00". */
export function formatWarningPeriodNl(onsetIso: string, expiresIso: string): string {
  const onset = cleanDate(onsetIso);
  const expires = cleanDate(expiresIso);
  if (!onset || !expires) {
    return "Geldigheid onbekend";
  }
  if (dayKey.format(onset) === dayKey.format(expires)) {
    const day = datePart.format(onset).replace(/\.$/, "");
    return `${day} ${clockPart.format(onset)} – ${clockPart.format(expires)}`;
  }
  return `${formatDayTime(onset)} – ${formatDayTime(expires)}`;
}

/** Issue time in Europe/Amsterdam, e.g. "uitgegeven 15:12". */
export function formatWarningIssuedNl(issuedIso: string): string | null {
  const date = cleanDate(issuedIso);
  if (!date) {
    return null;
  }
  return `uitgegeven ${clockPart.format(date)}`;
}

export function warningColorLabelNl(color: WarningColor): string {
  return WARNING_COLOR_LABEL_NL[color];
}

export function warningTypeLabelNl(type: WarningType): string {
  return WARNING_TYPE_LABEL_NL[type];
}
