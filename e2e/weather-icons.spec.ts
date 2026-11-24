import { expect, test } from "@playwright/test";

import { openAmsterdamOnMap } from "./helpers/weather-mocks";

/** Weather pictogram next to the temperature on station and model markers. */
test.describe("weather pictograms on map markers", () => {
  test("station chips show the model weather picture, named in the aria-label", async ({
    page,
  }, testInfo) => {
    await openAmsterdamOnMap(page);
    const withIcon = page.locator(
      '[data-testid="station-marker"].station-marker--chip:not(.station-marker--hidden):not([data-condition=""])',
    );
    await expect(withIcon.first()).toBeVisible({ timeout: 15_000 });
    const marker = withIcon.first();
    await expect(marker.getByTestId("station-marker-icon").locator("svg")).toHaveCount(1);
    await expect(marker).toHaveAttribute("aria-label", /°C, volgens model [a-z]/);
    const glyph = await marker.getAttribute("data-condition");
    expect([
      "sun",
      "moon",
      "partly-cloudy-day",
      "partly-cloudy-night",
      "cloudy",
      "fog",
      "drizzle",
      "rain",
      "showers-day",
      "showers-night",
      "snow",
      "thunder",
    ]).toContain(glyph);

    // Compact: the icon does not make the chip taller than before (24 px, or
    // the 32 px tap target on touch screens), and is readable.
    const box = await marker.boundingBox();
    expect(box!.height).toBeLessThanOrEqual(testInfo.project.name === "mobile-chrome" ? 33 : 25);
    const iconBox = await marker.getByTestId("station-marker-icon").boundingBox();
    expect(iconBox!.width).toBeGreaterThanOrEqual(15);

    // The shared collision layout still keeps visible chips apart.
    const boxes = await page
      .locator('[data-testid="station-marker"]:not(.station-marker--hidden)')
      .evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return { l: r.left, t: r.top, r: r.right, b: r.bottom };
        }),
      );
    const overlaps = [];
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        if (a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1) {
          overlaps.push([i, j]);
        }
      }
    }
    expect(overlaps).toEqual([]);

    // The popover names the picture and its source for sighted users too.
    await marker.click();
    const row = page.getByTestId("station-popover-condition");
    await expect(row).toContainText("Weerbeeld (model)");
    await expect(row.locator("svg")).toHaveCount(1);
  });

  test("model grid labels carry a pictogram too", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await page.getByTestId("model-layer-toggle").click();
    const label = page
      .locator('[data-testid="model-grid-label"]:not(.model-grid-label--hidden)')
      .first();
    await expect(label).toBeVisible({ timeout: 10_000 });
    await expect(label.locator(".model-grid-label__icon svg")).toHaveCount(1);
    await expect(label).toHaveText(/^-?\d+°$/);
    await expect(label).toHaveAttribute("title", /°, .+ \(model\)$/);
  });
});
