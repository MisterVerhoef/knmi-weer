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
export function windSpeedToBeaufort(kmh: number): number {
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
  return nlNumber.format(Math.round(value));
}

export function formatOneDecimalNl(value: number): string {
  return nlOneDecimal.format(roundToOneDecimal(value));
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

export function formatMeasuredClock(time: string): string {
  const clock = formatUpdatedClock(time);
  return `gemeten ${clock}`;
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