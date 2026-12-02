import { formatIntegerNl, formatOneDecimalNl } from "@/lib/weather/format";

import { PRECIPITATION_CHANCE_THRESHOLD_MM } from "./constants";
import type { EnsembleDaySpread } from "./types";

export const ENSEMBLE_SPREAD_LABEL_NL =
  "De grijze spreiding laat zien hoe warmer, kouder, natter of droger het ook kan worden. Die komt uit tientallen varianten van het grovere model.";

export const ENSEMBLE_SOURCE_SUFFIX_NL = "ensemble";

export function formatEnsembleTempSpreadNl(
  low: number,
  high: number,
): string {
  return `${formatIntegerNl(low)} tot ${formatIntegerNl(high)}°`;
}

export function formatEnsemblePrecipSpreadNl(
  chance: number,
  low: number,
  high: number,
): string | null {
  const roundedChance = Math.round(chance);
  if (roundedChance <= 0 && high < PRECIPITATION_CHANCE_THRESHOLD_MM) {
    return null;
  }
  const chanceText = `regen ${formatIntegerNl(roundedChance)} %`;
  if (high < PRECIPITATION_CHANCE_THRESHOLD_MM) {
    return chanceText;
  }
  if (low < PRECIPITATION_CHANCE_THRESHOLD_MM) {
    return `${chanceText} · tot ${formatOneDecimalNl(high)} mm`;
  }
  return `${chanceText} · ${formatOneDecimalNl(low)}–${formatOneDecimalNl(high)} mm`;
}

/** Compact one-line spread for a day row, e.g. "−1 tot 8° · regen 20 % · tot 2,1 mm". */
export function formatEnsembleSpreadLineNl(day: EnsembleDaySpread): string {
  const temp = formatEnsembleTempSpreadNl(day.temperatureLow, day.temperatureHigh);
  const precip = formatEnsemblePrecipSpreadNl(
    day.precipitationChance,
    day.precipitationLow,
    day.precipitationHigh,
  );
  return precip ? `${temp} · ${precip}` : temp;
}
