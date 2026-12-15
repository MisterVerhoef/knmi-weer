import { expect, test, type Page } from "@playwright/test";

import {
  ensureWeatherDetailsVisible,
  openAmsterdamOnMap,
} from "./helpers/weather-mocks";

const map = (page: Page) => page.getByTestId("rain-radar-map");
const toggle = (page: Page) => page.getByTestId("map-3d-toggle");

async function pitchOf(page: Page) {
  return Number(await map(page).getAttribute("data-map-pitch"));
}

async function bearingOf(page: Page) {
  return Number(await map(page).getAttribute("data-map-bearing"));
}

test.describe("B1: 3D-stand", () => {
  test("2D is the default: flat, north-up, rotate gestures off", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
    await expect(map(page)).toHaveAttribute("data-map3d", "off");
    expect(await pitchOf(page)).toBe(0);

    // Keyboard rotate/tilt (Shift+arrows) does nothing in 2D.
    await page.locator(".maplibregl-canvas").focus();
    await page.keyboard.press("Shift+ArrowUp");
    await page.keyboard.press("Shift+ArrowLeft");
    await page.waitForTimeout(600);
    expect(await pitchOf(page)).toBe(0);
    expect(await bearingOf(page)).toBe(0);
  });

  test("toggle on tilts the map, radar stays loaded, mode survives a reload, off flattens", async ({
    page,
  }) => {
    await openAmsterdamOnMap(page);
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
    await expect(toggle(page)).toHaveAttribute("aria-label", "3D-weergave uit");
    await expect.poll(() => pitchOf(page), { timeout: 5_000 }).toBe(50);
    await expect(map(page)).toHaveAttribute("data-radar-frame", "loaded");
    await expect(page.getByTestId("rain-radar-frame-error")).toHaveCount(0);

    // Rotating works by keyboard in 3D.
    await page.locator(".maplibregl-canvas").focus();
    await page.keyboard.press("Shift+ArrowLeft");
    await expect.poll(() => bearingOf(page), { timeout: 5_000 }).not.toBe(0);

    await page.reload();
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "true", { timeout: 15_000 });
    await expect.poll(() => pitchOf(page), { timeout: 10_000 }).toBe(50);
    await expect(map(page)).toHaveAttribute("data-radar-frame", "loaded", { timeout: 45_000 });

    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
    await expect.poll(() => pitchOf(page), { timeout: 5_000 }).toBe(0);
    await expect.poll(() => bearingOf(page)).toBe(0);
  });

  test("active 3D button keeps its accent fill with on-accent text, also while hovered", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
    await expect(map(page)).toHaveAttribute("data-map3d", "on");

    // Pointer away from the button: on-state must paint the accent colour.
    await page.mouse.move(0, 0);
    await expect(toggle(page)).toHaveCSS("background-color", "rgb(139, 58, 18)");
    await expect(toggle(page)).toHaveCSS("color", "rgb(255, 246, 234)");

    // Pointer on the button itself: MapLibre's own
    // `.maplibregl-ctrl button:not(:disabled):hover` must not override it.
    const box = await toggle(page).boundingBox();
    expect(box).toBeTruthy();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await expect(toggle(page)).toHaveCSS("background-color", "rgb(139, 58, 18)");
    await expect(toggle(page)).toHaveCSS("color", "rgb(255, 246, 234)");
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
    await expect(map(page)).toHaveAttribute("data-map3d", "on");
  });

  test("the toggle sits in the zoom stack and is keyboard operable", async ({ page }) => {
    await openAmsterdamOnMap(page);
    const box = await toggle(page).boundingBox();
    const zoomOut = await page.locator(".maplibregl-ctrl-zoom-out").boundingBox();
    expect(box && zoomOut).toBeTruthy();
    expect(Math.abs(box!.x - zoomOut!.x)).toBeLessThan(2);
    expect(box!.y).toBeGreaterThan(zoomOut!.y);
    await toggle(page).focus();
    await page.keyboard.press("Enter");
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
  });
});

test.describe("B1: 3D-stand with prefers-reduced-motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("switching on never tilts by itself; tilting by hand works", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
    await page.waitForTimeout(800);
    expect(await pitchOf(page)).toBe(0);

    await page.locator(".maplibregl-canvas").focus();
    await page.keyboard.press("Shift+ArrowUp");
    await expect.poll(() => pitchOf(page), { timeout: 5_000 }).toBeGreaterThan(0);
  });
});

test.describe("Gemeten card follows the map's station list", () => {
  test("per-location station route fails, map has Schiphol: no 'niet beschikbaar'", async ({
    page,
  }) => {
    // Baseline mocks: /api/station returns 503, /api/stations is fresh.
    await openAmsterdamOnMap(page);
    await ensureWeatherDetailsVisible(page);
    const measured = page.getByTestId("measured-weather-card").first();
    await expect(measured).toContainText("Amsterdam/Schiphol", { timeout: 15_000 });
    await expect(page.getByTestId("station-data-notice")).toHaveCount(0);
  });
});
