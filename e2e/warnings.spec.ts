import { expect, test } from "@playwright/test";

import {
  ensureWeatherDetailsVisible,
  mockActiveWarningsResponse,
  openAmsterdamOnMap,
  unavailableWarningsResponse,
  visibleWeatherScope,
} from "./helpers/weather-mocks";

test.describe("KNMI waarschuwingen", () => {
  test("toont een actuele code geel in het paneel en op de kaart", async ({ page }) => {
    await openAmsterdamOnMap(page, { warnings: mockActiveWarningsResponse() });
    await expect(page.getByTestId("rain-radar-map")).toHaveAttribute("data-warnings", "on");
    await ensureWeatherDetailsVisible(page);
    const scope = visibleWeatherScope(page);
    const card = scope.getByTestId("weather-warning-card");
    await expect(card).toBeVisible();
    await expect(card).toContainText("Code geel");
    await expect(card).toContainText("Waarschuwing");
    await expect(card).toContainText("Code geel voor windstoten");
    await expect(card).toContainText("Noord-Holland");
    await expect(card).toContainText("Bron:");
    await expect(card.getByRole("link", { name: "KNMI" })).toBeVisible();
    await expect(card.getByTestId("weather-warning-covers-location")).toContainText(
      "Geldt voor Amsterdam",
    );
    await expect(card.getByTestId("weather-warning-issued")).toHaveText("uitgegeven 17:00");
  });

  test("blijft rustig als er geen waarschuwing is", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await expect(page.getByTestId("rain-radar-map")).toHaveAttribute("data-warnings", "off");
    await ensureWeatherDetailsVisible(page);
    const scope = visibleWeatherScope(page);
    await expect(scope.getByTestId("weather-warning-card")).toHaveCount(0);
    await expect(scope.getByTestId("weather-warnings-unavailable")).toHaveCount(0);
  });

  test("toont een rustige melding als waarschuwingen niet beschikbaar zijn", async ({
    page,
  }) => {
    await openAmsterdamOnMap(page, { warnings: unavailableWarningsResponse });
    await ensureWeatherDetailsVisible(page);
    const scope = visibleWeatherScope(page);
    await expect(scope.getByTestId("weather-warnings-unavailable")).toHaveText(
      "Waarschuwingen tijdelijk niet beschikbaar",
    );
    await expect(scope.getByTestId("weather-warning-card")).toHaveCount(0);
  });
});
