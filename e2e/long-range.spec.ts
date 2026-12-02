import { expect, test } from "@playwright/test";

import {
  ensureWeatherDetailsVisible,
  mockActiveLongRangeResponse,
  openAmsterdamOnMap,
  unavailableLongRangeResponse,
  visibleWeatherScope,
} from "./helpers/weather-mocks";

async function expandLongRangeIfNeeded(page: import("@playwright/test").Page) {
  const block = visibleWeatherScope(page).getByTestId("forecast-long-range");
  await expect(block).toBeVisible();
  if ((await block.getAttribute("data-open")) !== "true") {
    await block.getByTestId("forecast-long-range-toggle").click();
  }
  await expect(block).toHaveAttribute("data-open", "true");
  return block;
}

test.describe("Langere termijn (ECMWF)", () => {
  test("toont een dagoverzicht onder de 48-uursverwachting", async ({ page }) => {
    await openAmsterdamOnMap(page, { longRange: mockActiveLongRangeResponse() });
    await ensureWeatherDetailsVisible(page);
    const scope = visibleWeatherScope(page);
    await expect(scope.getByTestId("forecast-48h")).toBeVisible();
    const block = await expandLongRangeIfNeeded(page);
    await expect(block.getByRole("heading", { name: "Langere termijn (ECMWF)" })).toBeVisible();
    await expect(block.getByTestId("forecast-long-range-model")).toContainText(
      "ECMWF IFS (9 km)",
    );
    await expect(block.getByTestId("forecast-long-range-model")).toContainText(
      "HARMONIE 2 km",
    );
    await expect(block.getByTestId("forecast-long-range-table")).toBeVisible();
    await expect(block.getByTestId("forecast-long-range-row-2026-12-04")).toBeVisible();
    await expect(block.getByTestId("forecast-long-range-row-2026-12-16")).toBeVisible();
    await expect(block.getByTestId("forecast-long-range-row-2026-12-04")).toContainText("Bft");
    await expect(block.getByTestId("forecast-long-range-row-2026-12-04")).toContainText("mm");
    await expect(block.getByTestId("forecast-long-range-source")).toContainText("Open-Meteo");
    await expect(block.getByTestId("forecast-long-range-source").getByRole("link", { name: "ECMWF" })).toBeVisible();
    await expect(scope.getByTestId("weather-error")).toHaveCount(0);
  });

  test("blijft rustig als de langere termijn niet beschikbaar is", async ({ page }) => {
    await openAmsterdamOnMap(page, { longRange: unavailableLongRangeResponse });
    await ensureWeatherDetailsVisible(page);
    const block = await expandLongRangeIfNeeded(page);
    await expect(block.getByTestId("forecast-long-range-unavailable")).toHaveText(
      "Langere termijn tijdelijk niet beschikbaar",
    );
    await expect(block.getByTestId("forecast-long-range-table")).toHaveCount(0);
    await expect(visibleWeatherScope(page).getByTestId("forecast-48h")).toBeVisible();
    await expect(visibleWeatherScope(page).getByTestId("weather-error")).toHaveCount(0);
  });
});
