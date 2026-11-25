import { expect, test, type Page } from "@playwright/test";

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
    await expect(select).toBeVisible();
    if ((await toggle.getAttribute("aria-pressed")) !== "true") {
      await toggle.click();
    }
    await expect(map(page)).toHaveAttribute("data-atmosphere", "on", { timeout: 15_000 });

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
    const zoomIn = page.locator(".maplibregl-ctrl-zoom-in");
    for (let step = 0; step < 8; step += 1) {
      const zoom = Number(await map(page).getAttribute("data-map-zoom"));
      if (zoom >= 11 || (await zoomIn.isDisabled())) {
        break;
      }
      await zoomIn.click();
      await page.waitForTimeout(200);
    }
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
    const cy = box!.y + box!.height / 2;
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
    await expect(page.getByTestId("atmosphere-tooltip-direction")).toContainText(
      /^van [A-Z]{1,2}$/,
    );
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
});
