import { OBSERVATION_LOOKBACK_MS } from "./constants";
import { StationUpstreamError } from "./errors";
import type {
  CoverageJson,
  CoverageNdArray,
  KnmiLocationsPayload,
  KnmiStation,
  StationObservation,
} from "./types";

const MS_TO_KMH = 3.6;

export function parseStationLocations(payload: KnmiLocationsPayload): KnmiStation[] {
  const features = payload.features ?? [];
  const stations: KnmiStation[] = [];

  for (const feature of features) {
    const id = feature.id;
    const coords = feature.geometry?.coordinates;
    const name =
      typeof feature.properties?.name === "string"
        ? feature.properties.name
        : undefined;

    if (!id || !coords || coords.length < 2 || !name) {
      continue;
    }

    const [lon, lat] = coords;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      continue;
    }

    stations.push({
      id: String(id),
      name,
      latitude: lat,
      longitude: lon,
    });
  }

  if (stations.length === 0) {
    throw new StationUpstreamError("upstream_error", 502, "No KNMI stations parsed");
  }

  return stations;
}

function unwrapCoverage(payload: CoverageJson): CoverageJson {
  if (payload.type === "CoverageCollection" && payload.coverages?.length) {
    return payload.coverages[payload.coverages.length - 1];
  }
  return payload;
}

function readLatestIndex(coverage: CoverageJson): {
  timeIndex: number;
  time: string;
} {
  const times = coverage.domain?.axes?.t?.values;
  if (!times?.length) {
    throw new StationUpstreamError("upstream_error", 502, "Missing time axis");
  }

  const timeIndex = times.length - 1;
  const time = times[timeIndex];
  if (!time) {
    throw new StationUpstreamError("upstream_error", 502, "Missing observation time");
  }

  return { timeIndex, time };
}

function readParameterValue(
  ranges: Record<string, CoverageNdArray | string> | undefined,
  key: string,
  timeIndex: number,
): number | undefined {
  const range = ranges?.[key];
  if (!range || typeof range === "string") {
    return undefined;
  }

  const values = range.values;
  if (!values?.length) {
    return undefined;
  }

  const axisNames = range.axisNames ?? ["t"];
  const index = axisNames.length === 1 ? timeIndex : timeIndex;
  const value = values[index];
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return undefined;
  }
  return value;
}

export function parseStationCoverage(payload: CoverageJson): StationObservation {
  const coverage = unwrapCoverage(payload);
  const { timeIndex, time } = readLatestIndex(coverage);
  const ranges = coverage.ranges;

  const temperatureC = readParameterValue(ranges, "ta", timeIndex);
  const humidityPercent = readParameterValue(ranges, "rh", timeIndex);
  const pressureHpa = readParameterValue(ranges, "pp", timeIndex);
  const windMs = readParameterValue(ranges, "ff", timeIndex);
  const windDirectionDeg = readParameterValue(ranges, "dd", timeIndex);
  const gustMs = readParameterValue(ranges, "gff", timeIndex);
  const precipitationLastHourMm = readParameterValue(ranges, "R1H", timeIndex);
  const precipitationIntensityMmH = readParameterValue(ranges, "rg", timeIndex);

  const observation: StationObservation = { time };

  if (temperatureC !== undefined) {
    observation.temperatureC = temperatureC;
  }
  if (humidityPercent !== undefined) {
    observation.humidityPercent = humidityPercent;
  }
  if (pressureHpa !== undefined) {
    observation.pressureHpa = pressureHpa;
  }
  if (windMs !== undefined) {
    observation.windSpeed10mKmh = windMs * MS_TO_KMH;
  }
  if (windDirectionDeg !== undefined) {
    observation.windDirectionDeg = windDirectionDeg;
  }
  if (gustMs !== undefined) {
    observation.windGust10mKmh = gustMs * MS_TO_KMH;
  }
  if (precipitationLastHourMm !== undefined) {
    observation.precipitationLastHourMm = precipitationLastHourMm;
  }
  if (precipitationIntensityMmH !== undefined) {
    observation.precipitationIntensityMmH = precipitationIntensityMmH;
  }

  const hasMeasurement =
    temperatureC !== undefined ||
    humidityPercent !== undefined ||
    pressureHpa !== undefined ||
    windMs !== undefined ||
    precipitationLastHourMm !== undefined ||
    precipitationIntensityMmH !== undefined;

  if (!hasMeasurement) {
    throw new StationUpstreamError(
      "upstream_error",
      502,
      "No usable observation values",
    );
  }

  return observation;
}

export function buildObservationDatetimeRange(now = new Date()): string {
  const end = now;
  const start = new Date(end.getTime() - OBSERVATION_LOOKBACK_MS);
  return `${start.toISOString()}/${end.toISOString()}`;
}