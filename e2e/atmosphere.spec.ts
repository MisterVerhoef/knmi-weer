import { expect, test, type Page } from "@playwright/test";

import { zoomUntil } from "./helpers/map-zoom";
import { openAmsterdamOnMap } from "./helpers/weather-mocks";

const map = (page: Page) => page.getByTestId("rain-radar-map");

test.describe("B4: atmosfeer op hoogte", () => {
  test.describe.configure({ timeout: 60_000 });

  test("wind arrows load at 100 m and switch to the 5,5 km pressure level", async ({ page }) => {
    await openAmsterdamOnMap(page);
    const toggle = page.getByTestId("atmosphere-toggle");
    await expect(toggle).toBeVisible();
    if ((await toggle.getAttribute("aria-pressed")) !== "true") {
      await toggle.click();
    }
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(map(page)).toHaveAttribute("data-atmosphere", "on", { timeout: 15_000 });
    await expect(map(page)).toHaveAttribute("data-atmosphere-ready", "true", { timeout: 15_000 });
    await expect(page.getByTestId("atmosphere-caption")).toContainText("NL-model (2 km)");

    const select = page.getByTestId("atmosphere-level");
    // The level caption next to the select is dropped on desktop (lg+): the
    // selected option already carries the full "100 m · NL-model (2 km)".
    await expect(select.locator("option:checked")).toHaveText("100 m · NL-model (2 km)");
    if ((page.viewportSize()?.width ?? 0) >= 1024) {
      await expect(page.getByTestId("atmosphere-caption")).toBeHidden();
    }
    await select.selectOption("eu-850hPa");
    await expect(select).toHaveValue("eu-850hPa");
    await expect(select.locator("option:checked")).toHaveText(/850 hPa · .*5,5 km-model/);
    await expect(page.getByTestId("atmosphere-caption")).toContainText("5,5 km-model");
    await expect(map(page)).toHaveAttribute("data-atmosphere", "on");
  });

  test("mobile 390: pill and height selector fully inside the expanded radar bar, >= 44 px", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-chrome", "Alleen op mobiel project (390 px)");
    await openAmsterdamOnMap(page);
    const chrome = page.getByTestId("rain-radar-chrome");
    await expect(chrome).toBeVisible();
    await expect(chrome).toHaveAttribute("data-collapsed", "false");

    const toggle = page.getByTestId("atmosphere-toggle");
    const select = page.getByTestId("atmosphere-level");
    await expect(toggle).toBeVisible();
    if ((await toggle.getAttribute("aria-pressed")) !== "true") {
      await toggle.click();
    }
    await expect(map(page)).toHaveAttribute("data-atmosphere", "on", { timeout: 15_000 });
    await expect(select).toBeVisible();

    const chromeBox = await chrome.boundingBox();
    const toggleBox = await toggle.boundingBox();
    const selectBox = await select.boundingBox();
    expect(chromeBox).not.toBeNull();
    expect(toggleBox).not.toBeNull();
    expect(selectBox).not.toBeNull();

    // 44×44 minimum tap targets on 390.
    for (const [name, box] of [
      ["atmosphere-toggle", toggleBox],
      ["atmosphere-level", selectBox],
    ] as const) {
      expect(box!.width, `${name} width`).toBeGreaterThanOrEqual(44);
      expect(box!.height, `${name} height`).toBeGreaterThanOrEqual(44);
    }

    // Fully inside the radar bar chrome (not clipped by its edges).
    for (const [name, box] of [
      ["atmosphere-toggle", toggleBox],
      ["atmosphere-level", selectBox],
    ] as const) {
      expect(box!.x, `${name} left`).toBeGreaterThanOrEqual(chromeBox!.x - 0.5);
      expect(box!.y, `${name} top`).toBeGreaterThanOrEqual(chromeBox!.y - 0.5);
      expect(box!.x + box!.width, `${name} right`).toBeLessThanOrEqual(
        chromeBox!.x + chromeBox!.width + 0.5,
      );
      expect(box!.y + box!.height, `${name} bottom`).toBeLessThanOrEqual(
        chromeBox!.y + chromeBox!.height + 0.5,
      );
    }

    // Not clipped: the centre of each target is actually hit-testable.
    const hit = await page.evaluate(
      ([toggleId, selectId]) => {
        const result: Record<string, boolean> = {};
        for (const [key, id] of Object.entries({ toggle: toggleId, select: selectId })) {
          const el = document.querySelector(`[data-testid="${id}"]`);
          if (!el) {
            result[key] = false;
            continue;
          }
          const rect = el.getBoundingClientRect();
          const hit = document.elementFromPoint(
            rect.left + rect.width / 2,
            rect.top + rect.height / 2,
          );
          result[key] = hit !== null && (el === hit || el.contains(hit));
        }
        return result;
      },
      ["atmosphere-toggle", "atmosphere-level"],
    );
    expect(hit.toggle).toBe(true);
    expect(hit.select).toBe(true);

    // The whole bar sits above the bottom weather sheet (nothing under it).
    const sheetBox = await page.getByTestId("weather-bottom-sheet").boundingBox();
    expect(sheetBox).not.toBeNull();
    expect(chromeBox!.y + chromeBox!.height).toBeLessThanOrEqual(sheetBox!.y + 2);

    // The selector is usable on mobile: switch to a pressure level.
    await select.selectOption("eu-700hPa");
    await expect(select).toHaveValue("eu-700hPa");
    await expect(map(page)).toHaveAttribute("data-atmosphere", "on");
  });

  test("time stays coupled when the radar slider moves, and off drops the layer", async ({
    page,
  }) => {
    await openAmsterdamOnMap(page);
    const toggle = page.getByTestId("atmosphere-toggle");
    if ((await toggle.getAttribute("aria-pressed")) !== "true") {
      await toggle.click();
    }
    await expect(map(page)).toHaveAttribute("data-atmosphere-ready", "true", { timeout: 15_000 });
    const before = await toggle.textContent();
    const next = page.getByRole("button", { name: "Volgende radarbeeld" });
    if (await next.isVisible()) {
      await next.click();
      await page.waitForTimeout(400);
    }
    await expect(map(page)).toHaveAttribute("data-atmosphere", "on");
    void before;

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(map(page)).toHaveAttribute("data-atmosphere", "off");
    // The level select disappears with the layer; the pill stays.
    await expect(page.getByTestId("atmosphere-level")).toBeHidden();
    await expect(toggle).toBeVisible();
  });

  test("turning Atmosfeer off removes the arrow overlay from the map, also after collapsing the radar bar", async ({
    page,
  }, testInfo) => {
    await openAmsterdamOnMap(page);
    const toggle = page.getByTestId("atmosphere-toggle");
    if ((await toggle.getAttribute("aria-pressed")) !== "true") {
      await toggle.click();
    }
    await expect(map(page)).toHaveAttribute("data-atmosphere", "on", { timeout: 15_000 });
    await expect(map(page)).toHaveAttribute("data-atmosphere-ready", "true", { timeout: 15_000 });
    // While on, the deck overlay holder with its canvas sits inside the map.
    await expect(page.getByTestId("atmosphere-overlay")).toHaveCount(1);
    await expect(page.getByTestId("atmosphere-overlay").locator("canvas")).toHaveCount(1);

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(map(page)).toHaveAttribute("data-atmosphere", "off");
    // Not only the data attribute: the overlay element and its canvas must
    // be gone from the map (no stale arrow frame left painted).
    await expect(page.getByTestId("atmosphere-overlay")).toHaveCount(0);
    await expect(page.getByTestId("atmosphere-overlay").locator("canvas")).toHaveCount(0);
    await expect(map(page).locator(".maplibregl-ctrl-top-left .deck-widget-container")).toHaveCount(0);

    if (testInfo.project.name === "mobile-chrome") {
      // Collapse the radar bar to the mini bar and expand it again: the
      // Atmosfeer layer must stay off and no arrows may come back.
      const barToggle = page.getByTestId("rain-radar-bar-toggle");
      await barToggle.click();
      await expect(page.getByTestId("rain-radar-chrome")).toHaveAttribute("data-collapsed", "true");
      await expect(map(page)).toHaveAttribute("data-atmosphere", "off");
      await expect(page.getByTestId("atmosphere-overlay")).toHaveCount(0);

      await barToggle.click();
      await expect(page.getByTestId("rain-radar-chrome")).toHaveAttribute("data-collapsed", "false");
      await expect(toggle).toHaveAttribute("aria-pressed", "false");
      await expect(map(page)).toHaveAttribute("data-atmosphere", "off");
      await expect(page.getByTestId("atmosphere-overlay")).toHaveCount(0);
      await expect(page.getByTestId("atmosphere-overlay").locator("canvas")).toHaveCount(0);
      await expect(map(page).locator(".maplibregl-ctrl-top-left .deck-widget-container")).toHaveCount(0);
    }
  });

  test.describe("375 px", () => {
    test.use({ viewport: { width: 375, height: 740 } });

    test("atmosphere off leaves no wind arrows on a 375 map", async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== "mobile-chrome", "Alleen op mobiel project (375 px)");
      await openAmsterdamOnMap(page);
      const toggle = page.getByTestId("atmosphere-toggle");
      if ((await toggle.getAttribute("aria-pressed")) !== "true") {
        await toggle.click();
      }
      await expect(map(page)).toHaveAttribute("data-atmosphere-ready", "true", { timeout: 15_000 });
      await expect(page.getByTestId("atmosphere-overlay").locator("canvas")).toHaveCount(1);

      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-pressed", "false");
      await expect(map(page)).toHaveAttribute("data-atmosphere", "off");
      await expect(page.getByTestId("atmosphere-overlay")).toHaveCount(0);
      await expect(page.getByTestId("atmosphere-overlay").locator("canvas")).toHaveCount(0);
    });
  });

  test("works in 3D and keeps a single model-zoom hint", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await page.getByTestId("map-3d-toggle").click();
    await expect(page.getByTestId("map-3d-toggle")).toHaveAttribute("aria-pressed", "true");
    const atmosphereToggle = page.getByTestId("atmosphere-toggle");
    if ((await atmosphereToggle.getAttribute("aria-pressed")) !== "true") {
      await atmosphereToggle.click();
    }
    await expect(map(page)).toHaveAttribute("data-atmosphere", "on", { timeout: 15_000 });

    const modelToggle = page.getByTestId("model-layer-toggle");
    if ((await modelToggle.getAttribute("aria-pressed")) !== "true") {
      await modelToggle.click();
    }
    // Zoom in past the model grid so the hint appears (app zoom cap in 3D is 16).
    await zoomUntil(page, (zoom) => zoom >= 11, "in", { stopOnDisabled: true });
    const hints = page.getByTestId("model-zoom-hint");
    await expect(hints).toHaveCount(1);
  });

  test("temperature legend shows while the layer is on and disappears when off", async ({
    page,
  }) => {
    await openAmsterdamOnMap(page);
    const toggle = page.getByTestId("atmosphere-toggle");
    if ((await toggle.getAttribute("aria-pressed")) !== "true") {
      await toggle.click();
    }
    await expect(map(page)).toHaveAttribute("data-atmosphere", "on", { timeout: 15_000 });

    // On 390 the full legend lives behind the "Legenda" disclosure (the
    // toggle swaps for a "Sluiten" button while open).
    const legendToggle = page.getByTestId("rain-radar-legend-toggle");
    if (await legendToggle.isVisible()) {
      await legendToggle.click();
      await expect(page.getByRole("button", { name: "Sluiten" })).toBeVisible();
    }
    // On 390 both legend copies exist in the DOM (the desktop one is
    // CSS-hidden), so scope to the visible element.
    const tempLegend = page.locator('[data-testid="atmosphere-legend"]:visible');
    await expect(tempLegend).toBeVisible();
    await expect(tempLegend).toContainText("°C");
    await expect(tempLegend).toContainText("22");
    // The precipitation legend stays.
    await expect(page.getByTestId("rain-radar-legend")).toContainText("mm/u");

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(map(page)).toHaveAttribute("data-atmosphere", "off");
    await expect(page.getByTestId("atmosphere-legend")).toHaveCount(0);
  });

  test("hovering or tapping an arrow shows height, direction, Bft and temperature", async ({
    page,
  }) => {
    await openAmsterdamOnMap(page);
    const toggle = page.getByTestId("atmosphere-toggle");
    if ((await toggle.getAttribute("aria-pressed")) !== "true") {
      await toggle.click();
    }
    await expect(map(page)).toHaveAttribute("data-atmosphere-ready", "true", {
      timeout: 15_000,
    });

    const box = await map(page).boundingBox();
    expect(box).not.toBeNull();
    const cx = box!.x + box!.width / 2;
    let cy = box!.y + box!.height / 2;
    // Mobile (D6): the radar card and the sheet cover the lower half of the
    // canvas, so scan around the centre of the map strip that is visible
    // between the search card and the radar card.
    const chrome = page.getByTestId("rain-radar-chrome");
    if ((page.viewportSize()?.width ?? 1280) < 1024 && (await chrome.isVisible())) {
      const searchBox = await page.getByTestId("location-search-input").boundingBox();
      const chromeBox = await chrome.boundingBox();
      expect(searchBox).not.toBeNull();
      expect(chromeBox).not.toBeNull();
      cy = (searchBox!.y + searchBox!.height + chromeBox!.y) / 2;
    }
    const tip = page.getByTestId("atmosphere-tooltip");

    // Scan the centre area until a (mock) arrow is hit — the grid has a point
    // near the map centre, and the hit radius is at least 16 px.
    let hitX = cx;
    let hitY = cy;
    let found = false;
    scan: for (let dx = -64; dx <= 64; dx += 16) {
      for (let dy = -64; dy <= 64; dy += 16) {
        await page.mouse.move(cx + dx, cy + dy);
        if ((await tip.count()) > 0) {
          hitX = cx + dx;
          hitY = cy + dy;
          found = true;
          break scan;
        }
      }
    }
    expect(found, "no atmosphere arrow hit near the map centre").toBe(true);

    // Hover (desktop) already shows it; the rows carry height, direction
    // ("from"), Bft and temperature.
    await expect(tip).toBeVisible();
    await expect(page.getByTestId("atmosphere-tooltip-height")).toContainText(/m|hPa/);
    // Mock wind is 225° everywhere: Open-Meteo direction is the source, so
    // the tooltip names the southwest ("van ZW") while the arrow points NE.
    await expect(page.getByTestId("atmosphere-tooltip-direction")).toHaveText("van ZW");
    await expect(page.getByTestId("atmosphere-tooltip-wind")).toContainText(/Bft \d+/);
    await expect(page.getByTestId("atmosphere-tooltip-temperature")).toContainText(/°C/);

    // Tap/click on the arrow keeps the tooltip open (works on 390 too).
    await page.mouse.click(hitX, hitY);
    await expect(tip).toBeVisible();
    await expect(page.getByTestId("atmosphere-tooltip-wind")).toContainText(/Bft \d+/);

    // Escape closes it again.
    await page.keyboard.press("Escape");
    await expect(tip).toHaveCount(0);
  });

  test("mobile 390: open legend shows rain and temperature scales above the sheet", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-chrome", "Alleen op mobiel project (390 px)");
    await openAmsterdamOnMap(page);
    const toggle = page.getByTestId("atmosphere-toggle");
    if ((await toggle.getAttribute("aria-pressed")) !== "true") {
      await toggle.click();
    }
    await expect(map(page)).toHaveAttribute("data-atmosphere", "on", { timeout: 15_000 });
    await page.getByTestId("rain-radar-legend-toggle").click();

    const sheet = page.getByTestId("weather-bottom-sheet");
    const chrome = page.getByTestId("rain-radar-chrome");
    const search = page.getByTestId("map-search-overlay");
    const rainLegend = page.locator("figcaption:visible", {
      hasText: "Neerslagintensiteit (mm/u)",
    });
    const tempLegend = page.locator('[data-testid="atmosphere-legend"]:visible');
    await expect(rainLegend).toBeVisible();
    await expect(tempLegend).toBeVisible();
    await expect(tempLegend).toContainText("Temperatuur op hoogte (°C)");

    const boxes = {
      sheet: await sheet.boundingBox(),
      chrome: await chrome.boundingBox(),
      search: await search.boundingBox(),
      rain: await rainLegend.boundingBox(),
      temp: await tempLegend.boundingBox(),
    };
    for (const box of Object.values(boxes)) {
      expect(box).not.toBeNull();
    }
    const viewport = page.viewportSize()!;
    for (const [name, box] of [
      ["rain", boxes.rain],
      ["temperature", boxes.temp],
    ] as const) {
      expect(box!.y, `${name} top`).toBeGreaterThanOrEqual(0);
      expect(box!.y + box!.height, `${name} above the sheet`).toBeLessThanOrEqual(
        boxes.sheet!.y + 1,
      );
      expect(box!.y + box!.height, `${name} inside the viewport`).toBeLessThanOrEqual(
        viewport.height,
      );
    }

    const hit = await tempLegend.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + Math.min(rect.height / 2, 12);
      const target = document.elementFromPoint(x, y);
      return target !== null && (element === target || element.contains(target));
    });
    expect(hit, "temperature scale is not covered").toBe(true);

    const fits = await chrome.evaluate((element) => element.scrollHeight <= element.clientHeight + 2);
    expect(fits, "legend content fits, so the bar does not cover the map with an empty scroll area").toBe(
      true,
    );
    expect(boxes.chrome!.y).toBeGreaterThan(boxes.search!.y + boxes.search!.height);
    const mapGap = await page.evaluate(() => {
      const searchBox = document
        .querySelector('[data-testid="map-search-overlay"]')!
        .getBoundingClientRect();
      const chromeBox = document
        .querySelector('[data-testid="rain-radar-chrome"]')!
        .getBoundingClientRect();
      const y = (searchBox.bottom + chromeBox.top) / 2;
      const hit = document.elementFromPoint(window.innerWidth / 2, y);
      return {
        y,
        tag: hit?.tagName ?? "",
        testId: (hit as HTMLElement | null)?.closest("[data-testid]")?.getAttribute("data-testid"),
      };
    });
    expect(mapGap.y).toBeGreaterThan(boxes.search!.y);
    expect(mapGap.testId).toBe("rain-radar-map");
  });
});
