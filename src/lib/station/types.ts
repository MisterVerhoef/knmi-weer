export type StationErrorCode =
  | "invalid_params"
  | "out_of_domain"
  | "station_unavailable"
  | "upstream_error"
  | "rate_limited";

export type StationErrorBody = {
  error: {
    code: StationErrorCode;
    message: string;
  };
};

export type KnmiStation = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
};

export type StationObservation = {
  time: string;
  temperatureC?: number;
  humidityPercent?: number;
  pressureHpa?: number;
  windSpeed10mKmh?: number;
  windDirectionDeg?: number;
  windGust10mKmh?: number;
  precipitationLastHourMm?: number;
  precipitationIntensityMmH?: number;
};

export type StationObservationResponse = {
  station: {
    id: string;
    name: string;
    latitude: number;
    longitude: number;
    distanceKm: number;
  };
  observation: StationObservation;
  source: {
    provider: "knmi-edr";
    collection: string;
    retrievedAt: string;
  };
};

export type KnmiLocationsPayload = {
  type?: string;
  features?: KnmiLocationFeature[];
};

export type KnmiLocationFeature = {
  type?: string;
  id?: string;
  geometry?: {
    type?: string;
    coordinates?: number[];
  };
  properties?: {
    name?: string;
    [key: string]: unknown;
  };
};

export type CoverageNdArray = {
  type?: string;
  axisNames?: string[];
  shape?: number[];
  values?: (number | null)[];
};

export type CoverageJson = {
  type?: string;
  /** WIGOS location id, present on coverages returned by the EDR /area query. */
  "eumetnet:locationId"?: string;
  domain?: {
    axes?: {
      t?: { values?: string[] };
      x?: { values?: number[] };
      y?: { values?: number[] };
    };
  };
  ranges?: Record<string, CoverageNdArray | string>;
  coverages?: CoverageJson[];
};

/**
 * Payload of the EDR `/area` query: usually a `CoverageCollection`
 * (`coverages[]`, one per station), but a single `Coverage` is also accepted.
 */
export type CoverageCollectionPayload = CoverageJson;

export type MapStationObservation = StationObservation;

/**
 * Weather picture shown on a map marker. KNMI station data has no weather
 * code, so it comes from the nearest model grid point (HARMONIE via
 * Open-Meteo) for the current hour: `source: "model"`.
 */
export type MarkerCondition = {
  code: number;
  isDay: boolean;
  source: "model";
  /** Model valid time (ISO, UTC) of the hour this condition is for. */
  validTime?: string | null;
};

export type MapStation = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  observation: MapStationObservation;
  /** Client-side enrichment; never part of the /api/stations payload. */
  condition?: MarkerCondition;
};

export type StationsResponse = {
  stations: MapStation[];
  source: {
    provider: "knmi-edr";
    collection: string;
    retrievedAt: string;
    observationTime: string | null;
  };
};