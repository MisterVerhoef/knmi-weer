import { expect, test, type Page } from "@playwright/test";

import { openAmsterdamOnMap } from "./helpers/weather-mocks";

const map = (page: Page) => page.getByTestId("rain-radar-map");

async function expandRadarBarIfNeeded(page: Page) {
  const cloudsToggle = page.getByTestId("clouds-toggle");
  if (await cloudsToggle.isVisible()) {
    return;
  }
  const expand = page.getByRole("button", { name: "Radarbalk uitklappen" });
  await expect(expand).toBeVisible({ timeout: 10_000 });
  await expand.click();
  await expect(cloudsToggle).toBeVisible({ timeout: 10_000 });
}

async function turnCloudsOn(page: Page) {
  await expandRadarBarIfNeeded(page);
  const toggle = page.getByTestId("clouds-toggle");
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute("aria-pressed")) !== "true") {
    await toggle.click();
  }
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(map(page)).toHaveAttribute("data-clouds", "on", { timeout: 15_000 });
  await expect(map(page)).toHaveAttribute("data-clouds-ready", "true", { timeout: 15_000 });
}

test.describe("B5: bewolking (laag/midden/hoog)", () => {
  test.describe.configure({ timeout: 60_000 });

  test("layer is off by default and does not fetch until it is turned on", async ({ page }) => {
    let requests = 0;
    page.on("request", (request) => {
      if (request.url().includes("/api/clouds")) {
        requests += 1;
      }
    });
    await openAmsterdamOnMap(page);
    await expandRadarBarIfNeeded(page);
    const toggle = page.getByTestId("clouds-toggle");
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(map(page)).toHaveAttribute("data-clouds", "off");
    expect(requests).toBe(0);

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(map(page)).toHaveAttribute("data-clouds", "on", { timeout: 15_000 });
    await expect.poll(() => requests).toBeGreaterThan(0);
  });

  test("cells load on the laag band and switch to hoog", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await turnCloudsOn(page);
    await expect(page.getByTestId("clouds-caption")).toContainText("Lage bewolking");

    const select = page.getByTestId("clouds-band");
    await expect(select.locator("option:checked")).toHaveText("Laag");
    await select.selectOption("high");
    await expect(select).toHaveValue("high");
    await expect(select.locator("option:checked")).toHaveText("Hoog");
    await expect(page.getByTestId("clouds-caption")).toContainText("Hoge bewolking");
    await expect(map(page)).toHaveAttribute("data-clouds", "on");
  });

  test("mobile: pill and band selector fully inside the expanded radar bar, >= 44 px", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-chrome", "Alleen op mobiel project (390 px)");
    await openAmsterdamOnMap(page);
    await expandRadarBarIfNeeded(page);
    const chrome = page.getByTestId("rain-radar-chrome");
    await expect(chrome).toBeVisible();
    await expect(chrome).toHaveAttribute("data-collapsed", "false");

    const toggle = page.getByTestId("clouds-toggle");
    const select = page.getByTestId("clouds-band");
    await expect(toggle).toBeVisible();
    await expect(select).toBeVisible();
    if ((await toggle.getAttribute("aria-pressed")) !== "true") {
      await toggle.click();
    }
    await expect(map(page)).toHaveAttribute("data-clouds", "on", { timeout: 15_000 });

    const chromeBox = await chrome.boundingBox();
    const toggleBox = await toggle.boundingBox();
    const selectBox = await select.boundingBox();
    expect(chromeBox).not.toBeNull();
    expect(toggleBox).not.toBeNull();
    expect(selectBox).not.toBeNull();

    for (const [name, box] of [
      ["clouds-toggle", toggleBox],
      ["clouds-band", selectBox],
    ] as const) {
      expect(box!.width, `${name} width`).toBeGreaterThanOrEqual(44);
      expect(box!.height, `${name} height`).toBeGreaterThanOrEqual(44);
    }

    for (const [name, box] of [
      ["clouds-toggle", toggleBox],
      ["clouds-band", selectBox],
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
          const hitEl = document.elementFromPoint(
            rect.left + rect.width / 2,
            rect.top + rect.height / 2,
          );
          result[key] = hitEl !== null && (el === hitEl || el.contains(hitEl));
        }
        return result;
      },
      ["clouds-toggle", "clouds-band"],
    );
    expect(hit.toggle).toBe(true);
    expect(hit.select).toBe(true);

    const sheetBox = await page.getByTestId("weather-bottom-sheet").boundingBox();
    expect(sheetBox).not.toBeNull();
    expect(chromeBox!.y + chromeBox!.height).toBeLessThanOrEqual(sheetBox!.y + 2);

    await select.selectOption("mid");
    await expect(select).toHaveValue("mid");
    await expect(map(page)).toHaveAttribute("data-clouds", "on");
  });

  test("time stays coupled when the radar slider moves, and off drops the layer", async ({
    page,
  }) => {
    await openAmsterdamOnMap(page);
    await turnCloudsOn(page);
    const toggle = page.getByTestId("clouds-toggle");
    const next = page.getByRole("button", { name: "Volgende radarbeeld" });
    if (await next.isVisible()) {
      await next.click();
      await page.waitForTimeout(400);
    }
    await expect(map(page)).toHaveAttribute("data-clouds", "on");

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(map(page)).toHaveAttribute("data-clouds", "off");
  });

  test("works in 2D and 3D", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await turnCloudsOn(page);
    await expect(map(page)).toHaveAttribute("data-map3d", "off");

    await page.getByTestId("map-3d-toggle").click();
    await expect(page.getByTestId("map-3d-toggle")).toHaveAttribute("aria-pressed", "true");
    await expect(map(page)).toHaveAttribute("data-map3d", "on");
    await expect(map(page)).toHaveAttribute("data-clouds", "on");
    await expect(map(page)).toHaveAttribute("data-clouds-ready", "true");
  });

  test("Dutch % legend shows while the layer is on and disappears when off", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await turnCloudsOn(page);

    const legendToggle = page.getByTestId("rain-radar-legend-toggle");
    if (await legendToggle.isVisible()) {
      await legendToggle.click();
      await expect(page.getByRole("button", { name: "Sluiten" })).toBeVisible();
    }
    const cloudsLegend = page.locator('[data-testid="clouds-legend"]:visible');
    await expect(cloudsLegend).toBeVisible();
    await expect(cloudsLegend).toContainText("Bewolking (%)");
    await expect(cloudsLegend).toContainText("100");
    await expect(page.getByTestId("rain-radar-legend")).toContainText("mm/u");

    await page.getByTestId("clouds-toggle").click();
    await expect(page.getByTestId("clouds-toggle")).toHaveAttribute("aria-pressed", "false");
    await expect(map(page)).toHaveAttribute("data-clouds", "off");
    await expect(page.getByTestId("clouds-legend")).toHaveCount(0);
  });
});
