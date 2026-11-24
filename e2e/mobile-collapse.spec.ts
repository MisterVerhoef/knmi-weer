import { expect, test, type Locator, type Page } from "@playwright/test";

import {
  ensureWeatherDetailsVisible,
  openAmsterdamOnMap,
  registerBaselineMocks,
} from "./helpers/weather-mocks";

const TOP_KEY = "knmi-weer:top-panel-collapsed";
const RADAR_KEY = "knmi-weer:radar-bar-collapsed";

async function expectTapTarget(locator: Locator) {
  const box = await locator.boundingBox();
  expect(box, "tap target is laid out").not.toBeNull();
  expect(Math.round(box!.width)).toBeGreaterThanOrEqual(44);
  expect(Math.round(box!.height)).toBeGreaterThanOrEqual(44);
}

async function heightOf(locator: Locator) {
  const box = await locator.boundingBox();
  return box?.height ?? 0;
}

async function storedFlag(page: Page, key: string) {
  return page.evaluate((name) => window.localStorage.getItem(name), key);
}

test.describe("collapsible mobile chrome (390 px)", () => {
  // The real first visit: nothing stored, so the mobile default applies.
  test.use({ storageState: { cookies: [], origins: [] } });

  test.beforeEach(({ }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-chrome", "mobile layout only");
  });

  test("starts collapsed: compact top bar + radar mini bar take ≤20% of the screen", async ({
    page,
  }) => {
    const geocodeQueries: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname === "/api/locations") {
        geocodeQueries.push(url.searchParams.get("q") ?? "");
      }
    });
    await openAmsterdamOnMap(page);

    const top = page.getByTestId("map-search-overlay");
    await expect(page.getByTestId("top-panel-compact")).toBeVisible();
    await expect(page.getByTestId("top-panel-place")).toHaveText("Amsterdam");
    await expect(page.getByTestId("location-search-input")).toHaveCount(0);
    await expect(page.locator(".map-first-brand__title")).toBeHidden();
    const topToggle = page.getByTestId("top-panel-toggle");
    await expect(topToggle).toHaveAttribute("aria-expanded", "false");
    await expect(topToggle).toHaveAttribute("aria-controls", "map-search-overlay");
    await expectTapTarget(topToggle);
    await expectTapTarget(page.getByTestId("top-panel-search"));

    const chrome = page.getByTestId("rain-radar-chrome");
    await expect(chrome).toHaveAttribute("data-collapsed", "true");
    await expect(page.getByTestId("rain-radar-slider")).toHaveCount(0);
    const radarToggle = page.getByTestId("rain-radar-bar-toggle");
    await expect(radarToggle).toHaveAttribute("aria-expanded", "false");
    await expect(radarToggle).toHaveAttribute("aria-controls", "rain-radar-chrome");
    await expectTapTarget(radarToggle);
    await expectTapTarget(page.getByTestId("rain-radar-mini-play"));
    await expect(page.getByTestId("rain-radar-mini-clock")).toHaveText(/\d{2}:\d{2}/);

    const viewport = page.viewportSize()!;
    const covered = (await heightOf(top)) + (await heightOf(chrome));
    expect(covered / viewport.height).toBeLessThanOrEqual(0.2);

    // The prefilled place name (URL `naam`) is never geocoded.
    await expect(page.getByText(/Geen plaats gevonden/)).toHaveCount(0);
    expect(geocodeQueries).toEqual([]);
  });

  test("toggles with the keyboard and remembers the state after reload", async ({ page }) => {
    await openAmsterdamOnMap(page);

    const topToggle = page.getByTestId("top-panel-toggle");
    await topToggle.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("location-search-input")).toBeVisible();
    await expect(page.getByTestId("top-panel-toggle")).toHaveAttribute("aria-expanded", "true");
    expect(await storedFlag(page, TOP_KEY)).toBe("0");

    const radarToggle = page.getByTestId("rain-radar-bar-toggle");
    await radarToggle.focus();
    await page.keyboard.press("Space");
    await expect(page.getByTestId("rain-radar-chrome")).toHaveAttribute("data-collapsed", "false");
    await expect(page.getByTestId("rain-radar-play")).toBeVisible();
    await expect(page.getByTestId("rain-radar-bar-toggle")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await expectTapTarget(page.getByTestId("rain-radar-bar-toggle"));
    expect(await storedFlag(page, RADAR_KEY)).toBe("0");

    await page.reload();
    await expect(page.getByTestId("location-search-input")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("rain-radar-chrome")).toHaveAttribute(
      "data-collapsed",
      "false",
      { timeout: 15_000 },
    );

    // Fold both away again; that survives a reload too.
    await page.getByTestId("top-panel-toggle").click();
    await page.getByTestId("rain-radar-bar-toggle").click();
    await expect(page.getByTestId("top-panel-compact")).toBeVisible();
    await expect(page.getByTestId("rain-radar-chrome")).toHaveAttribute("data-collapsed", "true");
    await page.reload();
    await expect(page.getByTestId("top-panel-compact")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("rain-radar-chrome")).toHaveAttribute(
      "data-collapsed",
      "true",
      { timeout: 15_000 },
    );
  });

  test("search icon opens the search, a new pick folds it back", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await page.route("**/api/locations?id=*", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          location: {
            id: "wpl-test",
            name: "Amsterdam",
            label: "Amsterdam, Amsterdam, Noord-Holland",
            latitude: 52.37,
            longitude: 4.9,
          },
        }),
      }),
    );
    await page.getByTestId("top-panel-search").click();
    const input = page.getByTestId("location-search-input");
    await expect(input).toBeFocused();
    await input.fill("Amster");
    await page.getByRole("option").getByText("Amsterdam").first().click();
    await expect(page.getByTestId("top-panel-compact")).toBeVisible();
  });

  test("mini bar play button starts and pauses the animation", async ({ page }) => {
    await openAmsterdamOnMap(page);
    const play = page.getByTestId("rain-radar-mini-play");
    await expect(play).toHaveAttribute("aria-pressed", "false");
    await play.click();
    await expect(play).toHaveAttribute("aria-pressed", "true");
    await play.click();
    await expect(play).toHaveAttribute("aria-pressed", "false");
  });
});

test.describe("desktop chrome stays as it was", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test.beforeEach(({ }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "desktop layout only");
  });

  test("no collapse toggles, full search and radar controls", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await expect(page.getByTestId("location-search-input")).toBeVisible();
    await expect(page.getByTestId("rain-radar-play")).toBeVisible();
    await expect(page.getByTestId("top-panel-toggle")).toHaveCount(0);
    await expect(page.getByTestId("rain-radar-bar-toggle")).toHaveCount(0);
    await expect(page.getByTestId("rain-radar-chrome")).not.toHaveAttribute(
      "data-collapsed",
      /.+/,
    );
  });
});

test.describe("'Mijn locatie' is used, not searched", () => {
  test.use({
    geolocation: { latitude: 52.09, longitude: 5.12 },
    permissions: ["geolocation"],
  });

  test("geolocation fills the field without a 'Geen plaats gevonden' error", async ({
    page,
  }) => {
    await registerBaselineMocks(page);
    const geocodeQueries: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname === "/api/locations") {
        geocodeQueries.push(url.searchParams.get("q") ?? "");
      }
    });
    await page.goto("/");
    await page.getByTestId("geolocation-button").first().click();
    await expect(page).toHaveURL(/naam=Mijn(\+|%20)locatie/, { timeout: 15_000 });
    await expect(page.getByTestId("location-search-input")).toHaveValue("Mijn locatie");
    // Give a debounced search time to (wrongly) fire.
    await page.waitForTimeout(800);
    await expect(page.getByText(/Geen plaats gevonden/)).toHaveCount(0);
    expect(geocodeQueries).toEqual([]);
  });
});

test.describe("wind in Beaufort", () => {
  test("cards and forecast show Bft with a description, never km/u", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await ensureWeatherDetailsVisible(page);
    const card = page.getByTestId("current-weather-card");
    await expect(card).toContainText(/Bft \d+ \((windstil|zwak|matig|vrij krachtig|krachtig|hard|stormachtig|storm|zware storm|zeer zware storm|orkaan)\)/);
    await expect(page.locator("body")).not.toContainText("km/u");
  });
});

test.describe("radar frames load on every visit (data-cache regression)", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  async function expectFrameLoaded(page: Page) {
    await expect(page.getByTestId("rain-radar-map")).toHaveAttribute("data-radar-frame", "loaded", {
      timeout: 45_000,
    });
    await expect(page.getByTestId("rain-radar-frame-error")).toHaveCount(0);
  }

  test("frames load twice in a row, bars collapsed and expanded", async ({ page }, testInfo) => {
    const frameRequests: string[] = [];
    page.on("request", (request) => {
      if (/\/api\/radar\/(forecast\/)?frame\?/.test(request.url())) {
        frameRequests.push(request.url());
      }
    });
    await openAmsterdamOnMap(page);
    await expectFrameLoaded(page);
    await page.reload();
    await expectFrameLoaded(page);

    if (testInfo.project.name === "mobile-chrome") {
      await expect(page.getByTestId("rain-radar-chrome")).toHaveAttribute("data-collapsed", "true");
      await page.getByTestId("rain-radar-bar-toggle").click();
      await expect(page.getByTestId("rain-radar-chrome")).toHaveAttribute("data-collapsed", "false");
      await expectFrameLoaded(page);
      await page.reload();
      await expect(page.getByTestId("rain-radar-chrome")).toHaveAttribute(
        "data-collapsed",
        "false",
        { timeout: 15_000 },
      );
      await expectFrameLoaded(page);
    }

    // Versioned URLs skip frames cached before the fix.
    expect(frameRequests.length).toBeGreaterThan(0);
    for (const url of frameRequests) {
      expect(new URL(url).searchParams.get("v")).toBe("2");
    }
  });
});

test.describe("48h hour cards on mobile show Beaufort", () => {
  test.beforeEach(({ }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-chrome", "mobile layout only");
  });

  test("each card shows an arrow and 'Bft N' without breaking the strip", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await ensureWeatherDetailsVisible(page);
    const strip = page.getByTestId("forecast-mobile");
    await expect(strip).toBeVisible();
    const wind = strip.getByTestId("forecast-hour-card-wind");
    await expect(wind.first()).toBeVisible();
    await expect(wind.first()).toContainText(/^Bft \d+/);
    await expect(wind.first().locator("svg")).toHaveCount(1);
    expect(await wind.count()).toBeGreaterThan(10);
    // One line, inside its 112 px card.
    const fits = await wind.first().evaluate((el) => {
      const card = el.closest("article")!.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return { h: box.height, l: box.left - card.left, r: card.right - box.right, w: box.width, cw: card.width, sw: el.scrollWidth };
    });
    // One line (icon is 24 px high), inside the card, nothing clipped.
    expect(fits.h).toBeLessThanOrEqual(28);
    expect(fits.l).toBeGreaterThanOrEqual(0);
    expect(fits.r).toBeGreaterThanOrEqual(0);
    expect(fits.sw).toBeLessThanOrEqual(Math.ceil(fits.w));
  });
});
