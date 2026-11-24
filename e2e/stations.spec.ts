import { expect, test, type Page } from "@playwright/test";

import {
  ensureWeatherDetailsVisible,
  registerBaselineMocks,
  registerStationsMock,
} from "./helpers/weather-mocks";

const nearestStation = {
  station: {
    id: "0-20000-0-06240",
    name: "Amsterdam/Schiphol",
    latitude: 52.318,
    longitude: 4.79,
    distanceKm: 9.1,
  },
  observation: {
    time: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
    temperatureC: 9.4,
    windSpeed10mKmh: 22,
    windDirectionDeg: 230,
    humidityPercent: 81,
  },
  source: {
    provider: "knmi-edr",
    collection: "10-minute-in-situ-meteorological-observations",
    retrievedAt: new Date().toISOString(),
  },
};

type Setup = { stationsStatus?: number; counter?: { count: number } };

/**
 * Baseline mocks first; Playwright uses the most recently registered route,
 * so the overrides below win over the baseline station/stations mocks.
 */
async function openAmsterdam(page: Page, setup: Setup = {}) {
  await registerBaselineMocks(page);
  await page.route("**/api/station?*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(nearestStation),
    });
  });
  await registerStationsMock(page, {
    counter: setup.counter,
    status: setup.stationsStatus,
  });
  await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
  await expect(page.getByTestId("rain-radar-map")).toHaveAttribute(
    "data-radar-frame",
    "loaded",
    { timeout: 45_000 },
  );
}

function marker(page: Page, stationId: string) {
  return page.locator(`[data-testid="station-marker"][data-station-id="${stationId}"]`);
}

/**
 * Markers sit under the overlay chrome on small viewports (search bar, bottom
 * sheet), so on mobile we activate the button via the DOM instead of a
 * pointer click at its centre. The handler under test is the same.
 */
async function activate(page: Page, stationId: string) {
  const button = marker(page, stationId);
  await expect(button).toBeAttached();
  const width = page.viewportSize()?.width ?? 1280;
  if (width >= 1024) {
    await button.click();
  } else {
    await button.dispatchEvent("click");
  }
}

test.describe("KNMI stations on the map", () => {
  test("markers appear and selecting one links the Gemeten card", async ({ page }) => {
    await openAmsterdam(page);

    await expect(page.getByTestId("station-marker").first()).toBeAttached({
      timeout: 15_000,
    });
    const berkhout = marker(page, "0-20000-0-06249");
    await expect(berkhout).toHaveAttribute("aria-label", /Station Berkhout/);

    await activate(page, "0-20000-0-06249");
    const popover = page.getByTestId("station-popover");
    await expect(popover).toBeVisible();
    await expect(popover).toContainText("Berkhout");
    await expect(berkhout).toHaveClass(/station-marker--selected/);

    // Close the popover before opening the sheet/panel.
    await page.keyboard.press("Escape");
    await expect(popover).toBeHidden();

    await ensureWeatherDetailsVisible(page);
    const measured = page.getByTestId("measured-weather-card");
    await expect(measured).toContainText("Berkhout");
    await expect(page.getByTestId("station-selected-note")).toContainText(
      "Gekozen station: Berkhout",
    );

    await page.getByTestId("station-reset").click();
    await expect(measured).toContainText("Amsterdam/Schiphol");
    await expect(page.getByTestId("station-selected-note")).toHaveCount(0);
  });

  test("keyboard: Enter opens the popover, Escape closes and restores focus", async ({
    page,
  }) => {
    await openAmsterdam(page);
    const schiphol = marker(page, "0-20000-0-06240");
    await expect(schiphol).toBeAttached({ timeout: 15_000 });

    await schiphol.focus();
    await page.keyboard.press("Enter");
    const popover = page.getByTestId("station-popover");
    await expect(popover).toBeVisible();
    await expect(popover).toHaveAttribute("role", "dialog");
    await expect(popover).toContainText("Amsterdam/Schiphol");

    await page.keyboard.press("Escape");
    await expect(popover).toBeHidden();
    await expect(schiphol).toBeFocused();
  });

  test("one /api/stations request, also after zooming and panning", async ({ page }) => {
    const counter = { count: 0 };
    await openAmsterdam(page, { counter });
    await expect(page.getByTestId("station-marker").first()).toBeAttached({
      timeout: 15_000,
    });

    const zoomIn = page.locator(".maplibregl-ctrl-zoom-in");
    const zoomOut = page.locator(".maplibregl-ctrl-zoom-out");
    await zoomOut.click();
    await zoomOut.click();
    await zoomIn.click();

    const map = page.getByTestId("rain-radar-map");
    const box = await map.boundingBox();
    if (box) {
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 3;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 80, y + 40, { steps: 5 });
      await page.mouse.up();
    }

    // Give any (unwanted) refetch a chance to happen before asserting.
    await expect(page.getByTestId("station-marker").first()).toBeAttached();
    await page.waitForLoadState("networkidle");
    expect(counter.count).toBe(1);
  });

  test("503 from /api/stations: no markers, no error UI, radar still loads", async ({
    page,
  }) => {
    await openAmsterdam(page, { stationsStatus: 503 });
    await page.waitForLoadState("networkidle");
    await expect(page.getByTestId("station-marker")).toHaveCount(0);
    await expect(page.getByTestId("station-popover")).toHaveCount(0);
    await expect(page.getByTestId("rain-radar-error")).toHaveCount(0);
    await expect(page.getByTestId("rain-radar-map")).toHaveAttribute(
      "data-radar-frame",
      "loaded",
    );
  });

  test("stations response carries no key or authorization header", async ({ page }) => {
    await registerBaselineMocks(page);
    const responsePromise = page.waitForResponse("**/api/stations");
    await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
    const response = await responsePromise;
    const body = await response.text();
    expect(body).not.toContain("KNMI_API_KEY");
    expect(response.request().headers()["authorization"]).toBeUndefined();
  });
});
