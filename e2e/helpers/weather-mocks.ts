import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, type Page } from "@playwright/test";

function buildHourly48() {
  const hours = [];
  for (let i = 0; i < 48; i++) {
    const day = i < 24 ? "2026-11-19" : "2026-11-20";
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
    time: "2026-11-19T14:00",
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
    registerRadarForecastMocks(page),
    page.route("**/service.pdok.nl/**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "image/png",
        body: precipPng,
      });
    }),
  ]);
}

export async function openAmsterdamOnMap(page: Page) {
  await registerBaselineMocks(page);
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