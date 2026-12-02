import type { ENSEMBLE_MODEL } from "./constants";

export type EnsembleDaySpread = {
  date: string;
  /** 10th percentile of members' daily minimum temperature (°C). */
  temperatureLow: number;
  /** 90th percentile of members' daily maximum temperature (°C). */
  temperatureHigh: number;
  /** Share of members with at least 0.1 mm precipitation, 0–100. */
  precipitationChance: number;
  /** 10th percentile of members' daily precipitation sum (mm). */
  precipitationLow: number;
  /** 90th percentile of members' daily precipitation sum (mm). */
  precipitationHigh: number;
};

export type EnsembleSource = {
  provider: "open-meteo";
  model: typeof ENSEMBLE_MODEL;
  retrievedAt: string;
};

export type EnsembleSpreadOk = {
  status: "ok";
  days: EnsembleDaySpread[];
  source: EnsembleSource;
};

export type EnsembleSpreadUnavailable = {
  status: "unavailable";
};

export type EnsembleSpreadResponse = EnsembleSpreadOk | EnsembleSpreadUnavailable;

/** Raw Open-Meteo ensemble daily payload (control + `_memberNN` series). */
export type OpenMeteoEnsemblePayload = {
  latitude?: number;
  longitude?: number;
  daily?: {
    time?: string[];
    [key: string]: (number | null)[] | string[] | undefined;
  };
};
