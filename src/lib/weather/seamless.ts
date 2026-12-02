import { HARMONIE_HORIZON_HOURS } from "./constants";
import type { DailyForecast, WeatherConditions } from "./types";

/**
 * Open-Meteo KNMI Forecast API: HARMONIE AROME "provides forecast for up to
 * 2.5 days. After 2.5 days, Open-Meteo combines forecasts with the ECMWF IFS
 * HRES 9 km model to provide up to 15 days."
 * https://open-meteo.com/en/docs/knmi-api
 *
 * A single knmi_seamless payload is already filled with ECMWF after the
 * cut, so the switch cannot be read from nulls. We use the documented
 * 2.5-day (60-hour) horizon from the current model time.
 */
export const MODEL_SWITCH_LABEL_NL =
  "Vanaf hier: ECMWF-model, grover dan de uren hierboven";

export const FORECAST_SOURCE_LINE_NL = "Open-Meteo · KNMI · ECMWF · ensemble";

/** Add whole hours to a timezone-less local ISO time (YYYY-MM-DDTHH:MM). */
export function addHoursToLocalIso(localIso: string, hours: number): string {
  const match = localIso.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
  if (!match) {
    return localIso;
  }
  // Treat the wall clock as UTC so we add whole hours without a TZ library.
  // Wrong by at most one hour across an Amsterdam DST transition.
  const clock = new Date(`${match[1]}T${match[2]}:${match[3]}:00Z`);
  if (Number.isNaN(clock.getTime())) {
    return localIso;
  }
  clock.setUTCHours(clock.getUTCHours() + hours);
  const y = clock.getUTCFullYear();
  const m = String(clock.getUTCMonth() + 1).padStart(2, "0");
  const d = String(clock.getUTCDate()).padStart(2, "0");
  const hh = String(clock.getUTCHours()).padStart(2, "0");
  const mm = String(clock.getUTCMinutes()).padStart(2, "0");
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

export function modelSwitchAtFromCurrent(currentTime: string): string {
  return addHoursToLocalIso(currentTime, HARMONIE_HORIZON_HOURS);
}

function dateKey(isoOrDate: string): string {
  const match = isoOrDate.match(/^(\d{4}-\d{2}-\d{2})/);
  return match?.[1] ?? isoOrDate.slice(0, 10);
}

function addDaysToDateKey(date: string, days: number): string {
  const clock = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(clock.getTime())) {
    return date;
  }
  clock.setUTCDate(clock.getUTCDate() + days);
  return clock.toISOString().slice(0, 10);
}

/**
 * First calendar day shown as a day row. If the switch falls before noon,
 * that date is mostly ECMWF and becomes a day row. If it falls at noon or
 * later, the remaining HARMONIE hours stay in the hourly table and day
 * rows start the next morning.
 */
export function dailyStartDateFromSwitch(switchAt: string): string {
  const date = dateKey(switchAt);
  const hourMatch = switchAt.match(/T(\d{2})/);
  const hour = hourMatch ? Number(hourMatch[1]) : 0;
  if (hour < 12) {
    return date;
  }
  return addDaysToDateKey(date, 1);
}

export function hourlyBeforeDailyStart(
  hourly: WeatherConditions[],
  dailyStartDate: string,
): WeatherConditions[] {
  return hourly.filter((hour) => dateKey(hour.time) < dailyStartDate);
}

export function dailyFromStart(
  daily: DailyForecast[],
  dailyStartDate: string,
): DailyForecast[] {
  return daily.filter((day) => day.date >= dailyStartDate);
}
