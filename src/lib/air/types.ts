export type EaqiLevel = 1 | 2 | 3 | 4 | 5 | 6;

export type PollenKey = "alder" | "birch" | "grass";
export type PollenLevel = "laag" | "matig" | "hoog";

export type AirPollen = {
  key: PollenKey;
  label: string;
  /** grains/m³ */
  value: number;
  level: PollenLevel;
};

export type AirModel =
  | {
      status: "ok";
      /** Local Amsterdam hour, e.g. 2026-12-03T09:00 */
      time: string;
      eaqi: number | null;
      eaqiLevel: EaqiLevel | null;
      eaqiLabel: string | null;
      /** µg/m³ */
      pm25: number | null;
      pm10: number | null;
      no2: number | null;
      pollen: AirPollen[];
    }
  | { status: "unavailable" };

export type MeasuredValues = {
  pm25?: number;
  pm10?: number;
  no2?: number;
};

export type AirMeasured =
  | {
      status: "ok" | "stale";
      station: { id: string; name: string; distanceKm: number };
      /** ISO timestamp (UTC) of the newest value */
      time: string;
      values: MeasuredValues;
    }
  | { status: "no_station" }
  | { status: "unavailable" };

export type AirResponse = {
  model: AirModel;
  measured: AirMeasured;
  retrievedAt: string;
};

export type AirErrorBody = {
  error: { code: "invalid_params" | "out_of_domain"; message: string };
};
