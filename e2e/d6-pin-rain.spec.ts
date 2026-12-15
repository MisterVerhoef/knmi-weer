import { expect, test } from "@playwright/test";

import { openAmsterdamOnMap } from "./helpers/weather-mocks";

/**
 * D6 S3: regen op de pin gelezen uit de radarframe-pixel.
 *
 * De fixture e2e/fixtures/radar-frame.png (256×256) is transparant op de pin
 * (52.37, 4.9 → pixel 115,135); het 3×3-venster vangt één randpixel
 * (80,120,220, a=160), dat op kwadraatsafstand 5578 (> 60²) van elke
 * palettekleur ligt → "unknown". Alle frames zijn dezelfde fixture en
 * "unknown" telt als droog, dus de headline is «Geen regen verwacht».
 */
test.describe("D6 S3: regen op de pin uit de radarframe-pixel", () => {
  test("pin-rain wordt gesampled uit de frames en matcht de fixturepixel", async ({ page }) => {
    await openAmsterdamOnMap(page);

    const section = page.locator("[data-pin-rain-now]");
    await expect(section).toHaveCount(1);

    // Wacht tot alle frames (nu + verwachting) gesampled zijn: de headline
    // is null zolang er frames fehlen.
    await expect(section).not.toHaveAttribute("data-pin-rain-headline", "", {
      timeout: 45_000,
    });
    await expect(section).toHaveAttribute("data-pin-rain-now", "unknown");
    await expect(section).toHaveAttribute("data-pin-rain-headline", "Geen regen verwacht");
  });
});
