import { expect, test, type Page } from "@playwright/test";

import {
  ensureWeatherDetailsVisible,
  mockForecast,
  openAmsterdamOnMap,
  visibleWeatherScope,
} from "./helpers/weather-mocks";

function frostForecast() {
  const forecast = structuredClone(mockForecast) as typeof mockForecast;
  const day = forecast.daily[0];
  if (day) {
    day.temperatureMin = -4;
    day.temperatureMax = -1;
    day.precipitationSum = 2.4;
    day.weatherCode = 81;
  }
  for (const hour of forecast.hourly) {
    hour.temperature2m = -2;
    hour.weatherCode = 61;
    hour.precipitation = Math.max(hour.precipitation, 1.2);
  }
  return forecast;
}

async function expandRadarBarIfNeeded(page: Page) {
  const cloudsToggle = page.getByTestId("clouds-toggle");
  if (await cloudsToggle.isVisible()) {
    return;
  }
  const expand = page.getByRole("button", { name: "Radarbalk uitklappen" });
  await expect(expand).toBeVisible({ timeout: 10_000 });
  await expand.click();
  await expect(cloudsToggle).toBeVisible({ timeout: 10_000 });
}

test.describe("D1 polish", () => {
  test.describe.configure({ timeout: 60_000 });

  test("bij vorst en neerslag staat een sneeuwicoon in uur- en dagrijen", async ({ page }) => {
    const forecast = frostForecast();
    const frostDay = forecast.daily[0]!.date;
    await openAmsterdamOnMap(page, { forecast });
    await ensureWeatherDetailsVisible(page);
    const scope = visibleWeatherScope(page);
    const dayRow = scope.getByTestId(`forecast-day-row-${frostDay}`);
    await expect(dayRow).toBeVisible();
    await expect(dayRow.getByRole("img", { name: /sneeuw/i }).or(dayRow.locator("span[aria-label*='neeuw' i]"))).toBeVisible();
    await expect(dayRow.locator("svg[data-glyph='snow']")).toBeVisible();

    await expect(scope.getByTestId("forecast-hour-wind").first()).toBeVisible();
    await expect(scope.getByRole("row", { name: /^\d{2}:\d{2}.*sneeuw/i }).first()).toBeVisible();
  });

  test("uur- en dagrijen gebruiken dezelfde windvorm (letters, geen pijl)", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await ensureWeatherDetailsVisible(page);
    const scope = visibleWeatherScope(page);
    const hourWind = scope.getByTestId("forecast-hour-wind").first();
    const dayWind = scope.getByTestId("forecast-day-wind").first();
    await expect(hourWind).toBeVisible();
    await expect(dayWind).toBeVisible();
    await expect(hourWind).toHaveText(/^(Windstil|Bft \d+ (N|NO|O|ZO|Z|ZW|W|NW))$/);
    await expect(dayWind).toHaveText(/^(Windstil|Bft \d+ (N|NO|O|ZO|Z|ZW|W|NW))$/);
    await expect(hourWind.locator("svg")).toHaveCount(0);
    await expect(dayWind.locator("svg")).toHaveCount(0);
  });

  test("op 375 toont de mini-legenda de bewolkingsschaal als de laag aan staat", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-chrome", "Alleen 375");
    await page.setViewportSize({ width: 375, height: 812 });
    await openAmsterdamOnMap(page);
    await expandRadarBarIfNeeded(page);
    const toggle = page.getByTestId("clouds-toggle");
    if ((await toggle.getAttribute("aria-pressed")) !== "true") {
      await toggle.click();
    }
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("rain-radar-map")).toHaveAttribute("data-clouds", "on", {
      timeout: 15_000,
    });
    await expect(page.getByTestId("rain-radar-legend-strip")).toBeVisible();
    await expect(page.getByTestId("rain-radar-legend-clouds-strip")).toBeVisible();
  });

  test("op 375 blijft de Bewolking-chip rechts in de radarbalk, niet in het midden", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-chrome", "Alleen 375");
    await page.setViewportSize({ width: 375, height: 812 });
    await openAmsterdamOnMap(page);
    await expandRadarBarIfNeeded(page);

    const chrome = page.getByTestId("rain-radar-chrome");
    const toggle = page.getByTestId("clouds-toggle");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");

    const before = await Promise.all([chrome.boundingBox(), toggle.boundingBox()]);
    expect(before[0]).not.toBeNull();
    expect(before[1]).not.toBeNull();
    const mid = before[0]!.x + before[0]!.width / 2;
    expect(before[1]!.x + before[1]!.width / 2, "chip staat in de rechterhelft").toBeGreaterThan(mid);
    const rightGapBefore = before[0]!.x + before[0]!.width - (before[1]!.x + before[1]!.width);
    expect(rightGapBefore).toBeGreaterThanOrEqual(-1);
    expect(rightGapBefore).toBeLessThan(24);

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("clouds-band")).toBeVisible();

    const after = await Promise.all([chrome.boundingBox(), toggle.boundingBox()]);
    expect(after[0]).not.toBeNull();
    expect(after[1]).not.toBeNull();
    const midAfter = after[0]!.x + after[0]!.width / 2;
    expect(after[1]!.x + after[1]!.width / 2, "chip blijft in de rechterhelft").toBeGreaterThan(midAfter);
    const rightGapAfter = after[0]!.x + after[0]!.width - (after[1]!.x + after[1]!.width);
    expect(rightGapAfter).toBeGreaterThanOrEqual(-1);
    expect(rightGapAfter).toBeLessThan(24);
  });

  test("toelichting gebruikt geen restjargon", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await ensureWeatherDetailsVisible(page);
    const scope = visibleWeatherScope(page);
    await expect(scope.getByTestId("forecast-48h")).toBeVisible();
    await expect(scope.getByText("Vanaf hier: grover model dan de uren hierboven")).toBeVisible();
    const panelText = await scope.innerText();
    expect(panelText).not.toMatch(/ECMWF-ensemble/);
    expect(panelText).not.toMatch(/korte-termijnmodel/);
    expect(panelText).not.toMatch(/ECMWF-model/);
    expect(panelText).not.toMatch(/HARMONIE-uurwaarde/);
  });
});
