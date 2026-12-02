import { expect, test } from "@playwright/test";

import {
  ensureWeatherDetailsVisible,
  registerBaselineMocks,
  visibleWeatherScope,
} from "./helpers/weather-mocks";

test.describe("home", () => {
  test("renders app shell and location controls", async ({ page }) => {
    await registerBaselineMocks(page);
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "KNMI Weer", level: 1 }),
    ).toBeVisible();
    await expect(page.getByTestId("weather-app")).toBeVisible();
    await expect(page.getByTestId("location-search-input")).toBeVisible();
    await expect(page.getByTestId("geolocation-button")).toBeVisible();
  });

  test("shows footer source credit and disclaimer", async ({ page }) => {
    await registerBaselineMocks(page);
    await page.goto("/");
    await ensureWeatherDetailsVisible(page);

    const footer = visibleWeatherScope(page).getByTestId("site-footer");
    await expect(footer).toContainText("Bron: Open-Meteo · KNMI · ECMWF · ensemble");
    await expect(footer).toContainText(
      "Metingen: KNMI-stations (KNMI Data Platform)",
    );
    await expect(page.getByTestId("disclaimer")).toContainText(
      "Geen officieel KNMI-product",
    );

    const sourceLine = footer.locator("p").first();
    await expect(sourceLine.getByRole("link", { name: "Open-Meteo" })).toHaveAttribute(
      "href",
      "https://open-meteo.com/en/docs/knmi-api",
    );
    await expect(sourceLine.getByRole("link", { name: "KNMI" })).toHaveAttribute(
      "href",
      "https://dataplatform.knmi.nl/dataset/harmonie-arome-cy43-p1-1-0",
    );
    await expect(sourceLine.getByRole("link", { name: "ECMWF" })).toHaveAttribute(
      "href",
      "https://www.ecmwf.int",
    );
  });
});