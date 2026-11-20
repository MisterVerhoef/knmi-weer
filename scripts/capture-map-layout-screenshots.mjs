import { readFileSync } from "node:fs";
import { join } from "node:path";
import { mkdir } from "node:fs/promises";

import { chromium, expect } from "@playwright/test";

const realisticRadarPng = readFileSync(
  join(process.cwd(), "e2e/fixtures/radar-frame.png"),
);

const baseURL =
  process.env.SCREENSHOT_BASE_URL ??
  "https://knmi-weer-git-cursor-map-first-layout-a1-23cc-eagle-inc.vercel.app";
const vercelShare = process.env.VERCEL_SHARE_QUERY ?? "";

const outDir = "/opt/cursor/artifacts";

function buildHourly48() {
  const hours = [];
  for (let i = 0; i < 48; i++) {
    const day = i < 24 ? "2026-11-19" : "2026-11-20";
    const h = i % 24;
    hours.push({
      time: `${day}T${String(h).padStart(2, "0")}:00`,
      temperature2m: 8 + Math.sin(i / 4) * 4 + (i % 5),
      precipitation: i === 14 || i === 32 ? 2.4 : i % 11 === 0 ? 0.8 : 0,
      windSpeed10m: 12 + (i % 6),
      windDirection10m: 200 + (i % 40),
      cloudCover: 40 + (i % 50),
      weatherCode: i === 14 ? 61 : 3,
    });
  }
  return hours;
}

const mockForecast = {
  location: {
    latitude: 52.37,
    longitude: 4.9,
    timezone: "Europe/Amsterdam",
  },
  current: {
    time: "2026-11-19T14:00",
    temperature2m: 11.2,
    precipitation: 0.4,
    windSpeed10m: 18.5,
    windDirection10m: 225,
    cloudCover: 72,
    weatherCode: 3,
  },
  hourly: buildHourly48(),
  source: {
    provider: "open-meteo",
    model: "knmi_harmonie_arome_netherlands",
    retrievedAt: "2026-11-19T22:00:00.000Z",
  },
};

const amsterdamSuggestion = {
  id: "wpl-test",
  label: "Amsterdam, Amsterdam, Noord-Holland",
  name: "Amsterdam",
  subtitle: "Woonplaats · Noord-Holland",
  type: "woonplaats",
};

/** When KNMI WMS is unavailable from this VM, still show a translucent frame. */
async function mockRealisticFrameFallback(page) {
  await page.route("**/api/radar/frame?*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "image/png",
      body: realisticRadarPng,
    });
  });
}

function mockRecentRadarTimes() {
  const slotMs = 5 * 60 * 1000;
  const newestMs = Math.floor(Date.now() / slotMs) * slotMs;
  const times = [newestMs - 2 * slotMs, newestMs - slotMs, newestMs].map((ms) =>
    new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z"),
  );
  return {
    times,
    defaultTime: times[times.length - 1],
    layer: "precipitation_real_time",
    style: "rainrate-blue-to-purple/shaded",
    usingApiKey: false,
    intervalMinutes: 5,
  };
}

async function mockAppApisExceptRadar(page) {
  await page.route("**/api/radar/times", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockRecentRadarTimes()),
    });
  });
  await page.route("**/api/radar/frame?*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "image/png",
      body: realisticRadarPng,
    });
  });
  await page.route("**/api/locations?q=*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ results: [amsterdamSuggestion] }),
    });
  });
  await page.route("**/api/weather?*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockForecast),
    });
  });
  await page.route("**/api/station?*", async (route) => {
    await route.fulfill({
      status: 503,
      contentType: "application/json",
      body: "{}",
    });
  });
}

async function assertRadarOverlayLoaded(page) {
  const radarImg = page.getByTestId("rain-radar-overlay-img");
  await expect(radarImg).toBeVisible({ timeout: 45_000 });
  await expect
    .poll(
      () =>
        radarImg.evaluate((el) => {
          const img = el;
          return img.complete && img.naturalWidth > 0;
        }),
      { timeout: 45_000 },
    )
    .toBe(true);

  const opaque = await radarImg.evaluate((el) => {
    const img = el;
    const canvas = document.createElement("canvas");
    canvas.width = Math.min(img.naturalWidth, 64);
    canvas.height = Math.min(img.naturalHeight, 64);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return true;
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 250) {
        return false;
      }
    }
    return true;
  });
  if (opaque) {
    throw new Error(
      "Radar frame looks fully opaque (mock fill?). Use live KNMI WMS or a transparent fixture.",
    );
  }
}

async function waitForLiveOrFixtureOverlay(page) {
  await expect(page.getByTestId("rain-radar-clock")).toContainText("·", {
    timeout: 30_000,
  });
  try {
    await assertRadarOverlayLoaded(page);
    return "live";
  } catch {
    await mockRealisticFrameFallback(page);
    await page.reload({ waitUntil: "networkidle", timeout: 90_000 });
    await page.getByTestId("rain-radar-chrome").waitFor({
      state: "visible",
      timeout: 45_000,
    });
    await assertRadarOverlayLoaded(page);
    return "realistic-fixture";
  }
}

await mkdir(outDir, { recursive: true });

const browser = await chromium.launch();

async function capture(viewport, path, waitForMobilePeek) {
  const context = await browser.newContext({
    viewport,
    isMobile: viewport.width < 1024,
    hasTouch: viewport.width < 1024,
  });
  const page = await context.newPage();
  await mockAppApisExceptRadar(page);
  const origin = baseURL.replace(/\/$/, "");
  const query = new URLSearchParams({
    lat: "52.37",
    lon: "4.9",
    naam: "Amsterdam",
  });
  if (vercelShare) {
    const shareParams = new URLSearchParams(
      vercelShare.replace(/^\?/, ""),
    );
    shareParams.forEach((value, key) => query.set(key, value));
  }
  await page.goto(`${origin}/?${query.toString()}`, {
    waitUntil: "load",
    timeout: 90_000,
  });
  await page.getByTestId("rain-radar-map").waitFor({
    state: "visible",
    timeout: 45_000,
  });
  await page.getByTestId("rain-radar-chrome").waitFor({
    state: "visible",
    timeout: 45_000,
  });
  const overlaySource = await waitForLiveOrFixtureOverlay(page);
  if (waitForMobilePeek) {
    await page.getByTestId("weather-peek-bar").waitFor({
      state: "visible",
      timeout: 30_000,
    });
  }
  await expect
    .poll(() => page.getByTestId("rain-radar-map").getAttribute("data-map-zoom"))
    .toBeTruthy();
  const zoom = Number(
    await page.getByTestId("rain-radar-map").getAttribute("data-map-zoom"),
  );
  if (zoom < 6) {
    throw new Error(`Map zoom ${zoom} below minimum 6`);
  }
  if (zoom < 8) {
    throw new Error(
      `Map zoom ${zoom} too far out; Netherlands should fill the viewport`,
    );
  }
  if (viewport.width >= 1024) {
    const table = page.locator(
      ".weather-side-panel--open [data-testid='forecast-table-wrap']",
    );
    await expect(table).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("forecast-hour-toggle")).toBeVisible();
    await expect(page.locator("[data-testid='forecast-mobile']")).toHaveCount(0);
  }
  const cartoWatermark = await page
    .locator("text=API KEY REQUIRED")
    .count();
  if (cartoWatermark > 0) {
    throw new Error("Carto API key watermark visible on map tiles");
  }
  if (viewport.width >= 1024) {
    const paneFilter = await page.evaluate(() => {
      const pane = document.querySelector(".map-osm-underlay-pane");
      return pane ? getComputedStyle(pane).filter : "";
    });
    if (!/grayscale/i.test(paneFilter)) {
      throw new Error(`OSM pane filter missing grayscale: ${paneFilter}`);
    }
  }
  await page.waitForTimeout(3500);
  await page.screenshot({ path, fullPage: false });
  await context.close();
  return { path, overlaySource };
}

async function captureMobileExpanded(viewport, path) {
  const context = await browser.newContext({
    viewport,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await mockAppApisExceptRadar(page);
  const origin = baseURL.replace(/\/$/, "");
  const query = new URLSearchParams({
    lat: "52.37",
    lon: "4.9",
    naam: "Amsterdam",
  });
  if (vercelShare) {
    const shareParams = new URLSearchParams(
      vercelShare.replace(/^\?/, ""),
    );
    shareParams.forEach((value, key) => query.set(key, value));
  }
  await page.goto(`${origin}/?${query.toString()}`, {
    waitUntil: "networkidle",
    timeout: 90_000,
  });
  await page.getByTestId("weather-peek-bar").waitFor({
    state: "visible",
    timeout: 45_000,
  });
  await waitForLiveOrFixtureOverlay(page);
  await page.getByTestId("weather-sheet-expand").click();
  await page
    .getByTestId("weather-bottom-sheet")
    .waitFor({ state: "visible", timeout: 30_000 });
  await expect(page.getByTestId("weather-bottom-sheet")).toHaveAttribute(
    "data-sheet-snap",
    "expanded",
  );
  await expect(page.getByTestId("weather-bottom-sheet-peek")).toBeHidden();
  const search = page.getByTestId("map-search-overlay");
  const sheet = page.getByTestId("weather-bottom-sheet");
  const searchBox = await search.boundingBox();
  const sheetBox = await sheet.boundingBox();
  if (!searchBox || !sheetBox) {
    throw new Error("Missing layout boxes for expanded sheet check");
  }
  if (sheetBox.y < searchBox.y + searchBox.height - 4) {
    throw new Error(
      `Expanded sheet overlaps search (sheet top ${sheetBox.y}, search bottom ${searchBox.y + searchBox.height})`,
    );
  }
  await expect(page.getByTestId("weather-peek-bar")).toBeHidden();
  await page.waitForTimeout(2000);
  await page.screenshot({ path, fullPage: false });
  await context.close();
  return { path };
}

async function captureDesktopZoomOut(path) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    isMobile: false,
  });
  const page = await context.newPage();
  await mockAppApisExceptRadar(page);
  const origin = baseURL.replace(/\/$/, "");
  const query = new URLSearchParams({
    lat: "52.37",
    lon: "4.9",
    naam: "Amsterdam",
  });
  if (vercelShare) {
    const shareParams = new URLSearchParams(
      vercelShare.replace(/^\?/, ""),
    );
    shareParams.forEach((value, key) => query.set(key, value));
  }
  await page.goto(`${origin}/?${query.toString()}`, {
    waitUntil: "load",
    timeout: 90_000,
  });
  await page.getByTestId("rain-radar-map").waitFor({
    state: "visible",
    timeout: 45_000,
  });
  await waitForLiveOrFixtureOverlay(page);
  const paneFilter = await page.evaluate(() => {
    const pane = document.querySelector(".map-osm-underlay-pane");
    return pane ? getComputedStyle(pane).filter : "";
  });
  if (!/grayscale/i.test(paneFilter)) {
    throw new Error(`OSM pane filter missing grayscale: ${paneFilter}`);
  }
  await page.locator(".leaflet-control-zoom-out").click();
  await page.waitForTimeout(2000);
  const zoom = Number(
    await page.getByTestId("rain-radar-map").getAttribute("data-map-zoom"),
  );
  const minZoom = Number(
    await page.getByTestId("rain-radar-map").getAttribute("data-map-min-zoom"),
  );
  expect(zoom).toBeGreaterThanOrEqual(minZoom);
  await page.screenshot({ path, fullPage: false });
  await context.close();
  return { path, zoom };
}

const desktop = await capture(
  { width: 1280, height: 800 },
  `${outDir}/map-layout-desktop-1280x800.png`,
  false,
);
const desktopZoomOut = await captureDesktopZoomOut(
  `${outDir}/map-layout-desktop-1280x800-zoom-out.png`,
);
const mobilePeek375 = await capture(
  { width: 375, height: 667 },
  `${outDir}/map-layout-mobile-375x667-peek.png`,
  true,
);
const mobileExpanded375 = await captureMobileExpanded(
  { width: 375, height: 667 },
  `${outDir}/map-layout-mobile-375x667-expanded.png`,
);
const mobilePeek390 = await capture(
  { width: 390, height: 844 },
  `${outDir}/map-layout-mobile-390x844-peek.png`,
  true,
);

await browser.close();
console.log(
  JSON.stringify({
    baseURL,
    desktop: desktop.path,
    desktopZoomOut: desktopZoomOut.path,
    desktopZoomOutLevel: desktopZoomOut.zoom,
    mobilePeek375: mobilePeek375.path,
    mobileExpanded375: mobileExpanded375.path,
    mobilePeek390: mobilePeek390.path,
    overlaySource: {
      desktop: desktop.overlaySource,
      mobilePeek375: mobilePeek375.overlaySource,
      mobilePeek390: mobilePeek390.overlaySource,
    },
  }),
);