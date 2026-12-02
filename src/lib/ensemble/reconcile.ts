import type { DailyForecast } from "@/lib/weather/types";

import type { EnsembleDaySpread } from "./types";

/**
 * Widen an ensemble day band so it always contains the deterministic day row
 * (knmi_seamless) shown next to it. The ensemble is coarser and can disagree
 * with the main forecast; instead of hiding the main value, the displayed
 * P10–P90 bounds are extended to include it.
 */
export function reconcileEnsembleDay(
  spread: EnsembleDaySpread,
  day: DailyForecast,
): EnsembleDaySpread {
  return {
    ...spread,
    temperatureLow: Math.min(spread.temperatureLow, day.temperatureMin),
    temperatureHigh: Math.max(spread.temperatureHigh, day.temperatureMax),
    precipitationLow: Math.min(spread.precipitationLow, day.precipitationSum),
    precipitationHigh: Math.max(spread.precipitationHigh, day.precipitationSum),
  };
}
