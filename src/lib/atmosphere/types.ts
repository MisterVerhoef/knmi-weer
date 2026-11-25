import type { AtmosphereLevel } from "./constants";

export type AtmospherePointSeries = {
  temperatureC: (number | null)[];
  windSpeedKmh: (number | null)[];
  windDirectionDeg: (number | null)[];
};

export type AtmospherePoint = {
  id: string;
  latitude: number;
  longitude: number;
  /** Values per level, each series aligned with `times`. */
  levels: Record<string, AtmospherePointSeries>;
};

export type AtmosphereLevelInfo = Pick<
  AtmosphereLevel,
  "id" | "kind" | "model" | "resolutionKm" | "heightM" | "shortLabel" | "domainLabel"
> & { pressureHpa?: number };

export type AtmosphereResponse = {
  times: string[];
  levels: AtmosphereLevelInfo[];
  points: AtmospherePoint[];
  source: {
    provider: "open-meteo";
    models: string[];
    retrievedAt: string;
  };
};

export type AtmosphereErrorCode = "upstream_error" | "rate_limited";

export type AtmosphereErrorBody = {
  error: { code: AtmosphereErrorCode; message: string };
};

/** One arrow on the map, already resolved to a level and hour. */
export type AtmosphereSample = {
  id: string;
  latitude: number;
  longitude: number;
  heightM: number;
  /** "100 m" or "850 hPa" — shown as the height row of the arrow tooltip. */
  levelLabel: string;
  temperatureC: number;
  windSpeedKmh: number;
  windDirectionDeg: number;
};
