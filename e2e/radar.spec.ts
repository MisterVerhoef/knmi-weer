import { expect, test } from "@playwright/test";

import {
  mockRecentRadarTimes,
  openAmsterdamOnMap,
  precipPng,
  registerBaselineMocks,
} from "./helpers/weather-mocks";

test.describe("regenradar", () => {
  test("vraagt PDOK-tegels aan en houdt zoom boven minimum", async ({
    page,
  }) => {
    const tileRequests: string[] = [];
    const basemapHosts: string[] = [];
    await registerBaselineMocks(page);
    page.on("request", (request) => {
      const url = request.url();
      if (url.includes("tile.openstreetmap.org")) {
        basemapHosts.push("osm");
      }
      if (url.includes("cartocdn.com")) {
        basemapHosts.push("carto");
      }
    });
    await page.route("**/service.pdok.nl/**", async (route) => {
      tileRequests.push(route.request().url());
      await route.fulfill({
        status: 200,
        contentType: "image/png",
        body: precipPng,
      });
    });
    await page.route("**/api/radar/times", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockRecentRadarTimes()),
      });
    });
    await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
    await page.getByTestId("rain-radar-map").waitFor({ state: "visible", timeout: 15_000 });
    await expect
      .poll(() => tileRequests.length, { timeout: 10_000 })
      .toBeGreaterThan(0);
    const map = page.getByTestId("rain-radar-map");
    await expect
      .poll(() => map.getAttribute("data-map-zoom"), { timeout: 10_000 })
      .not.toBeNull();
    const zoom = Number(await map.getAttribute("data-map-zoom"));
    const minZoom = Number(await map.getAttribute("data-map-min-zoom"));
    expect(Number.isFinite(zoom)).toBe(true);
    expect(zoom).toBeGreaterThanOrEqual(minZoom);
    expect(tileRequests.some((url) => /EPSG:3857\/\d+\//.test(url))).toBe(true);
    await expect
      .poll(() => basemapHosts.includes("osm"), { timeout: 15_000 })
      .toBe(true);
    expect(basemapHosts.includes("carto")).toBe(false);
  });

  test("toont kaart, HTML-legenda en tijd met leeftijd", async ({ page }) => {
    await page.route("**/service.pdok.nl/**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "image/png",
        body: precipPng,
      });
    });
    await openAmsterdamOnMap(page);
    await expect(page.getByTestId("rain-radar-map")).toBeVisible();
    await expect(page.getByTestId("rain-radar-legend")).toBeVisible();
    const width = page.viewportSize()?.width ?? 1280;
    if (width >= 1024) {
      await expect(page.getByText("0,2")).toBeVisible();
    } else {
      await expect(page.getByTestId("rain-radar-legend-toggle")).toBeVisible();
    }
    await expect(page.getByTestId("rain-radar-slider")).toBeVisible();
    await expect(page.getByTestId("rain-radar-play")).toBeEnabled({
      timeout: 15_000,
    });
    await expect(page.getByTestId("rain-radar-clock")).toContainText("·");
    await expect(page.locator(".radar-marker-label")).toContainText("Amsterdam");
  });

  test("loopt animatie en pauzeert", async ({ page }) => {
    await openAmsterdamOnMap(page);
    const slider = page.getByTestId("rain-radar-slider");
    await slider.fill("0");
    await page.getByTestId("rain-radar-play").click();
    await expect(page.getByTestId("rain-radar-play")).toContainText("Pauze");
    await expect(slider).not.toHaveValue("0", { timeout: 5_000 });
    await page.getByTestId("rain-radar-play").click();
    await expect(page.getByTestId("rain-radar-play")).toContainText("Afspelen");
  });

  test("toont lege staat zonder tijden", async ({ page }) => {
    await registerBaselineMocks(page);
    await page.route("**/api/radar/times", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ...mockRecentRadarTimes(),
          times: [],
          defaultTime: "",
        }),
      });
    });
    await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
    await expect(page.getByTestId("rain-radar-empty")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId("rain-radar-empty")).toContainText(
      "Geen neerslag",
    );
  });

  test("foutstatus bij ontbrekende sleutel", async ({ page }) => {
    await registerBaselineMocks(page);
    await page.route("**/api/radar/times", async (route) => {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "missing_key", message: "No key" },
        }),
      });
    });

    await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
    await expect(page.getByTestId("rain-radar-error")).toBeVisible({
      timeout: 15_000,
    });
  });
});