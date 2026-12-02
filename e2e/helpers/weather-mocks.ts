import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, type Page } from "@playwright/test";

/** Amsterdam calendar day (YYYY-MM-DD) offset from today, so "Vandaag" always matches. */
function amsterdamDayKey(offsetDays: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Amsterdam",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000));
}

const TODAY = amsterdamDayKey(0);
const TOMORROW = amsterdamDayKey(1);

function buildHourly48() {
  const hours = [];
  for (let i = 0; i < 48; i++) {
    const day = i < 24 ? TODAY : TOMORROW;
    const h = i % 24;
    hours.push({
      time: `${day}T${String(h).padStart(2, "0")}:00`,
      temperature2m: 8 + Math.sin(i / 4) * 4 + (i % 5),
      precipitation: i === 14 || i === 32 ? 2.4 : i % 11 === 0 ? 0.8 : 0,
      windSpeed10m: 12 + (i % 6),
      windDirection10m: 200 + (i % 40),
      cloudCover: 40 + (i % 50),
      weatherCode: i === 14 ? 61 : 3,
    });
  }
  return hours;
}

export const mockForecast = {
  location: {
    latitude: 52.37,
    longitude: 4.9,
    timezone: "Europe/Amsterdam",
  },
  current: {
    time: `${TODAY}T14:00`,
    temperature2m: 11.2,
    precipitation: 0.4,
    windSpeed10m: 18.5,
    windDirection10m: 225,
    cloudCover: 72,
    weatherCode: 3,
  },
  hourly: buildHourly48(),
  source: {
    provider: "open-meteo",
    model: "knmi_harmonie_arome_netherlands",
    retrievedAt: "2026-11-19T13:00:00.000Z",
  },
};

const radarTimesTemplate = {
  layer: "precipitation_real_time",
  style: "rainrate-blue-to-purple/shaded",
  bbox: {
    minLon: 0,
    minLat: 48.895305,
    maxLon: 10.856454,
    maxLat: 55.973601,
  },
  intervalMinutes: 5,
  usingApiKey: true,
  source: {
    dataset: "nl_rdr_data_rtcor_5m_1.0",
    retrievedAt: "2026-11-19T18:55:00.000Z",
  },
} as const;

/** Radar frame validation rejects timestamps outside the recent window. */
export function mockRecentRadarTimes() {
  const slotMs = 5 * 60 * 1000;
  const newestMs = Math.floor(Date.now() / slotMs) * slotMs;
  // 24 observation frames: -115 min t/m the latest 5-minute slot.
  const times = Array.from(
    { length: 24 },
    (_, i) => newestMs - (23 - i) * slotMs,
  ).map((ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z"));
  return {
    ...radarTimesTemplate,
    times,
    defaultTime: times[times.length - 1]!,
    source: {
      ...radarTimesTemplate.source,
      retrievedAt: new Date().toISOString(),
    },
  };
}

/** Observation list whose latest frame is ~30 min old (stale radar). */
export function mockStaleRadarTimes() {
  const slotMs = 5 * 60 * 1000;
  const newestMs = Math.floor(Date.now() / slotMs) * slotMs - 30 * 60 * 1000;
  const times = Array.from(
    { length: 24 },
    (_, i) => newestMs - (23 - i) * slotMs,
  ).map((ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z"));
  return {
    ...radarTimesTemplate,
    times,
    defaultTime: times[times.length - 1]!,
    source: {
      ...radarTimesTemplate.source,
      retrievedAt: new Date().toISOString(),
    },
  };
}

/** Builds a /api/radar/forecast/times payload for a given reference time. */
export function buildRadarForecastTimesMock(referenceIso: string) {
  const slotMs = 5 * 60 * 1000;
  const referenceMs = new Date(referenceIso).getTime();
  const reference = new Date(referenceMs).toISOString().replace(/\.\d{3}Z$/, "Z");
  const times = Array.from({ length: 25 }, (_, i) =>
    new Date(referenceMs + i * slotMs).toISOString().replace(/\.\d{3}Z$/, "Z"),
  );
  return {
    referenceTime: reference,
    times,
    layer: "precipitation_nowcast",
    style: "rainrate-blue-to-purple/shaded",
    bbox: radarTimesTemplate.bbox,
    intervalMinutes: 5,
    stepCount: 25,
    usingApiKey: false,
    source: {
      dataset: "radar_forecast_2.0a",
      retrievedAt: new Date().toISOString(),
    },
  };
}

/** Forecast times with reference = latest mocked observation time. */
export function mockRecentForecastTimes() {
  return buildRadarForecastTimesMock(mockRecentRadarTimes().defaultTime);
}

/** Mocks the nowcast endpoints so tests never hit KNMI. */
export async function registerRadarForecastMocks(page: Page) {
  await Promise.all([
    page.route("**/api/radar/forecast/times", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockRecentForecastTimes()),
      });
    }),
    page.route("**/api/radar/forecast/frame?*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "image/png",
        body: precipPng,
      });
    }),
  ]);
}

/** Recent 10-minute slot so the "gemeten" age stays small. */
function recentObservationIso(): string {
  const slotMs = 10 * 60 * 1000;
  return new Date(Math.floor(Date.now() / slotMs) * slotMs - slotMs)
    .toISOString()
    .replace(/\.\d{3}Z$/, "Z");
}

/** A handful of KNMI stations around the Netherlands for /api/stations. */
export function mockStationsResponse() {
  const time = recentObservationIso();
  const station = (
    id: string,
    name: string,
    latitude: number,
    longitude: number,
    observation: Record<string, number>,
  ) => ({ id, name, latitude, longitude, observation: { time, ...observation } });
  return {
    stations: [
      station("0-20000-0-06240", "Amsterdam/Schiphol", 52.318, 4.79, {
        temperatureC: 9.4,
        humidityPercent: 81,
        windSpeed10mKmh: 22.3,
        windDirectionDeg: 230,
        precipitationLastHourMm: 0.2,
      }),
      station("0-20000-0-06260", "De Bilt", 52.101, 5.177, {
        temperatureC: 10.2,
        humidityPercent: 77,
        windSpeed10mKmh: 14.4,
        windDirectionDeg: 210,
        precipitationLastHourMm: 0,
      }),
      station("0-20000-0-06249", "Berkhout", 52.643, 4.979, {
        temperatureC: 8.7,
        windSpeed10mKmh: 5.5,
        windDirectionDeg: 339,
      }),
      station("0-20000-0-06344", "Rotterdam", 51.962, 4.447, {
        temperatureC: 10.8,
        windSpeed10mKmh: 18,
        windDirectionDeg: 200,
      }),
      station("0-20000-0-06280", "Groningen/Eelde", 53.124, 6.585, {
        temperatureC: 7.1,
        windSpeed10mKmh: 12.6,
        windDirectionDeg: 250,
      }),
      // Wind-only station (no temperature): marker shows arrow + Bft.
      station("0-20000-0-06248", "Wijdenes", 52.633, 5.173, {
        windSpeed10mKmh: 15.1,
        // Same southwest wind as the Nu card and the atmosphere field (225°).
        windDirectionDeg: 225,
      }),
      // Dense Randstad cluster so the collision layout has work to do.
      station("0-20000-0-06257", "Wijk aan Zee", 52.506, 4.603, { temperatureC: 9.1 }),
      station("0-20000-0-06225", "IJmuiden", 52.462, 4.555, { temperatureC: 9.3 }),
      station("0-20000-0-06209", "IJmond", 52.465, 4.518, { temperatureC: 9.0 }),
      station("0-20000-0-06215", "Voorschoten", 52.141, 4.437, { temperatureC: 10.1 }),
      station("0-20000-0-06330", "Hoek van Holland", 51.991, 4.122, { temperatureC: 10.5 }),
      station("0-20000-0-06348", "Cabauw", 51.97, 4.926, { temperatureC: 10.0 }),
      station("0-20000-0-06380", "Maastricht", 50.906, 5.762, {
        temperatureC: 11.5,
        windSpeed10mKmh: 9,
        windDirectionDeg: 180,
      }),
    ],
    source: {
      provider: "knmi-edr",
      collection: "10-minute-in-situ-meteorological-observations",
      retrievedAt: new Date().toISOString(),
      observationTime: time,
    },
  };
}

/**
 * Mocks /api/stations. Pass a counter object to count requests, or a status
 * (e.g. 503) to simulate the key not being configured.
 */
export async function registerStationsMock(
  page: Page,
  options: { counter?: { count: number }; status?: number } = {},
) {
  await page.route("**/api/stations", async (route) => {
    if (options.counter) {
      options.counter.count += 1;
    }
    const status = options.status ?? 200;
    await route.fulfill({
      status,
      contentType: "application/json",
      body:
        status === 200
          ? JSON.stringify(mockStationsResponse())
          : JSON.stringify({
              error: {
                code: "station_unavailable",
                message: "KNMI station measurements are not configured.",
              },
            }),
    });
  });
}

/**
 * Coarse model grid (same shape as /api/model-grid) whose hourly times always
 * include "now": 0.3° x 0.2° over the Netherlands, 3 hours from this hour.
 */
/** Cycled far away from Amsterdam so every pictogram still shows up somewhere. */
const MOCK_WEATHER_CODES = [0, 2, 3, 61, 81, 95, 45, 73];

/** Reference point of the "Nu" card (Amsterdam). */
const MOCK_AMSTERDAM = { latitude: 52.37, longitude: 4.9 };

export type MockModelGridOptions = {
  /** Force night: isDay = 0 for every hour (for day/night pictogram tests). */
  forceNight?: boolean;
  /**
   * Weather code per grid point. Default: spatially coherent — the same code as
   * the "Nu" card (mockForecast.current) around Amsterdam, varied only far away.
   */
  weatherCodeFor?: (latitude: number, longitude: number, index: number) => number;
};

/** Hour of an ISO time in Europe/Amsterdam (0–23). */
function amsterdamHourOf(iso: string): number {
  return Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Amsterdam",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(new Date(iso)),
  );
}

/**
 * Mock is_day per hour: realistic for the Netherlands in November — light
 * roughly between 08:00 and 16:00 Europe/Amsterdam, dark otherwise.
 */
function mockIsDay(iso: string): 0 | 1 {
  const hour = amsterdamHourOf(iso);
  return hour >= 8 && hour < 16 ? 1 : 0;
}

/** Rough distance in km (equirectangular, plenty for a mock). */
function approxDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const dLat = (lat2 - lat1) * 111;
  const dLon = (lon2 - lon1) * 111 * Math.cos((lat1 * Math.PI) / 180);
  return Math.hypot(dLat, dLon);
}

export function mockModelGridResponse(options: MockModelGridOptions = {}) {
  const hourMs = 60 * 60 * 1000;
  const firstHour = Math.floor(Date.now() / hourMs) * hourMs;
  const times = [0, 1, 2].map((i) => new Date(firstHour + i * hourMs).toISOString());
  const isDay = options.forceNight ? [0, 0, 0] : times.map((time) => mockIsDay(time));
  const weatherCodeFor =
    options.weatherCodeFor ??
    ((latitude: number, longitude: number, index: number): number => {
      const km = approxDistanceKm(
        latitude,
        longitude,
        MOCK_AMSTERDAM.latitude,
        MOCK_AMSTERDAM.longitude,
      );
      // Around Amsterdam the grid agrees with the "Nu" card (Bewolkt); only far
      // away the codes vary, so the map and the card never contradict.
      return km <= 120
        ? mockForecast.current.weatherCode
        : MOCK_WEATHER_CODES[index % MOCK_WEATHER_CODES.length]!;
    });
  const points = [];
  for (let row = 0; row <= 15; row++) {
    for (let col = 0; col <= 13; col++) {
      const latitude = Math.round((50.7 + row * 0.2) * 100) / 100;
      const longitude = Math.round((3.3 + col * 0.3) * 100) / 100;
      const base = 4 + col * 0.3 - row * 0.2;
      // One code per point for all hours: spatially and temporally coherent.
      const weatherCode = weatherCodeFor(latitude, longitude, row * 100 + col);
      points.push({
        id: `${latitude.toFixed(2)}_${longitude.toFixed(2)}`,
        latitude,
        longitude,
        values: [base, base + 1, base + 2].map((v) => Math.round(v * 10) / 10),
        weatherCodes: [weatherCode, weatherCode, weatherCode],
        isDay,
      });
    }
  }
  return {
    variable: "temperature_2m",
    unit: "°C",
    times,
    points,
    source: {
      provider: "open-meteo",
      model: "knmi_harmonie_arome_netherlands",
      retrievedAt: new Date().toISOString(),
    },
  };
}

export function mockAtmosphereResponse() {
  const hourMs = 60 * 60 * 1000;
  const firstHour = Math.floor(Date.now() / hourMs) * hourMs;
  const times = [0, 1, 2, 3].map((i) => new Date(firstHour + i * hourMs).toISOString());
  const levels = [
    { id: "nl-50m", kind: "height", model: "knmi_harmonie_arome_netherlands", resolutionKm: 2, heightM: 50, shortLabel: "50 m", domainLabel: "NL-model (2 km)" },
    { id: "nl-100m", kind: "height", model: "knmi_harmonie_arome_netherlands", resolutionKm: 2, heightM: 100, shortLabel: "100 m", domainLabel: "NL-model (2 km)" },
    { id: "nl-200m", kind: "height", model: "knmi_harmonie_arome_netherlands", resolutionKm: 2, heightM: 200, shortLabel: "200 m", domainLabel: "NL-model (2 km)" },
    { id: "nl-300m", kind: "height", model: "knmi_harmonie_arome_netherlands", resolutionKm: 2, heightM: 300, shortLabel: "300 m", domainLabel: "NL-model (2 km)" },
    { id: "eu-925hPa", kind: "pressure", model: "knmi_harmonie_arome_europe", resolutionKm: 5.5, heightM: 800, pressureHpa: 925, shortLabel: "925 hPa", domainLabel: "5,5 km-model" },
    { id: "eu-850hPa", kind: "pressure", model: "knmi_harmonie_arome_europe", resolutionKm: 5.5, heightM: 1500, pressureHpa: 850, shortLabel: "850 hPa", domainLabel: "5,5 km-model" },
    { id: "eu-700hPa", kind: "pressure", model: "knmi_harmonie_arome_europe", resolutionKm: 5.5, heightM: 3000, pressureHpa: 700, shortLabel: "700 hPa", domainLabel: "5,5 km-model" },
    { id: "eu-500hPa", kind: "pressure", model: "knmi_harmonie_arome_europe", resolutionKm: 5.5, heightM: 5600, pressureHpa: 500, shortLabel: "500 hPa", domainLabel: "5,5 km-model" },
    { id: "eu-300hPa", kind: "pressure", model: "knmi_harmonie_arome_europe", resolutionKm: 5.5, heightM: 9200, pressureHpa: 300, shortLabel: "300 hPa", domainLabel: "5,5 km-model" },
  ] as const;
  const points = [];
  for (let row = 0; row <= 10; row++) {
    for (let col = 0; col <= 10; col++) {
      const latitude = Math.round((50.7 + row * 0.3) * 100) / 100;
      const longitude = Math.round((3.3 + col * 0.4) * 100) / 100;
      const series: Record<string, { temperatureC: number[]; windSpeedKmh: number[]; windDirectionDeg: number[] }> = {};
      for (const level of levels) {
        const temp = 2 + col * 0.2 - row * 0.3 - level.heightM / 1000;
        series[level.id] = {
          temperatureC: times.map((_, i) => Math.round((temp + i * 0.2) * 10) / 10),
          windSpeedKmh: times.map((_, i) => 18 + (col % 5) + i),
          // One direction everywhere: 225° = from the southwest (ZW), blowing to the northeast.
          windDirectionDeg: times.map(() => 225),
        };
      }
      points.push({
        id: `${latitude.toFixed(2)}_${longitude.toFixed(2)}`,
        latitude,
        longitude,
        levels: series,
      });
    }
  }
  return {
    times,
    levels,
    points,
    source: {
      provider: "open-meteo",
      models: ["knmi_harmonie_arome_netherlands", "knmi_harmonie_arome_europe"],
      retrievedAt: new Date().toISOString(),
    },
  };
}

export async function registerAtmosphereMock(
  page: Page,
  options: { counter?: { count: number }; status?: number } = {},
) {
  await page.route("**/api/atmosphere", async (route) => {
    if (options.counter) {
      options.counter.count += 1;
    }
    const status = options.status ?? 200;
    await route.fulfill({
      status,
      contentType: "application/json",
      body:
        status === 200
          ? JSON.stringify(mockAtmosphereResponse())
          : JSON.stringify({ error: { code: "upstream_error", message: "x" } }),
    });
  });
}

export async function registerModelGridMock(
  page: Page,
  options: { counter?: { count: number }; status?: number; grid?: MockModelGridOptions } = {},
) {
  await page.route("**/api/model-grid", async (route) => {
    if (options.counter) {
      options.counter.count += 1;
    }
    const status = options.status ?? 200;
    await route.fulfill({
      status,
      contentType: "application/json",
      body:
        status === 200
          ? JSON.stringify(mockModelGridResponse(options.grid ?? {}))
          : JSON.stringify({ error: { code: "upstream_error", message: "x" } }),
    });
  });
}

export const radarTimes = mockRecentRadarTimes();

export const precipPng = readFileSync(
  join(process.cwd(), "e2e/fixtures/radar-frame.png"),
);

export const amsterdamSuggestion = {
  id: "wpl-test",
  label: "Amsterdam, Amsterdam, Noord-Holland",
  name: "Amsterdam",
  subtitle: "Woonplaats · Noord-Holland",
  type: "woonplaats",
};


export function mockCloudsResponse() {
  const hourMs = 60 * 60 * 1000;
  const firstHour = Math.floor(Date.now() / hourMs) * hourMs;
  const times = [0, 1, 2, 3].map((i) => new Date(firstHour + i * hourMs).toISOString());
  const bands = [
    { id: "low", heightM: 800, shortLabel: "Laag", longLabel: "Lage bewolking" },
    { id: "mid", heightM: 3000, shortLabel: "Middel", longLabel: "Middelhoge bewolking" },
    { id: "high", heightM: 8000, shortLabel: "Hoog", longLabel: "Hoge bewolking" },
  ] as const;
  const points = [];
  for (let row = 0; row <= 10; row++) {
    for (let col = 0; col <= 10; col++) {
      const latitude = Math.round((50.7 + row * 0.3) * 100) / 100;
      const longitude = Math.round((3.3 + col * 0.4) * 100) / 100;
      points.push({
        id: `${latitude.toFixed(2)}_${longitude.toFixed(2)}`,
        latitude,
        longitude,
        bands: {
          low: { coverPct: times.map((_, i) => 40 + (col % 8) * 5 + i * 2) },
          mid: { coverPct: times.map((_, i) => 20 + (row % 6) * 8 + i) },
          high: { coverPct: times.map((_, i) => 10 + ((row + col) % 5) * 10 + i) },
        },
      });
    }
  }
  return {
    times,
    bands,
    points,
    source: {
      provider: "open-meteo",
      model: "knmi_harmonie_arome_netherlands",
      retrievedAt: new Date().toISOString(),
    },
  };
}

export async function registerCloudsMock(
  page: Page,
  options: { counter?: { count: number }; status?: number } = {},
) {
  await page.route("**/api/clouds", async (route) => {
    if (options.counter) {
      options.counter.count += 1;
    }
    const status = options.status ?? 200;
    await route.fulfill({
      status,
      contentType: "application/json",
      body:
        status === 200
          ? JSON.stringify(mockCloudsResponse())
          : JSON.stringify({ error: { code: "upstream_error", message: "x" } }),
    });
  });
}

export const emptyWarningsResponse = {
  status: "ok" as const,
  warnings: [],
  source: {
    provider: "knmi-public-weather-warnings" as const,
    retrievedAt: new Date().toISOString(),
    generatedAt: "2026-12-01T16:00:00Z",
  },
};

/** An Actual code-yellow wind warning over Noord-Holland, including Amsterdam. */
export function mockActiveWarningsResponse() {
  const onset = "2026-12-01T17:00:00Z";
  const expires = "2026-12-02T05:00:00Z";
  return {
    status: "ok" as const,
    warnings: [
      {
        id: "set-wind-1",
        type: "warning" as const,
        phenomenon: "Wind",
        phenomenonNl: "Windstoten",
        onset,
        expires,
        headline: "Code geel voor windstoten",
        description: "Vanavond en vannacht zware windstoten in het noordwesten.",
        detailedDescription: "In Noord-Holland zijn windstoten tot 90 km/u mogelijk.",
        impact: "Schade aan bomen en voorwerpen mogelijk.",
        instruction: "Zet losse voorwerpen binnen of vast.",
        parts: [
          {
            id: "part-nh-1",
            color: "yellow" as const,
            severity: "Moderate" as const,
            areaDescription: "Noord-Holland",
            onset,
            expires,
            probabilityRange: "60-90",
            // Vereenvoudigde vorm van de provincie Noord-Holland (geen rechthoek):
            // vasteland + Texel als MultiPolygon, [lon, lat], ring gesloten.
            geometry: {
              type: "MultiPolygon" as const,
              coordinates: [
                [
                  [
                    [4.74, 52.97], // Den Helder (kop van Noord-Holland)
                    [4.71, 52.89],
                    [4.67, 52.8],
                    [4.64, 52.66], // Bergen aan Zee
                    [4.62, 52.55], // Egmond aan Zee
                    [4.58, 52.5],
                    [4.56, 52.46], // IJmuiden
                    [4.51, 52.4], // kust richting Zandvoort
                    [4.47, 52.36], // kustgrens met Zuid-Holland
                    [4.6, 52.33], // ten zuiden van Haarlem
                    [4.75, 52.3], // ten zuiden van Hoofddorp
                    [4.88, 52.33],
                    [5.0, 52.35],
                    [5.05, 52.3], // Amstel / Amsterdam-Rijnkanaal
                    [5.1, 52.27],
                    [5.22, 52.15], // ten zuiden van het Gooi (Hilversum valt erin)
                    [5.3, 52.16],
                    [5.33, 52.25], // Gooimeer
                    [5.28, 52.33], // Muiden / westoever IJmeer
                    [5.15, 52.38], // dwars over het IJmeer (Flevoland valt erbuiten)
                    [5.25, 52.45], // westoever Markermeer
                    [5.3, 52.52],
                    [5.22, 52.58],
                    [5.12, 52.66], // Hoorn
                    [5.18, 52.68],
                    [5.33, 52.69], // uitstulping Enkhuizen
                    [5.21, 52.77],
                    [5.1, 52.78], // Medemblik
                    [5.06, 52.86],
                    [5.04, 52.93], // Den Oever
                    [4.95, 52.98],
                    [4.85, 53.0],
                    [4.74, 52.97], // ring sluiten
                  ],
                ],
                [
                  [
                    [4.72, 53.05], // Texel
                    [4.78, 53.0],
                    [4.88, 53.02],
                    [4.94, 53.08],
                    [4.9, 53.15],
                    [4.8, 53.18],
                    [4.72, 53.15],
                    [4.69, 53.1],
                    [4.72, 53.05], // ring sluiten
                  ],
                ],
              ],
            },
          },
        ],
      },
    ],
    source: {
      provider: "knmi-public-weather-warnings" as const,
      retrievedAt: new Date().toISOString(),
      generatedAt: "2026-12-01T16:05:00Z",
    },
  };
}

export const unavailableWarningsResponse = {
  status: "unavailable" as const,
  warnings: [],
  source: {
    provider: "knmi-public-weather-warnings" as const,
    retrievedAt: new Date().toISOString(),
    generatedAt: null,
  },
};


export const unavailableLongRangeResponse = {
  status: "unavailable" as const,
  location: null,
  days: [],
  source: {
    provider: "open-meteo" as const,
    model: "ecmwf_ifs" as const,
    retrievedAt: "2026-12-02T09:00:00.000Z",
  },
};

/** Daily ECMWF rows for days 3–15, starting Friday 4 Dec 2026. */
export function mockActiveLongRangeResponse() {
  const days = [
    { date: "2026-12-04", temperatureMin: 3, temperatureMax: 8, precipitationSum: 2.4, windSpeedMax: 28, windDirectionDominant: 225, weatherCode: 61 },
    { date: "2026-12-05", temperatureMin: 2, temperatureMax: 7, precipitationSum: 0.0, windSpeedMax: 18, windDirectionDominant: 200, weatherCode: 2 },
    { date: "2026-12-06", temperatureMin: 1, temperatureMax: 6, precipitationSum: 0.6, windSpeedMax: 22, windDirectionDominant: 180, weatherCode: 3 },
    { date: "2026-12-07", temperatureMin: 0, temperatureMax: 5, precipitationSum: 4.8, windSpeedMax: 36, windDirectionDominant: 247, weatherCode: 81 },
    { date: "2026-12-08", temperatureMin: -1, temperatureMax: 4, precipitationSum: 0.0, windSpeedMax: 14, windDirectionDominant: 45, weatherCode: 1 },
    { date: "2026-12-09", temperatureMin: 0, temperatureMax: 6, precipitationSum: 1.1, windSpeedMax: 20, windDirectionDominant: 90, weatherCode: 51 },
    { date: "2026-12-10", temperatureMin: 2, temperatureMax: 8, precipitationSum: 0.0, windSpeedMax: 16, windDirectionDominant: 135, weatherCode: 2 },
    { date: "2026-12-11", temperatureMin: 3, temperatureMax: 9, precipitationSum: 3.2, windSpeedMax: 30, windDirectionDominant: 225, weatherCode: 63 },
    { date: "2026-12-12", temperatureMin: 4, temperatureMax: 10, precipitationSum: 0.2, windSpeedMax: 12, windDirectionDominant: 200, weatherCode: 3 },
    { date: "2026-12-13", temperatureMin: 2, temperatureMax: 7, precipitationSum: 0.0, windSpeedMax: 10, windDirectionDominant: 270, weatherCode: 1 },
    { date: "2026-12-14", temperatureMin: 1, temperatureMax: 6, precipitationSum: 5.5, windSpeedMax: 40, windDirectionDominant: 247, weatherCode: 65 },
    { date: "2026-12-15", temperatureMin: 0, temperatureMax: 5, precipitationSum: 0.8, windSpeedMax: 24, windDirectionDominant: 315, weatherCode: 80 },
    { date: "2026-12-16", temperatureMin: -2, temperatureMax: 3, precipitationSum: 0.0, windSpeedMax: 8, windDirectionDominant: 0, weatherCode: 0 },
  ];
  return {
    status: "ok" as const,
    location: {
      latitude: 52.37,
      longitude: 4.9,
      timezone: "Europe/Amsterdam" as const,
    },
    days,
    source: {
      provider: "open-meteo" as const,
      model: "ecmwf_ifs" as const,
      retrievedAt: "2026-12-02T09:00:00.000Z",
    },
  };
}

export async function registerLongRangeMock(
  page: Page,
  body: unknown = unavailableLongRangeResponse,
) {
  await page.route("**/api/long-range**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(body),
    });
  });
}

export async function registerWarningsMock(
  page: Page,
  body: unknown = emptyWarningsResponse,
) {
  await page.route("**/api/warnings", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(body),
    });
  });
}

export async function registerBaselineMocks(page: Page) {
  await Promise.all([
    page.route("**/api/locations?q=*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ results: [amsterdamSuggestion] }),
      });
    }),
    page.route("**/api/weather?*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockForecast),
      });
    }),
    page.route("**/api/station?*", async (route) => {
      await route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    }),
    page.route("**/api/radar/times", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockRecentRadarTimes()),
      });
    }),
    page.route("**/api/radar/frame?*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "image/png",
        body: precipPng,
      });
    }),
    page.route("**/api/terrain/dem/**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "image/png",
        body: precipPng,
      });
    }),
    registerRadarForecastMocks(page),
    registerStationsMock(page),
    registerModelGridMock(page),
    registerAtmosphereMock(page),
    registerCloudsMock(page),
    registerWarningsMock(page),
    registerLongRangeMock(page),
    page.route("**/service.pdok.nl/**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "image/png",
        body: precipPng,
      });
    }),
    registerTerrainTilesetMock(page),
  ]);
}

/** Empty 3D Tiles tileset: existing tests never hit live PDOK 3D tiles. */
export const EMPTY_TERRAIN_TILESET = {
  asset: { version: "1.1" },
  geometricError: 1,
  root: {
    boundingVolume: { box: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1] },
    geometricError: 0,
    refine: "REPLACE",
  },
};

export async function registerTerrainTilesetMock(
  page: Page,
  options: { counter?: { count: number }; tileset?: unknown } = {},
) {
  await page.route("**/kadaster/3d-basisvoorziening/**", async (route) => {
    if (options.counter) {
      options.counter.count += 1;
    }
    const url = route.request().url();
    // Only the tileset JSON is needed; leftover child/glb requests stay empty.
    if (!url.includes("3dtiles")) {
      await route.fulfill({ status: 404, body: "" });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(options.tileset ?? EMPTY_TERRAIN_TILESET),
    });
  });
}

export async function openAmsterdamOnMap(
  page: Page,
  options: { warnings?: unknown; longRange?: unknown } = {},
) {
  await registerBaselineMocks(page);
  if (options.warnings !== undefined) {
    await registerWarningsMock(page, options.warnings);
  }
  if (options.longRange !== undefined) {
    await registerLongRangeMock(page, options.longRange);
  }
  await page.route("**/api/radar/times", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockRecentRadarTimes()),
    });
  });
  await page.route("**/api/radar/frame?*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "image/png",
      body: precipPng,
    });
  });
  await registerRadarForecastMocks(page);
  await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
  await page.getByTestId("rain-radar-map").waitFor({ state: "visible", timeout: 15_000 });
  await expect(page.getByTestId("rain-radar-chrome")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("rain-radar-map")).toHaveAttribute(
    "data-radar-frame",
    "loaded",
    { timeout: 45_000 },
  );
  await expect
    .poll(async () => {
      const value = await page
        .getByTestId("rain-radar-map")
        .getAttribute("data-map-zoom");
      if (!value) {
        return null;
      }
      const zoomLevel = Number(value);
      return zoomLevel >= 8 ? value : null;
    }, { timeout: 15_000 })
    .toBeTruthy();
}

export async function openWeatherPanelDesktop(page: Page) {
  const panel = page.getByTestId("weather-side-panel");
  const toggle = page.getByTestId("weather-panel-toggle");
  await toggle.waitFor({ state: "visible" });
  const isOpen = await panel.evaluate((el) =>
    el.classList.contains("weather-side-panel--open"),
  );
  if (!isOpen) {
    await toggle.click();
  }
  await expect(panel).toHaveClass(/weather-side-panel--open/);
}

export function visibleWeatherScope(page: Page) {
  const width = page.viewportSize()?.width ?? 1280;
  if (width >= 1024) {
    return page.getByTestId("weather-side-panel");
  }
  return page.getByTestId("weather-bottom-sheet");
}

export async function ensureWeatherDetailsVisible(page: Page) {
  const viewport = page.viewportSize();
  const width = viewport?.width ?? 1280;
  if (width >= 1024) {
    await openWeatherPanelDesktop(page);
    return;
  }
  const sheet = page.getByTestId("weather-bottom-sheet");
  await sheet.waitFor({ state: "visible" });
  const snap = await sheet.getAttribute("data-sheet-snap");
  if (snap !== "expanded") {
    await sheet.getByTestId("weather-sheet-expand").click();
    await expect(sheet).toHaveAttribute("data-sheet-snap", "expanded");
  }
}