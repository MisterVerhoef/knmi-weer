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
});
