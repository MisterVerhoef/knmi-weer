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
  domain?: {
    axes?: {
      t?: { values?: string[] };
    };
  };
  ranges?: Record<string, CoverageNdArray | string>;
  coverages?: CoverageJson[];
};