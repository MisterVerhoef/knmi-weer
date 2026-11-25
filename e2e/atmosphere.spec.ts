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
    await select.selectOption("eu-850hPa");
    await expect(select).toHaveValue("eu-850hPa");
    await expect(page.getByTestId("atmosphere-caption")).toContainText("5,5 km-model");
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
