export type WarningColor = "yellow" | "orange" | "red";
export type WarningType = "warning" | "potentially-dangerous-weather";
export type WarningSeverity = "Moderate" | "Severe" | "Extreme";

export type WarningGeometry = {
  type: "Polygon" | "MultiPolygon";
  coordinates: number[][][] | number[][][][];
};

export type WarningPartView = {
  id: string;
  color: WarningColor;
  severity: WarningSeverity;
  areaDescription: string;
  onset: string;
  expires: string;
  probabilityRange: string | null;
  geometry: WarningGeometry | null;
};

export type WarningView = {
  id: string;
  type: WarningType;
  phenomenon: string;
  phenomenonNl: string;
  onset: string;
  expires: string;
  /** Warning-set `version_dt` from the snapshot; shown as "uitgegeven 15:12". */
  issuedAt: string | null;
  headline: string;
  description: string;
  detailedDescription: string | null;
  impact: string | null;
  instruction: string | null;
  parts: WarningPartView[];
};

export type WarningsStatus = "ok" | "unavailable";

export type WarningsResponse = {
  status: WarningsStatus;
  warnings: WarningView[];
  source: {
    provider: "knmi-public-weather-warnings";
    retrievedAt: string;
    generatedAt: string | null;
  };
};

export type WarningsErrorBody = {
  error: { code: "upstream_error"; message: string };
};
