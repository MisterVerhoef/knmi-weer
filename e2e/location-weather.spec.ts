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
  },
  hourly: [],
  source: {
    provider: "open-meteo",
    model: "knmi_harmonie_arome_netherlands",
    retrievedAt: "2026-11-19T13:00:00.000Z",
  },
};

test.describe("location search and current weather", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/locations?q=*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          results: [
            {
              id: "wpl-test",
              label: "Amsterdam, Amsterdam, Noord-Holland",
              type: "woonplaats",
            },
          ],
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
            name: "Amsterdam, Amsterdam, Noord-Holland",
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
    await page
      .getByRole("option")
      .getByText("Amsterdam, Amsterdam, Noord-Holland")
      .click();

    await expect(page.getByTestId("current-weather-card")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText("Nu ·")).toBeVisible();
    await expect(page.getByTestId("current-weather-card")).toContainText("11");
    await expect(page.getByTestId("current-weather-card")).toContainText(
      "Bft 3",
    );
    await expect(page.getByText("ZW")).toBeVisible();

    await expect(page).toHaveURL(/lat=52\.37/);
    await expect(page).toHaveURL(/lon=4\.9/);
    await expect(page).toHaveURL(/naam=/);
  });
});