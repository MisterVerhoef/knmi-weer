import { expect, test } from "@playwright/test";

import {
  ensureWeatherDetailsVisible,
  openAmsterdamOnMap,
  openWeatherPanelDesktop,
  registerBaselineMocks,
} from "./helpers/weather-mocks";
import { expectHitTargetAboveRadar } from "./helpers/stacking";

test.describe("map-first layout @desktop", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test.beforeEach(({ }, testInfo) => {
    test.skip(
      testInfo.project.name !== "chromium",
      "Alleen op desktop-project",
    );
  });

  test("toont de kaart als eerste element", async ({ page }) => {
    await registerBaselineMocks(page);
    await page.goto("/");
    const mapMain = page.getByTestId("map-first-main");
    await expect(mapMain).toBeVisible();
    await expect(page.getByTestId("rain-radar-map")).toBeVisible({
      timeout: 15_000,
    });
    const mapBox = await mapMain.boundingBox();
    expect(mapBox).not.toBeNull();
    expect(mapBox!.height).toBeGreaterThan(500);
  });

  test("zoomt NL in met minZoom en zichtbare radarbesturing", async ({
    page,
  }) => {
    await openAmsterdamOnMap(page);
    await expect(page.getByTestId("weather-panel-toggle")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    const map = page.getByTestId("rain-radar-map");
    await expect
      .poll(async () => {
        const value = await map.getAttribute("data-map-zoom");
        if (!value) {
          return null;
        }
        const zoomLevel = Number(value);
        return zoomLevel >= 8 ? value : null;
      }, { timeout: 15_000 })
      .toBeTruthy();
    const zoom = Number(await map.getAttribute("data-map-zoom"));
    const minZoom = Number(await map.getAttribute("data-map-min-zoom"));
    expect(zoom).toBeGreaterThanOrEqual(minZoom);
    expect(zoom).toBeGreaterThanOrEqual(8);

    await expect(page.getByTestId("rain-radar-chrome")).toBeVisible();
    await expect(page.getByTestId("rain-radar-controls")).toBeVisible();
    await expect(page.getByTestId("rain-radar-legend")).toBeVisible();

    const radarImg = page.getByTestId("rain-radar-overlay-img");
    await expect(radarImg).toBeVisible();
    await expect
      .poll(async () => radarImg.evaluate((el) => (el as HTMLImageElement).naturalWidth))
      .toBeGreaterThan(0);

    const search = page.getByTestId("map-search-overlay");
    const zoomCtl = page.locator(".leaflet-control-zoom");
    const searchBox = await search.boundingBox();
    const zoomBox = await zoomCtl.boundingBox();
    expect(searchBox).not.toBeNull();
    expect(zoomBox).not.toBeNull();
    expect(zoomBox!.x).toBeGreaterThan(searchBox!.x + searchBox!.width * 0.45);
    expect(zoomBox!.y).toBeGreaterThanOrEqual(searchBox!.y - 4);

    await expectHitTargetAboveRadar(
      page,
      page.getByTestId("rain-radar-play"),
    );
    await expectHitTargetAboveRadar(
      page,
      page.getByTestId("location-search-input"),
    );
  });

  test("paneel openen en sluiten met Escape", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await openWeatherPanelDesktop(page);
    await expect(page.getByTestId("current-weather-card")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("weather-side-panel")).not.toHaveClass(
      /weather-side-panel--open/,
    );
    await page.getByTestId("weather-panel-toggle").click();
    await expect(page.getByTestId("weather-details-content")).toBeVisible();
  });

  test("regenradarbesturing blijft zichtbaar op de kaart", async ({ page }) => {
    await openAmsterdamOnMap(page);
    const chrome = page.getByTestId("rain-radar-chrome");
    await expect(chrome).toBeVisible();
    const controls = page.getByTestId("rain-radar-controls");
    await expect(controls).toBeVisible();
    await expect(page.getByTestId("rain-radar-slider")).toBeVisible();
  });

  test("status en meldingen overlappen de locatieknop niet", async ({
    page,
  }) => {
    await openAmsterdamOnMap(page);
    const geo = await page.getByTestId("geolocation-button").boundingBox();
    expect(geo).not.toBeNull();
    const hasNotices = await page
      .getByTestId("map-first-notices-root")
      .evaluate((el) => el.childElementCount > 0);
    if (hasNotices) {
      const notices = await page
        .getByTestId("map-first-notices-root")
        .boundingBox();
      expect(notices).not.toBeNull();
      expect(notices!.y).toBeGreaterThanOrEqual(geo!.y + geo!.height - 2);
    }

    const status = page.getByTestId("rain-radar-status");
    if (await status.isVisible()) {
      const statusBox = await status.boundingBox();
      expect(statusBox).not.toBeNull();
      expect(statusBox!.y).toBeGreaterThanOrEqual(geo!.y + geo!.height - 2);
    }
  });

  test("OSM-onderlaag heeft grijstintfilter op pane", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const pane = document.querySelector(".map-osm-underlay-pane");
          if (!pane) {
            return "";
          }
          return getComputedStyle(pane).filter;
        }),
      )
      .toMatch(/grayscale/i);
    const tileFilter = await page.evaluate(() => {
      const img = document.querySelector(
        ".map-osm-underlay-pane img.leaflet-tile",
      );
      if (!img) {
        return "";
      }
      return getComputedStyle(img).filter;
    });
    expect(tileFilter === "none" || tileFilter === "").toBe(true);
  });

  test("weerpaneel heeft geen horizontale scroll", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await openWeatherPanelDesktop(page);
    const overflow = await page
      .locator(".weather-side-panel__scroll")
      .evaluate((el) => ({
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);
    const panelForecast = page.locator(
      ".weather-side-panel--open [data-testid='forecast-table-wrap']",
    );
    await expect(panelForecast).toBeVisible();
    await expect(
      page.locator(".weather-side-panel--open [data-testid='forecast-mobile']"),
    ).toBeHidden();
    await expect(
      panelForecast.getByTestId("forecast-hour-toggle"),
    ).toBeVisible();
    await expect(
      page.locator(
        ".weather-side-panel--open [data-testid='forecast-table'][data-layout='panel']",
      ),
    ).toBeVisible();
    const clippedCells = await page
      .locator(
        ".weather-side-panel--open [data-testid='forecast-table'] th, .weather-side-panel--open [data-testid='forecast-table'] td",
      )
      .evaluateAll((cells) =>
        cells.filter((cell) => cell.scrollWidth > cell.clientWidth + 1).length,
      );
    expect(clippedCells).toBe(0);
  });

  test("toetsenbord: skip link en Verberg weer bereikbaar", async ({ page }) => {
    await openAmsterdamOnMap(page);
    const skip = page.locator(".map-first-skip-link");
    await skip.focus();
    await expect(skip).toBeFocused();
    await page.getByTestId("weather-panel-toggle").focus();
    await expect(page.getByTestId("weather-panel-toggle")).toBeFocused();
  });

  test("pan naar gekozen plaats buiten beeld", async ({ page }) => {
    await openAmsterdamOnMap(page);
    const map = page.getByTestId("rain-radar-map");
    await expect
      .poll(() => map.getAttribute("data-map-center-lat"), { timeout: 15_000 })
      .not.toBeNull();
    const zoomBefore = Number(await map.getAttribute("data-map-zoom"));
    await page.goto("/?lat=53.2194&lon=6.5665&naam=Groningen", {
      waitUntil: "networkidle",
    });
    await expect(map).toBeVisible({ timeout: 15_000 });
    await expect
      .poll(async () => map.getAttribute("data-map-marker-lat"), {
        timeout: 15_000,
      })
      .toBe("53.219");
    expect(Number(await map.getAttribute("data-map-marker-lat"))).toBeGreaterThan(
      53,
    );
    await expect(page.locator(".radar-marker-label")).toContainText("Groningen");
    const zoomAfter = Number(await map.getAttribute("data-map-zoom"));
    expect(Math.abs(zoomAfter - zoomBefore)).toBeLessThanOrEqual(1);
  });

  test("tabvolgorde: zoeken vóór kaartbesturing", async ({ page }) => {
    await openAmsterdamOnMap(page);
    const order = await page.evaluate(() => {
      const nodes = Array.from(
        document.querySelectorAll(
          "a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex='-1'])",
        ),
      );
      return nodes.map((el) => {
        const element = el as HTMLElement;
        return {
          testId: element.getAttribute("data-testid") ?? "",
          className: element.className ?? "",
        };
      });
    });
    const searchIdx = order.findIndex(
      (item) => item.testId === "location-search-input",
    );
    const zoomIdx = order.findIndex((item) =>
      item.className.includes("leaflet-control-zoom-in"),
    );
    const playIdx = order.findIndex((item) => item.testId === "rain-radar-play");
    expect(searchIdx).toBeGreaterThanOrEqual(0);
    expect(zoomIdx).toBeGreaterThanOrEqual(0);
    expect(searchIdx).toBeLessThan(zoomIdx);
    expect(playIdx).toBeGreaterThan(zoomIdx);
  });
});

test.describe("map-first layout @mobile", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test.beforeEach(({ }, testInfo) => {
    test.skip(
      testInfo.project.name !== "mobile-chrome",
      "Alleen op mobiel project",
    );
  });

  test("peek en sheet uitklappen", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await expect(page.getByTestId("weather-peek-bar")).toBeVisible();
    await expect(page.getByTestId("rain-radar-chrome")).toBeVisible();
    await expect(page.getByTestId("rain-radar-controls")).toBeVisible();
    const map = page.getByTestId("rain-radar-map");
    await expect
      .poll(async () => {
        const value = await map.getAttribute("data-map-zoom");
        if (!value) {
          return null;
        }
        const zoomLevel = Number(value);
        return zoomLevel >= 8 ? value : null;
      }, { timeout: 15_000 })
      .toBeTruthy();
    const zoom = Number(await map.getAttribute("data-map-zoom"));
    const minZoom = Number(await map.getAttribute("data-map-min-zoom"));
    expect(zoom).toBeGreaterThanOrEqual(minZoom);
    expect(zoom).toBeGreaterThanOrEqual(8);

    const chrome = page.getByTestId("rain-radar-chrome");
    const peek = page.getByTestId("weather-bottom-sheet");
    const chromeBox = await chrome.boundingBox();
    const peekBox = await peek.boundingBox();
    expect(chromeBox).not.toBeNull();
    expect(peekBox).not.toBeNull();
    expect(chromeBox!.y + chromeBox!.height).toBeLessThanOrEqual(peekBox!.y + 2);

    await expectHitTargetAboveRadar(
      page,
      page.getByTestId("rain-radar-play"),
    );
    await expectHitTargetAboveRadar(
      page,
      page.getByTestId("location-search-input"),
    );
    await expectHitTargetAboveRadar(page, page.getByTestId("weather-peek-bar"));

    await page.getByTestId("weather-sheet-expand").click();
    await expect(page.getByTestId("weather-bottom-sheet")).toHaveAttribute(
      "data-sheet-snap",
      "expanded",
    );
    await expect(page.getByTestId("weather-app")).toHaveAttribute(
      "data-sheet-snap",
      "expanded",
    );
    await expect(page.getByTestId("rain-radar-chrome")).toBeHidden();
    await expect(page.getByTestId("current-weather-card")).toBeVisible();
    await expect(page.getByTestId("weather-bottom-sheet-peek")).toBeHidden();
    const search = page.getByTestId("map-search-overlay");
    const sheet = page.getByTestId("weather-bottom-sheet");
    const searchBox = await search.boundingBox();
    const sheetBox = await sheet.boundingBox();
    expect(searchBox).not.toBeNull();
    expect(sheetBox).not.toBeNull();
    expect(sheetBox!.y).toBeGreaterThanOrEqual(searchBox!.y + searchBox!.height - 2);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("weather-bottom-sheet")).toHaveAttribute(
      "data-sheet-snap",
      "peek",
    );
  });

  test("footer en disclaimer bereikbaar in uitgeklapte sheet", async ({
    page,
  }) => {
    await openAmsterdamOnMap(page);
    await ensureWeatherDetailsVisible(page);
    await expect(page.getByTestId("site-footer")).toBeVisible();
    await expect(page.getByTestId("disclaimer")).toContainText(
      "Geen officieel KNMI-product",
    );
  });
});

test.describe("map-first mobile peek 375x667", () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test.beforeEach(({ }, testInfo) => {
    test.skip(
      testInfo.project.name !== "mobile-chrome",
      "Alleen op mobiel project",
    );
  });

  test("laat minstens de helft van de kaart zichtbaar en zoom niet bedekt", async ({
    page,
  }) => {
    await openAmsterdamOnMap(page);
    await expect(page.getByTestId("weather-peek-bar")).toBeVisible();
    await expect(
      page.locator('[data-testid="rain-radar-controls"][data-variant="map-first"]'),
    ).toBeVisible();

    const viewportHeight = 667;
    const search = page.getByTestId("map-search-overlay");
    const chrome = page.getByTestId("rain-radar-chrome");
    const peek = page.getByTestId("weather-bottom-sheet");
    const searchBox = await search.boundingBox();
    const chromeBox = await chrome.boundingBox();
    expect(searchBox).not.toBeNull();
    expect(chromeBox).not.toBeNull();

    const visibleTop = searchBox!.y + searchBox!.height;
    const visibleBottom = chromeBox!.y;
    const visibleMapHeight = visibleBottom - visibleTop;
    const peekBox = await peek.boundingBox();
    expect(peekBox).not.toBeNull();
    const mapStripHeight = peekBox!.y - (searchBox!.y + searchBox!.height);
    expect(mapStripHeight).toBeGreaterThanOrEqual(viewportHeight * 0.5 - 6);
    expect(visibleMapHeight).toBeGreaterThanOrEqual(viewportHeight * 0.38);

    const zoomIn = page.locator(".leaflet-control-zoom-in");
    await expect(zoomIn).toBeVisible();
    const zoomHit = await zoomIn.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const top = document.elementFromPoint(x, y);
      if (!top) {
        return { ok: false };
      }
      return { ok: el.contains(top) || top === el, tag: top.tagName };
    });
    expect(zoomHit.ok, JSON.stringify(zoomHit)).toBe(true);

    await expectHitTargetAboveRadar(page, zoomIn);
  });
});