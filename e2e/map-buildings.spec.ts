import { expect, test, type Page } from "@playwright/test";

import {
  openAmsterdamOnMap,
  registerTerrainTilesetMock,
} from "./helpers/weather-mocks";

/** Must match BUILDINGS_MIN_ZOOM in src/lib/radar/terrain.ts (app scale). */
const BUILDINGS_MIN_ZOOM = 14;
const TERRAIN_MIN_ZOOM = 9;

const map = (page: Page) => page.getByTestId("rain-radar-map");
const toggle3d = (page: Page) => page.getByTestId("map-3d-toggle");
const recenter = (page: Page) => page.getByTestId("map-recenter");


async function pauseRadarAnimation(page: Page) {
  const buttons = page.locator(
    '[data-testid="rain-radar-play"], [data-testid="rain-radar-mini-play"]',
  );
  const count = await buttons.count();
  for (let i = 0; i < count; i += 1) {
    const button = buttons.nth(i);
    if ((await button.isVisible()) && (await button.getAttribute("aria-pressed")) === "true") {
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "false");
      return;
    }
  }
}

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
  for (let step = 0; step < 12; step += 1) {
    if (predicate(await appZoom(page))) {
      return;
    }
    if (await button.isDisabled()) {
      break;
    }
    const before = await appZoom(page);
    await button.click();
    await expect
      .poll(async () => appZoom(page), { timeout: 3_000 })
      .not.toBe(before);
  }
  expect(
    predicate(await appZoom(page)),
    `zoom ended at ${await appZoom(page)}, direction ${direction}`,
  ).toBe(true);
}

test.describe("B3: 3D-gebouwen", () => {
  // Mobile CI spends ~27s on the 2D zoom-to-cap alone; the 3D path needs more
  // room than Playwright's 30s default.
  test.describe.configure({ timeout: 90_000 });

  test("2D stays capped at 13 and never loads building tiles", async ({ page }) => {
    const counter = { count: 0 };
    await openAmsterdamOnMap(page);
    await pauseRadarAnimation(page);
    await registerTerrainTilesetMock(page, { counter });
    const zoomIn = page.locator(".maplibregl-ctrl-zoom-in");
    await expect(async () => {
      if (!(await zoomIn.isDisabled())) {
        await zoomIn.click({ timeout: 1_000 }).catch(() => {});
      }
      await expect(zoomIn).toBeDisabled({ timeout: 1_500 });
    }).toPass({ timeout: 40_000 });
    expect(await appZoom(page)).toBe(13);
    await expect(map(page)).toHaveAttribute("data-buildings", "off");
    await expect(recenter(page)).toBeVisible();
    expect(counter.count).toBe(0);
  });

  test("3D raises the cap; buildings load from zoom 14 and drop when flattened", async ({
    page,
  }) => {
    const gebouwen = { count: 0 };
    await openAmsterdamOnMap(page);
    await pauseRadarAnimation(page);
    await page.route("**/kadaster/3d-basisvoorziening/**", async (route) => {
      const url = route.request().url();
      if (url.includes("/gebouwen/")) {
        gebouwen.count += 1;
      }
      const tileset = {
        asset: { version: "1.1" },
        geometricError: 1,
        root: {
          boundingVolume: { box: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1] },
          geometricError: 0,
          refine: "REPLACE",
        },
      };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(tileset),
      });
    });

    await toggle3d(page).click();
    await expect(toggle3d(page)).toHaveAttribute("aria-pressed", "true");

    await zoomUntil(page, (zoom) => zoom >= TERRAIN_MIN_ZOOM && zoom < BUILDINGS_MIN_ZOOM, "in");
    await expect(map(page)).toHaveAttribute("data-terrain", "on");
    await expect(map(page)).toHaveAttribute("data-buildings", "off");
    await page.waitForTimeout(400);
    const beforeBuildings = gebouwen.count;

    await zoomUntil(page, (zoom) => zoom >= BUILDINGS_MIN_ZOOM, "in");
    expect(await appZoom(page)).toBeGreaterThanOrEqual(BUILDINGS_MIN_ZOOM);
    expect(await appZoom(page)).toBeLessThanOrEqual(16);
    await expect(map(page)).toHaveAttribute("data-buildings", "on", { timeout: 10_000 });
    await expect.poll(() => gebouwen.count, { timeout: 10_000 }).toBeGreaterThan(beforeBuildings);
    await expect(map(page)).toHaveAttribute("data-radar-frame", "loaded");
    await expect(page.getByTestId("rain-radar-frame-error")).toHaveCount(0);
    await expect(recenter(page)).toBeVisible();

    await toggle3d(page).click();
    await expect(toggle3d(page)).toHaveAttribute("aria-pressed", "false");
    await expect.poll(async () => appZoom(page)).toBeLessThanOrEqual(13);
    await expect(map(page)).toHaveAttribute("data-buildings", "off");
  });

  test("'Terug naar locatie' recentres on the chosen place at zoom 9+", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await toggle3d(page).click();
    await zoomUntil(page, (zoom) => zoom >= TERRAIN_MIN_ZOOM, "in");
    await expect(recenter(page)).toBeVisible();
    // Pan away from Amsterdam with the zoom buttons' map (drag if needed).
    const canvas = page.locator(".maplibregl-canvas");
    const box = await canvas.boundingBox();
    expect(box).toBeTruthy();
    await page.mouse.move(box!.x + box!.width * 0.5, box!.y + box!.height * 0.4);
    await page.mouse.down();
    await page.mouse.move(box!.x + box!.width * 0.2, box!.y + box!.height * 0.4, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(500);
    const markerLat = Number(await map(page).getAttribute("data-map-marker-lat"));
    const awayLat = Number(await map(page).getAttribute("data-map-center-lat"));
    // If the drag didn't move, the button should still work (ease is a no-op).
    await recenter(page).click();
    await expect
      .poll(async () => Number(await map(page).getAttribute("data-map-center-lat")), {
        timeout: 5_000,
      })
      .toBeCloseTo(markerLat, 2);
    void awayLat;
  });
});
