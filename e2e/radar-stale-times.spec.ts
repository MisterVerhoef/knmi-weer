import { expect, test } from "@playwright/test";

import {
  mockRecentRadarTimes,
  precipPng,
  registerBaselineMocks,
  registerRadarForecastMocks,
} from "./helpers/weather-mocks";

/**
 * Regression (24 Nov 2026, production): after a long idle period the times
 * list came from a stale server cache, newest frame 160 min old. The frame
 * route rejected those times with 400 invalid_params and the app showed
 * "Ongeldige regenradar-aanvraag." with "−160 min · achter".
 */
test.describe("radar recovers from a stale times list", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("a rejected frame time refetches times and shows the live frame without error", async ({
    page,
  }) => {
    const fresh = mockRecentRadarTimes();
    const shiftMs = 160 * 60 * 1000;
    const stale = {
      ...fresh,
      times: fresh.times.map((t) =>
        new Date(new Date(t).getTime() - shiftMs).toISOString().replace(/\.\d{3}Z$/, "Z"),
      ),
    };
    stale.defaultTime = stale.times[stale.times.length - 1]!;

    await registerBaselineMocks(page);
    let timesCalls = 0;
    await page.route("**/api/radar/times", async (route) => {
      timesCalls += 1;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(timesCalls === 1 ? stale : fresh),
      });
    });
    const frameTimes: string[] = [];
    const windowStartMs = Date.now() - 140 * 60 * 1000;
    await page.route("**/api/radar/frame?*", async (route) => {
      const time = new URL(route.request().url()).searchParams.get("time") ?? "";
      frameTimes.push(time);
      if (new Date(time).getTime() < windowStartMs) {
        await route.fulfill({
          status: 400,
          contentType: "application/json",
          body: JSON.stringify({
            error: {
              code: "invalid_params",
              message: "Requested time is outside the available radar window.",
            },
          }),
        });
        return;
      }
      await route.fulfill({ status: 200, contentType: "image/png", body: precipPng });
    });
    await registerRadarForecastMocks(page);

    await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
    await expect(page.getByTestId("rain-radar-map")).toHaveAttribute("data-radar-frame", "loaded", {
      timeout: 45_000,
    });
    await expect(page.getByTestId("rain-radar-frame-error")).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText("Ongeldige regenradar-aanvraag");
    expect(timesCalls).toBeGreaterThanOrEqual(2);
    // It moved on to the live list's newest frame.
    expect(frameTimes).toContain(stale.defaultTime);
    expect(frameTimes[frameTimes.length - 1]).toBe(fresh.defaultTime);
    await expect(page.locator("body")).not.toContainText("−160 min");
  });
});
