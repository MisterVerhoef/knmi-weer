import { expect, test, type Page } from "@playwright/test";

import { zoomUntil } from "./helpers/map-zoom";
import {
  openAmsterdamOnMap,
  precipPng,
  registerTerrainTilesetMock,
} from "./helpers/weather-mocks";

/** Must match `TERRAIN_MIN_ZOOM` in src/lib/radar/terrain.ts (app scale). */
const TERRAIN_MIN_ZOOM = 9;
/** Must match `MAP_3D_PITCH` in src/lib/radar/map-3d.ts. */
const MAP_3D_PITCH = 50;

const map = (page: Page) => page.getByTestId("rain-radar-map");
const toggle3d = (page: Page) => page.getByTestId("map-3d-toggle");

test.describe("B2: AHN-terrein", () => {
  // Multi-step 3D transition test (zoom out, toggle 3D, pitch animation,
  // zoom in with terrain loading, flatten). The sleeps are gone, so this
  // per-test time budget replaces the former sleep-paced waits — it is not a
  // retry and does not change any individual expect/assertion timeout.
  test.describe.configure({ timeout: 60_000 });

  test("2D never loads terrain tiles, even when zoomed in", async ({ page }) => {
    const counter = { count: 0 };
    await openAmsterdamOnMap(page);
    await registerTerrainTilesetMock(page, { counter });
    await zoomUntil(page, (zoom) => zoom >= TERRAIN_MIN_ZOOM, "in");
    // Positive settle: the recenter control is made visible inside the same
    // moveend handler that decides the terrain layer, so once it shows, the
    // post-zoom layer sync (the only thing that could trigger DEM requests)
    // has run at this zoom.
    await expect(page.getByTestId("map-recenter")).toBeVisible({ timeout: 15_000 });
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
    // Positive settle: the 3D transition is the pitch animation, and
    // data-map-pitch only updates on moveend — so pitch at the 3D value plus
    // no 3D-loading indicator proves the style/camera work that could have
    // triggered DEM requests is done.
    await expect(map(page)).toHaveAttribute("data-map-pitch", String(MAP_3D_PITCH), {
      timeout: 15_000,
    });
    await expect(page.getByTestId("map-3d-loading")).toHaveCount(0);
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
