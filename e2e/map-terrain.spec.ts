import { expect, test, type Page } from "@playwright/test";

import {
  openAmsterdamOnMap,
  precipPng,
  registerTerrainTilesetMock,
} from "./helpers/weather-mocks";

/** Must match `TERRAIN_MIN_ZOOM` in src/lib/radar/terrain.ts (app scale). */
const TERRAIN_MIN_ZOOM = 9;

const map = (page: Page) => page.getByTestId("rain-radar-map");
const toggle3d = (page: Page) => page.getByTestId("map-3d-toggle");

async function appZoom(page: Page) {
  return Number(await map(page).getAttribute("data-map-zoom"));
}

async function zoomUntil(
  page: Page,
  predicate: (zoom: number) => boolean,
  direction: "in" | "out",
) {
  const button =
    direction === "in"
      ? page.locator(".maplibregl-ctrl-zoom-in")
      : page.locator(".maplibregl-ctrl-zoom-out");
  for (let step = 0; step < 10; step += 1) {
    if (predicate(await appZoom(page))) {
      return;
    }
    await button.click();
    await page.waitForTimeout(250);
  }
  expect(
    predicate(await appZoom(page)),
    `zoom ended at ${await appZoom(page)}, direction ${direction}`,
  ).toBe(true);
}

test.describe("B2: AHN-terrein", () => {
  test("2D never loads terrain tiles, even when zoomed in", async ({ page }) => {
    const counter = { count: 0 };
    await openAmsterdamOnMap(page);
    await registerTerrainTilesetMock(page, { counter });
    await zoomUntil(page, (zoom) => zoom >= TERRAIN_MIN_ZOOM, "in");
    await page.waitForTimeout(800);
    await expect(map(page)).toHaveAttribute("data-terrain", "off");
    expect(counter.count).toBe(0);
    await expect(page.getByTestId("rain-radar-map").locator("a", { hasText: "AHN" })).toHaveCount(
      0,
    );
  });

  test("3D at overview keeps terrain off; zooming in loads it; off again when flattened", async ({
    page,
  }) => {
    const dem = { count: 0 };
    await openAmsterdamOnMap(page);
    await registerTerrainTilesetMock(page);
    await page.route("**/api/terrain/dem/**", async (route) => {
      dem.count += 1;
      await route.fulfill({
        status: 200,
        contentType: "image/png",
        body: precipPng,
      });
    });

    await zoomUntil(page, (zoom) => zoom < TERRAIN_MIN_ZOOM, "out");
    await toggle3d(page).click();
    await expect(toggle3d(page)).toHaveAttribute("aria-pressed", "true");
    await expect(map(page)).toHaveAttribute("data-terrain", "off");
    await page.waitForTimeout(600);
    expect(dem.count).toBe(0);

    await zoomUntil(page, (zoom) => zoom >= TERRAIN_MIN_ZOOM, "in");
    await expect(map(page)).toHaveAttribute("data-terrain", "on", { timeout: 10_000 });
    await expect.poll(() => dem.count, { timeout: 10_000 }).toBeGreaterThan(0);
    await expect(page.locator(".maplibregl-ctrl-attrib")).toContainText("Mapzen");
    await expect(page.locator(".maplibregl-ctrl-attrib")).not.toContainText("AHN");
    await expect(map(page)).toHaveAttribute("data-radar-frame", "loaded");
    await expect(page.getByTestId("rain-radar-frame-error")).toHaveCount(0);

    await toggle3d(page).click();
    await expect(toggle3d(page)).toHaveAttribute("aria-pressed", "false");
    await expect(map(page)).toHaveAttribute("data-terrain", "off");
    await expect(page.locator(".maplibregl-ctrl-attrib")).not.toContainText("Mapzen");
    await expect(page.locator(".maplibregl-ctrl-attrib")).not.toContainText("AHN");
  });
});
