import { expect, test, type Page } from "@playwright/test";

import {
  ensureWeatherDetailsVisible,
  mockRecentRadarTimes,
  precipPng,
  registerRadarForecastMocks,
  visibleWeatherScope,
} from "./helpers/weather-mocks";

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
      temperature2m: 10 + (i % 5),
      precipitation: i === 6 ? 2.4 : 0,
      windSpeed10m: 18,
      windDirection10m: 225,
      cloudCover: 60,
      weatherCode: i === 6 ? 61 : 3,
    });
  }
  return hours;
}

const mockForecast = {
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

const utrechtSuggestion = {
  id: "wpl-utr",
  label: "Utrecht, Utrecht, Utrecht",
  name: "Utrecht",
  subtitle: "Woonplaats · Utrecht",
  type: "woonplaats",
};

async function mockLocationsAndSelectUtrecht(page: Page) {
  await page.route("**/api/locations?q=*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ results: [utrechtSuggestion] }),
    });
  });

  await page.route("**/api/locations?id=*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        location: {
          id: "wpl-utr",
          name: "Utrecht",
          label: "Utrecht, Utrecht, Utrecht",
          latitude: 52.09,
          longitude: 5.12,
        },
      }),
    });
  });

  await page.goto("/");
  const input = page.getByTestId("location-search-input");
  await input.fill("Utre");
  await expect(page.getByText("Woonplaats · Utrecht")).toBeVisible();
  await page.getByRole("option").first().click();
  await ensureWeatherDetailsVisible(page);
}

test.describe("48h forecast and errors", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/station?*", async (route) => {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: "{}",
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
  });

  test("shows 48h forecast with chart and table after selection", async ({
    page,
  }) => {
    await page.route("**/api/weather?*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockForecast),
      });
    });

    await mockLocationsAndSelectUtrecht(page);

    const scope = visibleWeatherScope(page);
    await ensureWeatherDetailsVisible(page);
    await expect(scope.getByTestId("forecast-48h")).toBeVisible({
      timeout: 15_000,
    });
    await expect(scope.getByTestId("forecast-chart")).toBeVisible();
    await expect(scope.getByTestId("forecast-chart-precip-legend")).toBeVisible();

    const width = page.viewportSize()?.width ?? 1280;
    if (width >= 1024) {
      await expect(scope.getByTestId("forecast-table-wrap")).toBeVisible();
      await expect(scope.getByTestId("forecast-mobile")).toHaveCount(0);
      await expect(scope.getByTestId("forecast-table")).toBeVisible();
      await expect(
        scope.getByRole("columnheader", { name: "Vandaag" }),
      ).toBeVisible();
      await expect(
        scope.getByTestId("forecast-table").getByRole("cell", { name: "2,4 mm" }),
      ).toBeVisible();

      const toggle = scope.getByTestId("forecast-hour-toggle");
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      const rowCount = await scope
        .getByTestId("forecast-table")
        .locator("tbody tr")
        .count();
      expect(rowCount).toBeGreaterThan(16);
    } else {
      await expect(scope.getByTestId("forecast-mobile")).toBeVisible();
      await expect(scope.getByTestId("forecast-table-wrap")).toBeHidden();
    }

    const input = page.getByTestId("location-search-input");
    await expect(input).toHaveValue("Utrecht");
  });

  test("prefills search from shared URL naam param", async ({ page }) => {
    await page.route("**/api/weather?*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockForecast),
      });
    });

    await page.goto("/?lat=52.09&lon=5.12&naam=Zwolle");

    await expect(page.getByTestId("location-search-input")).toHaveValue(
      "Zwolle",
      { timeout: 15_000 },
    );
  });

  test("shows upstream error with retry", async ({ page }) => {
    let callCount = 0;
    await page.route("**/api/weather?*", async (route) => {
      callCount += 1;
      if (callCount === 1) {
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({
            error: { code: "upstream_error", message: "fail" },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockForecast),
      });
    });

    await mockLocationsAndSelectUtrecht(page);

    const alert = page.getByTestId("weather-error");
    await expect(alert).toBeVisible({ timeout: 15_000 });
    await expect(alert).toContainText(
      "Het weermodel is even niet bereikbaar",
    );
    await page.getByRole("button", { name: "Opnieuw proberen" }).click();

    await expect(page.getByTestId("forecast-48h")).toBeVisible({
      timeout: 15_000,
    });
  });

  test("shows out_of_domain without retry", async ({ page }) => {
    await page.route("**/api/weather?*", async (route) => {
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "out_of_domain", message: "out" },
        }),
      });
    });

    await mockLocationsAndSelectUtrecht(page);

    const alert = page.getByTestId("weather-domain-alert");
    await expect(alert).toBeVisible({ timeout: 15_000 });
    await expect(alert).toContainText("KNMI-modelgebied");
    await page
      .getByRole("button", { name: "Zoek een plaats in Nederland" })
      .click();
    await expect(page.getByTestId("location-search-input")).toBeFocused();
    await expect(
      page.getByRole("button", { name: "Opnieuw proberen" }),
    ).toHaveCount(0);
  });

  test("shows rate_limited without retry", async ({ page }) => {
    await page.route("**/api/weather?*", async (route) => {
      await route.fulfill({
        status: 429,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "rate_limited", message: "slow down" },
        }),
      });
    });

    await mockLocationsAndSelectUtrecht(page);

    const alert = page.getByTestId("weather-error");
    await expect(alert).toBeVisible({ timeout: 15_000 });
    await expect(alert).toContainText("Te veel verzoeken");
    await expect(
      page.getByRole("button", { name: "Opnieuw proberen" }),
    ).toHaveCount(0);
  });

  test("keeps stale forecast on failed refresh", async ({ page }) => {
    test.setTimeout(60_000);
    let callCount = 0;
    await page.route("**/api/weather?*", async (route) => {
      callCount += 1;
      if (callCount === 1) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(mockForecast),
        });
        return;
      }
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "upstream_error", message: "fail" },
        }),
      });
    });

    await mockLocationsAndSelectUtrecht(page);
    const weatherScope = visibleWeatherScope(page);
    await expect(weatherScope.getByTestId("current-weather-card")).toBeVisible({
      timeout: 20_000,
    });

    const search = page.getByTestId("location-search-input");
    await search.fill("Utre");
    await expect(page.getByTestId("location-suggestions")).toBeVisible();
    await search.press("Enter");
    await ensureWeatherDetailsVisible(page);
    await expect(weatherScope.getByTestId("stale-data-notice")).toBeVisible({
      timeout: 20_000,
    });
    await expect(weatherScope.getByTestId("current-weather-card")).toBeVisible();
    await expect(weatherScope.getByTestId("forecast-48h")).toBeVisible();
  });

  test("shows offline error when navigator is offline", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "onLine", {
        configurable: true,
        get: () => false,
      });
    });

    await page.route("**/api/weather?*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockForecast),
      });
    });

    await page.goto("/?lat=52.09&lon=5.12&naam=Utrecht");
    await ensureWeatherDetailsVisible(page);

    const alert = visibleWeatherScope(page).getByTestId("weather-error");
    await expect(alert).toBeVisible({ timeout: 15_000 });
    await expect(alert).toContainText("internetverbinding");
    await expect(
      page.getByRole("button", { name: "Opnieuw proberen" }),
    ).toBeVisible();
  });
});