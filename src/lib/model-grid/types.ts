export type ModelGridPoint = {
  /** Stable id, e.g. "52.30_4.80". */
  id: string;
  latitude: number;
  longitude: number;
  /** temperature_2m (°C) per entry in `times`; null when the model has no value. */
  values: (number | null)[];
  /** WMO weather_code per entry in `times` (absent in older cache entries). */
  weatherCodes?: (number | null)[];
  /** Open-Meteo is_day per entry in `times`: 1 day, 0 night. */
  isDay?: (number | null)[];
};

export type ModelGridResponse = {
  variable: "temperature_2m";
  unit: "°C";
  /** Hourly valid times (ISO, UTC). */
  times: string[];
  points: ModelGridPoint[];
  source: {
    provider: "open-meteo";
    model: string;
    retrievedAt: string;
  };
};

export type ModelGridErrorCode = "upstream_error" | "rate_limited";

export type ModelGridErrorBody = {
  error: { code: ModelGridErrorCode; message: string };
};

/** One grid point resolved to a single hour, ready for the map. */
export type ModelGridValue = {
  id: string;
  latitude: number;
  longitude: number;
  temperatureC: number;
  /** WMO weather code for that hour, null when the model has none. */
  weatherCode: number | null;
  /** Daylight at that point and hour (null: unknown, checked via sun elevation). */
  isDay: boolean | null;
};
