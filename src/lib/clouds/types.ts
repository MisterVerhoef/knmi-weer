import type { CloudBand, CloudBandId } from "./constants";

export type CloudPointSeries = {
  /** Cloud cover 0–100 %, one value per time step, or null when missing. */
  coverPct: (number | null)[];
};

export type CloudPoint = {
  id: string;
  latitude: number;
  longitude: number;
  /** Values per band id (low/mid/high), each series aligned with `times`. */
  bands: Record<CloudBandId, CloudPointSeries>;
};

export type CloudBandInfo = Pick<CloudBand, "id" | "heightM" | "shortLabel" | "longLabel">;

export type CloudsResponse = {
  times: string[];
  bands: CloudBandInfo[];
  points: CloudPoint[];
  source: {
    provider: "open-meteo";
    model: string;
    retrievedAt: string;
  };
};

export type CloudsErrorCode = "upstream_error" | "rate_limited";

export type CloudsErrorBody = {
  error: { code: CloudsErrorCode; message: string };
};

/** One filled cell on the map, already resolved to a band and hour. */
export type CloudSample = {
  id: string;
  latitude: number;
  longitude: number;
  heightM: number;
  bandId: CloudBandId;
  bandLabel: string;
  coverPct: number;
  /** ISO time of the selected model hour, for the tooltip clock. */
  validTime: string;
};
