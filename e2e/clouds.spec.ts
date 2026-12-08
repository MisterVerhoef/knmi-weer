import { expect, test, type Page } from "@playwright/test";

import { openAmsterdamOnMap } from "./helpers/weather-mocks";

const map = (page: Page) => page.getByTestId("rain-radar-map");

/**
 * De bandselect toont op desktop (chromium, 1280) de volledige namen en op
 * mobile-chrome de korte labels (Laag/Middel/Hoog). Caption en tooltip
 * houden op alle viewports de lange namen.
 */
function expectedBandOptionTexts(projectName: string) {
  const mobile = projectName === "mobile-chrome";
  return {
    low: mobile ? "Laag" : "Lage bewolking",
    mid: mobile ? "Middel" : "Middelhoge bewolking",
    high: mobile ? "Hoog" : "Hoge bewolking",
  };
}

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

  test("cells load on the laag band and switch to hoog", async ({ page }, testInfo) => {
    const labels = expectedBandOptionTexts(testInfo.project.name);
    await openAmsterdamOnMap(page);
    await turnCloudsOn(page);
    await expect(page.getByTestId("clouds-caption")).toContainText("Lage bewolking");

    const select = page.getByTestId("clouds-band");
    await expect(select.locator("option:checked")).toHaveText(labels.low);
    await select.selectOption("high");
    await expect(select).toHaveValue("high");
    await expect(select.locator("option:checked")).toHaveText(labels.high);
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
    // Settings of a layer that is off are hidden: no band select while off.
    await expect(select).toBeHidden();
    if ((await toggle.getAttribute("aria-pressed")) !== "true") {
      await toggle.click();
    }
    await expect(map(page)).toHaveAttribute("data-clouds", "on", { timeout: 15_000 });
    await expect(select).toBeVisible();
    // Mobiel: de select toont de korte bandlabels, volledig leesbaar.
    await expect(select.locator("option")).toHaveText(["Laag", "Middel", "Hoog"]);
    await expect(select.locator("option:checked")).toHaveText("Laag");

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
    await expect(select.locator("option:checked")).toHaveText("Middel");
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
    // The band select disappears with the layer; the pill stays.
    await expect(page.getByTestId("clouds-band")).toBeHidden();
    await expect(toggle).toBeVisible();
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

  test("mobile 375: bewolking on + atmosfeer off — één rij, geen selects van uitgeschakelde lagen, legenda laat Amsterdam zien", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-chrome", "Alleen op mobiel project");
    await page.setViewportSize({ width: 375, height: 812 });
    await openAmsterdamOnMap(page);
    await expandRadarBarIfNeeded(page);

    // Bewolking aan, atmosfeer uit (atmosfeer staat standaard uit).
    const cloudsToggle = page.getByTestId("clouds-toggle");
    if ((await cloudsToggle.getAttribute("aria-pressed")) !== "true") {
      await cloudsToggle.click();
    }
    await expect(cloudsToggle).toHaveAttribute("aria-pressed", "true");
    await expect(map(page)).toHaveAttribute("data-clouds", "on", { timeout: 15_000 });
    await expect(map(page)).toHaveAttribute("data-clouds-ready", "true", { timeout: 15_000 });
    const atmosphereToggle = page.getByTestId("atmosphere-toggle");
    if ((await atmosphereToggle.getAttribute("aria-pressed")) !== "false") {
      await atmosphereToggle.click();
    }
    await expect(atmosphereToggle).toHaveAttribute("aria-pressed", "false");
    await expect(map(page)).toHaveAttribute("data-atmosphere", "off");

    // Instellingen van een uitgeschakelde laag zijn verborgen; de pill blijft.
    await expect(page.getByTestId("atmosphere-level")).toBeHidden();
    await expect(atmosphereToggle).toBeVisible();
    const bandSelect = page.getByTestId("clouds-band");
    await expect(bandSelect).toBeVisible();

    // Op 375 px toont de select de korte bandlabels, elk volledig (niet
    // afgekapt tot een fragment als "Lage bew"); caption/tooltip houden de
    // lange namen.
    await expect(bandSelect).toHaveValue("low");
    await expect(bandSelect.locator("option")).toHaveText(["Laag", "Middel", "Hoog"]);
    await expect(bandSelect.locator("option:checked")).toHaveText("Laag");
    await bandSelect.selectOption("mid");
    await expect(bandSelect).toHaveValue("mid");
    await expect(bandSelect.locator("option:checked")).toHaveText("Middel");
    await bandSelect.selectOption("high");
    await expect(bandSelect).toHaveValue("high");
    await expect(bandSelect.locator("option:checked")).toHaveText("Hoog");
    await bandSelect.selectOption("low");
    await expect(bandSelect).toHaveValue("low");

    // Beide pills delen één rij in de radarbalk, met 44×44 tap targets.
    const atmosphereBox = await atmosphereToggle.boundingBox();
    const cloudsBox = await cloudsToggle.boundingBox();
    const bandBox = await bandSelect.boundingBox();
    expect(atmosphereBox).not.toBeNull();
    expect(cloudsBox).not.toBeNull();
    expect(bandBox).not.toBeNull();
    const shareRow =
      atmosphereBox!.y < cloudsBox!.y + cloudsBox!.height &&
      cloudsBox!.y < atmosphereBox!.y + atmosphereBox!.height;
    expect(shareRow, "atmosfeer- en bewolkingspill staan op één rij").toBe(true);
    for (const [name, box] of [
      ["atmosphere-toggle", atmosphereBox],
      ["clouds-toggle", cloudsBox],
      ["clouds-band", bandBox],
    ] as const) {
      expect(box!.width, `${name} width`).toBeGreaterThanOrEqual(44);
      expect(box!.height, `${name} height`).toBeGreaterThanOrEqual(44);
    }

    // Legenda open: de zoekkaart (Amsterdam) blijft zichtbaar en de balk
    // eet maximaal circa de helft van de gap tussen zoekkaart en sheet.
    await page.getByTestId("rain-radar-legend-toggle").click();
    await expect(page.getByRole("button", { name: "Sluiten" })).toBeVisible();

    const searchBox = await page.getByTestId("map-search-overlay").boundingBox();
    const chromeBox = await page.getByTestId("rain-radar-chrome").boundingBox();
    const sheetBox = await page.getByTestId("weather-bottom-sheet").boundingBox();
    expect(searchBox).not.toBeNull();
    expect(chromeBox).not.toBeNull();
    expect(sheetBox).not.toBeNull();

    // De plaatszoekbalk bovenaan (Amsterdam) is nog steeds zichtbaar.
    await expect(page.getByTestId("location-search-input")).toBeVisible();
    await expect(page.getByTestId("location-search-input")).toHaveValue("Amsterdam");

    // De balk zit tussen zoekkaart en bottom sheet, met een zichtbare kaartgap.
    expect(chromeBox!.y, "balk onder de zoekkaart").toBeGreaterThanOrEqual(
      searchBox!.y + searchBox!.height - 0.5,
    );
    expect(
      chromeBox!.y + chromeBox!.height,
      "balk boven de bottom sheet",
    ).toBeLessThanOrEqual(sheetBox!.y + 2);
    const mapRoom = chromeBox!.y - (searchBox!.y + searchBox!.height);
    expect(mapRoom, "zichtbare kaartstrook onder de zoekkaart").toBeGreaterThanOrEqual(48);
    const mapGap = await page.evaluate(
      (y) => {
        const hit = document.elementFromPoint(window.innerWidth / 2, y);
        return (hit as HTMLElement | null)?.closest("[data-testid]")?.getAttribute("data-testid");
      },
      (searchBox!.y + searchBox!.height + chromeBox!.y) / 2,
    );
    expect(
      ["rain-radar-map", "station-marker"],
      "kaart zichtbaar tussen zoekkaart en radarbalk",
    ).toContain(mapGap);
  });

  test("hovering or tapping a cell shows cover percent and the model hour", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await turnCloudsOn(page);
    const atmosphereToggle = page.getByTestId("atmosphere-toggle");
    if ((await atmosphereToggle.getAttribute("aria-pressed")) === "true") {
      await atmosphereToggle.click();
    }
    await expect(map(page)).toHaveAttribute("data-clouds-ready", "true", { timeout: 15_000 });

    const box = await map(page).boundingBox();
    expect(box).not.toBeNull();
    const cx = box!.x + box!.width / 2;
    const cy = box!.y + box!.height / 2;
    const tip = page.getByTestId("clouds-tooltip");

    let hitX = cx;
    let hitY = cy;
    let found = false;
    scan: for (let dx = -80; dx <= 80; dx += 20) {
      for (let dy = -80; dy <= 80; dy += 20) {
        await page.mouse.move(cx + dx, cy + dy);
        if ((await tip.count()) > 0) {
          hitX = cx + dx;
          hitY = cy + dy;
          found = true;
          break scan;
        }
      }
    }
    expect(found, "no cloud cell hit near the map centre").toBe(true);
    await expect(tip).toBeVisible();
    await expect(page.getByTestId("clouds-tooltip-cover")).toContainText(/bewolking/i);
    await expect(page.getByTestId("clouds-tooltip-cover")).toContainText("%");
    await expect(page.getByTestId("clouds-tooltip-hour")).toBeVisible();

    await page.mouse.click(hitX, hitY);
    await expect(tip).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(tip).toHaveCount(0);
  });
});
