import { expect, test } from "@playwright/test";

import {
  ensureWeatherDetailsVisible,
  openAmsterdamOnMap,
  openWeatherPanelDesktop,
  registerBaselineMocks,
} from "./helpers/weather-mocks";

test.describe("map-first layout @desktop", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test.beforeEach(({ }, testInfo) => {
    test.skip(
      testInfo.project.name !== "chromium",
      "Alleen op desktop-project",
    );
  });

  test("toont de kaart als eerste element", async ({ page }) => {
    await registerBaselineMocks(page);
    await page.goto("/");
    const mapMain = page.getByTestId("map-first-main");
    await expect(mapMain).toBeVisible();
    await expect(page.getByTestId("rain-radar-map")).toBeVisible({
      timeout: 15_000,
    });
    const mapBox = await mapMain.boundingBox();
    expect(mapBox).not.toBeNull();
    expect(mapBox!.height).toBeGreaterThan(500);
  });

  test("paneel openen en sluiten met Escape", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await openWeatherPanelDesktop(page);
    await expect(page.getByTestId("current-weather-card")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("weather-side-panel")).not.toHaveClass(
      /weather-side-panel--open/,
    );
    await page.getByTestId("weather-panel-toggle").click();
    await expect(page.getByTestId("weather-details-content")).toBeVisible();
  });

  test("regenradarbesturing blijft zichtbaar op de kaart", async ({ page }) => {
    await openAmsterdamOnMap(page);
    const chrome = page.getByTestId("rain-radar-chrome");
    await expect(chrome).toBeVisible();
    const controls = page.getByTestId("rain-radar-controls");
    await expect(controls).toBeVisible();
    await expect(page.getByTestId("rain-radar-slider")).toBeVisible();
  });
});

test.describe("map-first layout @mobile", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test.beforeEach(({ }, testInfo) => {
    test.skip(
      testInfo.project.name !== "mobile-chrome",
      "Alleen op mobiel project",
    );
  });

  test("peek en sheet uitklappen", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await expect(page.getByTestId("weather-peek-bar")).toBeVisible();
    const chrome = page.getByTestId("rain-radar-chrome");
    const peek = page.getByTestId("weather-bottom-sheet");
    const chromeBox = await chrome.boundingBox();
    const peekBox = await peek.boundingBox();
    expect(chromeBox).not.toBeNull();
    expect(peekBox).not.toBeNull();
    expect(chromeBox!.y + chromeBox!.height).toBeLessThanOrEqual(peekBox!.y + 2);

    await page.getByTestId("weather-sheet-expand").click();
    await expect(page.getByTestId("weather-bottom-sheet")).toHaveAttribute(
      "data-sheet-snap",
      "expanded",
    );
    await expect(page.getByTestId("current-weather-card")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("weather-bottom-sheet")).toHaveAttribute(
      "data-sheet-snap",
      "peek",
    );
  });

  test("footer en disclaimer bereikbaar in uitgeklapte sheet", async ({
    page,
  }) => {
    await openAmsterdamOnMap(page);
    await ensureWeatherDetailsVisible(page);
    await expect(page.getByTestId("site-footer")).toBeVisible();
    await expect(page.getByTestId("disclaimer")).toContainText(
      "Geen officieel KNMI-product",
    );
  });
});