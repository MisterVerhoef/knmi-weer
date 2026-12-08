/** Eight-point compass labels (Dutch: Z = zuid, O = oost). */
const COMPASS_8 = [
  "N",
  "NO",
  "O",
  "ZO",
  "Z",
  "ZW",
  "W",
  "NW",
] as const;

/** Beaufort force from wind speed in km/h (WMO convention). */
/** Standard km/u → Beaufort (0–12), on the rounded km/u that the app shows. */
export function windSpeedToBeaufort(kmhRaw: number): number {
  const kmh = Math.round(kmhRaw);
  if (kmh < 1) return 0;
  if (kmh < 6) return 1;
  if (kmh < 12) return 2;
  if (kmh < 20) return 3;
  if (kmh < 29) return 4;
  if (kmh < 39) return 5;
  if (kmh < 50) return 6;
  if (kmh < 62) return 7;
  if (kmh < 75) return 8;
  if (kmh < 89) return 9;
  if (kmh < 103) return 10;
  if (kmh < 118) return 11;
  return 12;
}

export function windDirectionToCompass(degrees: number): string {
  const normalized = ((degrees % 360) + 360) % 360;
  const index = Math.round(normalized / 45) % 8;
  return COMPASS_8[index];
}

/**
 * Bearing (0° = north, clockwise) a drawn wind arrow must point at so it
 * shows where the wind blows TO ("waait naar"). KNMI directions are
 * meteorological "from" bearings, so the arrow is the opposite bearing.
 * One convention for the whole app: station chips, atmosphere field arrows
 * and the card icons all use this. Compass text keeps the "from" meaning.
 */
export function windArrowTowardsDeg(windDirectionFromDeg: number): number {
  return ((windDirectionFromDeg + 180) % 360 + 360) % 360;
}

export function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

export function roundWindSpeedKmh(kmh: number): number {
  return Math.round(kmh);
}

const nlNumber = new Intl.NumberFormat("nl-NL");

const nlOneDecimal = new Intl.NumberFormat("nl-NL", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** Shared nl-NL number display (decimal comma). */
export function formatNumberNl(
  value: number,
  options?: Intl.NumberFormatOptions,
): string {
  if (!options) {
    return nlNumber.format(value);
  }
  return new Intl.NumberFormat("nl-NL", options).format(value);
}

export function formatIntegerNl(value: number): string {
  const rounded = Math.round(value);
  // Math.round(-0.4) is -0, which Intl prints as "-0"; normalize to 0.
  return nlNumber.format(rounded === 0 ? 0 : rounded);
}

export function formatOneDecimalNl(value: number): string {
  const rounded = roundToOneDecimal(value);
  // Same -0 guard as formatIntegerNl, so "-0,0" can never appear.
  return nlOneDecimal.format(rounded === 0 ? 0 : rounded);
}

export function formatMmNl(mm: number): string {
  return `${formatOneDecimalNl(mm)} mm`;
}

export function formatTempIntegerNl(celsius: number): string {
  return `${formatIntegerNl(celsius)}°`;
}

export function formatPercentNl(value: number): string {
  return `${formatIntegerNl(value)} %`;
}

/** KNMI's Dutch wording per Beaufort force. */
const BEAUFORT_NL = [
  "windstil",
  "zwak",
  "zwak",
  "matig",
  "matig",
  "vrij krachtig",
  "krachtig",
  "hard",
  "stormachtig",
  "storm",
  "zware storm",
  "zeer zware storm",
  "orkaan",
] as const;

export function beaufortDescriptionNl(bft: number): string {
  return BEAUFORT_NL[Math.min(12, Math.max(0, Math.round(bft)))];
}

/** Compact wind force, e.g. "Bft 4". */
export function formatBeaufortNl(kmh: number): string {
  return `Bft ${windSpeedToBeaufort(kmh)}`;
}

/** Wind force with description, e.g. "Bft 4 (matig)". */
export function formatBeaufortLongNl(kmh: number): string {
  const bft = windSpeedToBeaufort(kmh);
  return `Bft ${bft} (${beaufortDescriptionNl(bft)})`;
}

/** True when the rounded wind is Beaufort 0 (under 1 km/u). */
export function isWindstil(kmh: number): boolean {
  return windSpeedToBeaufort(kmh) === 0;
}

/**
 * Force label for the UI: «Windstil» at Bft 0, otherwise e.g. "Bft 4 (matig)".
 * No direction or arrow belongs next to Windstil.
 */
export function formatWindForceNl(kmh: number): string {
  return isWindstil(kmh) ? "Windstil" : formatBeaufortLongNl(kmh);
}

/** Short force label: «Windstil» or "Bft 4". */
export function formatWindForceShortNl(kmh: number): string {
  return isWindstil(kmh) ? "Windstil" : formatBeaufortNl(kmh);
}

/** Clock of a model hour, labelled as such, e.g. "model 14:00". */
export function formatModelHourNl(isoTime: string): string {
  return `model ${formatAmsterdamClock(isoTime)}`;
}

export function formatWindKmhNl(kmh: number): string {
  return `${formatIntegerNl(roundWindSpeedKmh(kmh))} km/u`;
}

export function formatDistanceKmNl(km: number): string {
  const rounded = Math.round(km);
  return `${formatIntegerNl(rounded)} km`;
}

export function formatPressureHpaNl(hpa: number): string {
  return `${formatOneDecimalNl(hpa)} hPa`;
}

const amsterdamClock = new Intl.DateTimeFormat("nl-NL", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Europe/Amsterdam",
});

/** Clock time (HH:MM) for an ISO instant, always in Europe/Amsterdam. */
export function formatAmsterdamClock(isoTime: string): string {
  const date = new Date(isoTime);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return amsterdamClock.format(date);
}

export const STATION_STALE_THRESHOLD_MS = 30 * 60 * 1000;

/**
 * Dutch relative age when the observation is older than {@link STATION_STALE_THRESHOLD_MS}.
 */
export function formatObservationAgeNl(
  observationTime: string,
  now: Date = new Date(),
): string | null {
  const observed = new Date(observationTime);
  if (Number.isNaN(observed.getTime())) {
    return null;
  }

  const ageMs = now.getTime() - observed.getTime();
  if (ageMs <= STATION_STALE_THRESHOLD_MS) {
    return null;
  }

  const minutes = Math.max(1, Math.floor(ageMs / 60_000));
  if (minutes < 60) {
    return `${minutes} min geleden`;
  }

  const hours = Math.floor(minutes / 60);
  return hours === 1 ? "1 uur geleden" : `${hours} uur geleden`;
}

export function formatMeasuredClock(isoTime: string): string {
  return `gemeten ${formatAmsterdamClock(isoTime)}`;
}

export function formatMeasuredSubtitle(
  isoTime: string,
  now: Date = new Date(),
): { text: string; isStale: boolean } {
  const clock = formatMeasuredClock(isoTime);
  const age = formatObservationAgeNl(isoTime, now);
  if (!age) {
    return { text: clock, isStale: false };
  }
  return { text: `${clock} · ${age}`, isStale: true };
}

/**
 * Formats model time for display (expects Europe/Amsterdam local ISO fragment).
 */
export function formatUpdatedClock(time: string): string {
  const match = time.match(/T(\d{2}:\d{2})/);
  if (match) {
    return match[1];
  }
  try {
    return new Intl.DateTimeFormat("nl-NL", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Amsterdam",
    }).format(new Date(time));
  } catch {
    return "—";
  }
}

/** Compact Dutch date for a daily forecast row, e.g. "vr 4 dec". */
export function formatForecastDayNl(dateKey: string): string {
  const midday = new Date(`${dateKey}T12:00:00`);
  if (Number.isNaN(midday.getTime())) {
    return dateKey;
  }
  const formatted = new Intl.DateTimeFormat("nl-NL", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Europe/Amsterdam",
  }).format(midday);
  return formatted.replace(/\./g, "");
}

const amsterdamDayMonth = new Intl.DateTimeFormat("nl-NL", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "Europe/Amsterdam",
});

/**
 * Compact Amsterdam date + clock for an ISO instant, e.g. «di 8 dec · 10:45».
 * Used by the mobile weather plate (current time or a shared radar moment).
 */
export function formatAmsterdamDayClockNl(isoTime: string): string {
  const date = new Date(isoTime);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  const day = amsterdamDayMonth.format(date).replace(/\./g, "");
  return `${day} · ${amsterdamClock.format(date)}`;
}
