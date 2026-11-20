import { expect, test } from "@playwright/test";

import {
  ensureWeatherDetailsVisible,
  precipPng,
  mockRecentRadarTimes,
  registerRadarForecastMocks,
} from "./helpers/weather-mocks";

const mockForecast = {
  location: {
    latitude: 52.09,
    longitude: 5.12,
    timezone: "Europe/Amsterdam",
  },
  current: {
    time: "2026-11-19T18:00",
    temperature2m: 10.2,
    precipitation: 0,
    windSpeed10m: 14,
    windDirection10m: 210,
    cloudCover: 40,
    weatherCode: 2,
  },
  hourly: [
    {
      time: "2026-11-19T19:00",
      temperature2m: 10,
      precipitation: 0,
      windSpeed10m: 12,
      windDirection10m: 200,
      cloudCover: 50,
      weatherCode: 2,
    },
  ],
  source: {
    provider: "open-meteo",
    model: "knmi_harmonie_arome_netherlands",
    retrievedAt: "2026-11-19T17:00:00.000Z",
  },
};

const mockStation = {
  station: {
    id: "0-20000-0-06260",
    name: "De Bilt",
    latitude: 52.101,
    longitude: 5.177,
    distanceKm: 4.2,
  },
  observation: {
    time: "2026-11-19T17:10:00Z",
    temperatureC: 9.1,
    windSpeed10mKmh: 13,
    windDirectionDeg: 205,
    humidityPercent: 88,
    pressureHpa: 1013.1,
    precipitationLastHourMm: 0.2,
  },
  source: {
    provider: "knmi-edr",
    collection: "10-minute-in-situ-meteorological-observations",
    retrievedAt: "2026-11-19T17:15:00.000Z",
  },
};

const utrechtSuggestion = {
  id: "wpl-utrecht",
  label: "Utrecht, Utrecht, Utrecht",
  name: "Utrecht",
  subtitle: "Woonplaats · Utrecht",
  type: "woonplaats",
};

async function mockApis(
  page: import("@playwright/test").Page,
  stationStatus: number,
  stationBody: unknown,
) {
  await page.route("**/api/locations?q=*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ results: [utrechtSuggestion] }),
    });
  });

  await page.route("**/api/weather?*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockForecast),
    });
  });

  await page.route("**/api/station?*", async (route) => {
    await route.fulfill({
      status: stationStatus,
      contentType: "application/json",
      body: JSON.stringify(stationBody),
    });
  });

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
  await page.route("**/service.pdok.nl/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "image/png",
      body: precipPng,
    });
  });
}

test.describe("measured station weather", () => {
  test("shows Gemeten card with mocked station data", async ({ page }) => {
    await mockApis(page, 200, mockStation);
    await page.goto("/?lat=52.09&lon=5.12&naam=Utrecht");
    await ensureWeatherDetailsVisible(page);

    await expect(page.getByTestId("current-weather-card")).toBeVisible();
    const measured = page.getByTestId("measured-weather-card");
    await expect(measured).toBeVisible();
    await expect(measured).toContainText("Gemeten · De Bilt");
    await expect(measured).toContainText("Meting KNMI-station");
    await expect(measured).toContainText("4 km");
    await expect(measured).toContainText("gemeten 18:10");
    await expect(measured).toContainText("9");
    await expect(measured).toContainText("Luchtvochtigheid");
  });

  test("shows calm notice when station API fails", async ({ page }) => {
    await mockApis(page, 503, {
      error: { code: "station_unavailable", message: "missing key" },
    });
    await page.goto("/?lat=52.09&lon=5.12&naam=Utrecht");
    await ensureWeatherDetailsVisible(page);

    await expect(page.getByTestId("current-weather-card")).toBeVisible();
    await expect(page.getByTestId("measured-weather-card")).toHaveCount(0);
    await expect(page.getByTestId("station-data-notice")).toContainText(
      "Meetgegevens van het dichtstbijzijnde KNMI-station",
    );
  });
});