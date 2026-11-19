import { expect, test } from "@playwright/test";

const mockForecast = {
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
  hourly: [
    {
      time: "2026-11-19T15:00",
      temperature2m: 12,
      precipitation: 0,
      windSpeed10m: 15,
      windDirection10m: 200,
      cloudCover: 80,
      weatherCode: 3,
    },
  ],
  source: {
    provider: "open-meteo",
    model: "knmi_harmonie_arome_netherlands",
    retrievedAt: "2026-11-19T13:00:00.000Z",
  },
};

const radarTimes = {
  times: [
    "2026-11-19T18:40:00Z",
    "2026-11-19T18:45:00Z",
    "2026-11-19T18:50:00Z",
  ],
  defaultTime: "2026-11-19T18:50:00Z",
  layer: "precipitation_real_time",
  style: "rainrate-blue-to-purple/shaded",
  bbox: { minLon: 3.2, minLat: 50.65, maxLon: 7.35, maxLat: 53.75 },
  intervalMinutes: 5,
  usingApiKey: true,
  source: {
    dataset: "nl_rdr_data_rtcor_5m_1.0",
    retrievedAt: "2026-11-19T18:55:00.000Z",
  },
};

const tinyPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

const amsterdamSuggestion = {
  id: "wpl-test",
  label: "Amsterdam, Amsterdam, Noord-Holland",
  name: "Amsterdam",
  subtitle: "Woonplaats · Noord-Holland",
  type: "woonplaats",
};

function registerBaselineMocks(page: import("@playwright/test").Page) {
  return Promise.all([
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
  ]);
}

async function openAmsterdamWithRadar(page: import("@playwright/test").Page) {
  await registerBaselineMocks(page);
  await page.route("**/api/radar/times", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(radarTimes),
    });
  });
  await page.route("**/api/radar/frame?*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "image/png",
      body: tinyPng,
    });
  });
  await page.route("**/api/radar/legend", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "image/png",
      body: tinyPng,
    });
  });

  await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
  await expect(page.getByTestId("rain-radar-section")).toBeVisible({
    timeout: 15_000,
  });
}

test.describe("regenradar", () => {
  test("toont kaart, slider en afspeelknop", async ({ page }) => {
    await openAmsterdamWithRadar(page);
    await expect(page.getByTestId("rain-radar-map")).toBeVisible();
    await expect(page.getByTestId("rain-radar-slider")).toBeVisible();
    await expect(page.getByTestId("rain-radar-play")).toBeEnabled();
    await expect(page.getByTestId("rain-radar-clock")).toContainText(":" );
  });

  test("schuifregelaar en pauze", async ({ page }) => {
    await openAmsterdamWithRadar(page);
    const slider = page.getByTestId("rain-radar-slider");
    await slider.fill("0");
    await page.getByTestId("rain-radar-play").click();
    await expect(page.getByTestId("rain-radar-play")).toContainText("Pauze");
    await page.getByTestId("rain-radar-play").click();
    await expect(page.getByTestId("rain-radar-play")).toContainText("Afspelen");
  });

  test("foutstatus bij ontbrekende sleutel", async ({ page }) => {
    await registerBaselineMocks(page);
    await page.route("**/api/radar/times", async (route) => {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "missing_key", message: "No key" },
        }),
      });
    });

    await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
    await expect(page.getByTestId("rain-radar-error")).toBeVisible({
      timeout: 15_000,
    });
  });
});