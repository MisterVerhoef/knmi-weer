import { expect, test } from "@playwright/test";

import {
  ensureWeatherDetailsVisible,
  registerBaselineMocks,
} from "./helpers/weather-mocks";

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

const amsterdamSuggestion = {
  id: "wpl-test",
  label: "Amsterdam, Amsterdam, Noord-Holland",
  name: "Amsterdam",
  subtitle: "Woonplaats · Noord-Holland",
  type: "woonplaats",
};

test.describe("location search and current weather", () => {
  test.beforeEach(async ({ page }) => {
    await registerBaselineMocks(page);
    await page.route("**/api/locations?q=*", async (route) => {
      const url = new URL(route.request().url());
      const q = url.searchParams.get("q") ?? "";
      if (q.toLowerCase().includes("utrecht")) {
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          results:
            q.length >= 3
              ? [amsterdamSuggestion]
              : [],
        }),
      });
    });

    await page.route("**/api/locations?id=*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          location: {
            id: "wpl-test",
            name: "Amsterdam",
            label: "Amsterdam, Amsterdam, Noord-Holland",
            latitude: 52.37,
            longitude: 4.9,
          },
        }),
      });
    });

    await page.route("**/api/weather?*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockForecast),
      });
    });
  });

  test("search, select, and show current weather card", async ({ page }) => {
    await page.goto("/");

    const input = page.getByTestId("location-search-input");
    await input.fill("Amster");

    await expect(page.getByTestId("location-suggestions")).toBeVisible();
    await page.getByRole("option").getByText("Amsterdam").first().click();

    await ensureWeatherDetailsVisible(page);
    await expect(page.getByTestId("current-weather-card")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText("Nu · Amsterdam")).toBeVisible();
    await expect(page.getByTestId("current-weather-card")).toContainText("11");
    await expect(page.getByTestId("current-weather-card")).toContainText(
      "Bft 3",
    );
    await expect(
      page.getByTestId("current-weather-card").getByText("ZW"),
    ).toBeVisible();
    await expect(page.getByTestId("weather-description")).toContainText(
      "Bewolkt",
    );

    await expect(page).toHaveURL(/lat=52\.37/);
    await expect(page).toHaveURL(/lon=4\.9/);
    await expect(page).toHaveURL(/naam=Amsterdam/);
  });

  test("keeps focus while typing through slow suggestions", async ({ page }) => {
    await page.goto("/");
    // Wait until the client layout has settled: the search field is rendered in
    // a different branch for desktop and mobile, so typing before hydration can
    // lose the first keystrokes when the input remounts.
    const width = page.viewportSize()?.width ?? 1280;
    await page
      .getByTestId(width >= 1024 ? "weather-panel-toggle" : "weather-bottom-sheet")
      .waitFor({ state: "visible" });
    // Startup work (map, radar, layout measurement) can still be settling
    // right after first paint; typing into it at 60 ms/key occasionally
    // dropped a keystroke on slower CI runners. Type once the page is idle.
    await page.waitForLoadState("networkidle");
    const input = page.getByTestId("location-search-input");
    await input.click();
    await input.pressSequentially("Utrecht", { delay: 60 });

    await expect(input).toHaveValue("Utrecht");
    await expect(input).toBeFocused();
  });

  test("keeps suggestion list closed after selection until user types", async ({
    page,
  }) => {
    await page.goto("/");

    const input = page.getByTestId("location-search-input");
    await input.fill("Amster");
    await expect(page.getByTestId("location-suggestions")).toBeVisible();
    await page.getByRole("option").getByText("Amsterdam").first().click();

    await ensureWeatherDetailsVisible(page);
    await expect(page.getByTestId("current-weather-card")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId("location-suggestions")).toHaveCount(0);

    await input.fill("Amsterd");
    await expect(page.getByTestId("location-suggestions")).toBeVisible();
  });
});