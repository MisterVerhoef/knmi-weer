import { expect, test, type Page } from "@playwright/test";

import {
  ensureWeatherDetailsVisible,
  openAmsterdamOnMap,
  registerBaselineMocks,
  registerModelGridMock,
  type MockModelGridOptions,
} from "./helpers/weather-mocks";

/** Open the map with a custom model-grid mock (route registered after the baseline). */
async function openAmsterdamWithGrid(page: Page, grid: MockModelGridOptions) {
  await registerBaselineMocks(page);
  await registerModelGridMock(page, { grid });
  await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
  await expect(page.getByTestId("rain-radar-map")).toHaveAttribute(
    "data-radar-frame",
    "loaded",
    { timeout: 45_000 },
  );
  await expect(page.getByTestId("station-marker").first()).toBeAttached({ timeout: 15_000 });
}

/** Glyphs that must never appear at night. */
const DAY_ONLY_GLYPHS = ["sun", "partly-cloudy-day", "showers-day"];

/** All data-condition glyphs currently on the map (station markers + grid labels). */
async function allMarkerGlyphs(page: Page): Promise<string[]> {
  return page
    .locator('[data-testid="station-marker"], [data-testid="model-grid-label"]')
    .evaluateAll((elements) =>
      elements
        .map((element) => (element as HTMLElement).dataset.condition ?? "")
        .filter((glyph) => glyph !== ""),
    );
}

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
    // Mobile (D6): the weather plate may sit over a chip near the place;
    // test the first chip that is not covered by an overlay.
    const uncovered = await withIcon.evaluateAll((els) =>
      els.findIndex((el) => {
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return hit !== null && el.contains(hit);
      }),
    );
    expect(uncovered, "minstens één stationschip is niet bedekt").toBeGreaterThanOrEqual(0);
    const marker = withIcon.nth(uncovered);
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

    // The popover names the picture, its model hour and its source for sighted users too.
    await marker.click();
    const row = page.getByTestId("station-popover-condition");
    await expect(row.locator("dt")).toHaveText(/^Weerbeeld \(model, \d{2}:\d{2}\)$/);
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

  test("no sun at night: a night grid with clear skies shows moons, never suns", async ({
    page,
  }) => {
    await openAmsterdamWithGrid(page, {
      forceNight: true,
      // Clear-sky codes only (0/1/2): day glyphs would be sun / partly-cloudy-day.
      weatherCodeFor: (_latitude, _longitude, index) => [0, 1, 2][index % 3]!,
    });
    await page.getByTestId("model-layer-toggle").click();
    await expect(page.getByTestId("model-grid-label").first()).toBeAttached({ timeout: 10_000 });

    // Every station chip and grid label on the map respects night.
    await expect
      .poll(async () => {
        const glyphs = await allMarkerGlyphs(page);
        return glyphs.length > 0 &&
          glyphs.every((glyph) => !DAY_ONLY_GLYPHS.includes(glyph)) &&
          glyphs.some((glyph) => glyph === "moon" || glyph === "partly-cloudy-night")
          ? glyphs
          : null;
      }, { timeout: 15_000 })
      .not.toBeNull();
  });

  test("the station nearest Amsterdam shows the same condition as the Nu card", async ({
    page,
  }) => {
    await openAmsterdamOnMap(page);
    await ensureWeatherDetailsVisible(page);
    const nuCondition = (
      await page.getByTestId("weather-description").textContent()
    )?.trim();
    expect(nuCondition).toBeTruthy();

    // Open the popover of Schiphol, the station nearest Amsterdam.
    const schiphol = page.locator(
      '[data-testid="station-marker"][data-station-id="0-20000-0-06240"]',
    );
    await expect(schiphol).toBeVisible({ timeout: 15_000 });
    const width = page.viewportSize()?.width ?? 1280;
    if (width >= 1024) {
      await schiphol.click();
    } else {
      // The sheet can cover the marker on small viewports: same handler via DOM.
      await schiphol.dispatchEvent("click");
    }
    const row = page.getByTestId("station-popover-condition");
    await expect(row).toBeVisible();
    // The map must not contradict the "Nu · Amsterdam" card.
    await expect(row.locator(".station-popover__condition")).toHaveText(nuCondition!);
  });
});
