import { expect, type Page } from "@playwright/test";

/**
 * Deterministic zoom helpers for map specs.
 *
 * `data-map-zoom` on the rain-radar-map container is only updated on
 * MapLibre's `moveend`, in the same handler that recomputes the terrain /
 * buildings layers. So polling that attribute is both the settle signal for
 * a zoom animation and proof that the post-zoom layer sync has run. Every
 * step here is a web-first assertion — never a sleep.
 */

/** Generous per-step timeout: one zoom animation, even under heavy CPU load. */
const STEP_TIMEOUT_MS = 15_000;
const MAX_STEPS = 20;

const map = (page: Page) => page.getByTestId("rain-radar-map");

export async function appZoom(page: Page): Promise<number> {
  return Number(await map(page).getAttribute("data-map-zoom"));
}

function zoomButton(page: Page, direction: "in" | "out") {
  return direction === "in"
    ? page.locator(".maplibregl-ctrl-zoom-in")
    : page.locator(".maplibregl-ctrl-zoom-out");
}

/**
 * One zoom step: click the control, then wait for `data-map-zoom` to reach
 * the expected next value. MapLibre's zoomIn/zoomOut step exactly 1 (app
 * scale), and Math.round(z + 1) === Math.round(z) + 1, so the expected value
 * is always `before ± 1`.
 */
export async function zoomBy(page: Page, direction: "in" | "out"): Promise<void> {
  const before = await appZoom(page);
  const expected = before + (direction === "in" ? 1 : -1);
  await zoomButton(page, direction).click();
  await expect
    .poll(async () => appZoom(page), { timeout: STEP_TIMEOUT_MS })
    .toBe(expected);
}

/**
 * Click the zoom control until `predicate` holds on the settled app zoom.
 * Fails with a clear message if the button is disabled (zoom cap) first,
 * unless `stopOnDisabled` is set — then a disabled button is a clean stop.
 */
export async function zoomUntil(
  page: Page,
  predicate: (zoom: number) => boolean,
  direction: "in" | "out",
  options: { stopOnDisabled?: boolean } = {},
): Promise<void> {
  const button = zoomButton(page, direction);
  for (let step = 0; step < MAX_STEPS; step += 1) {
    const zoom = await appZoom(page);
    if (predicate(zoom)) {
      return;
    }
    if (await button.isDisabled()) {
      if (options.stopOnDisabled) {
        return;
      }
      throw new Error(
        `zoom-${direction} button is disabled (zoom cap) at app zoom ${zoom} before the predicate held`,
      );
    }
    await zoomBy(page, direction);
  }
  const zoom = await appZoom(page);
  expect(
    predicate(zoom),
    `zoom ended at app zoom ${zoom}, direction ${direction} (button disabled: ${await button.isDisabled()})`,
  ).toBe(true);
}
