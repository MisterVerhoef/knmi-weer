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

const outDir = process.env.SCREENSHOT_OUT_DIR ?? join(process.cwd(), "screenshots-out");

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
  const times = Array.from({ length: 24 }, (_, i) => newestMs - (23 - i) * slotMs).map(
    (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z"),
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

function mockForecastTimes() {
  const slotMs = 5 * 60 * 1000;
  const newestMs = Math.floor(Date.now() / slotMs) * slotMs;
  const times = Array.from({ length: 25 }, (_, i) => newestMs + i * slotMs).map(
    (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z"),
  );
  return {
    referenceTime: times[0],
    times,
    layer: "precipitation_nowcast",
    style: "rainrate-blue-to-purple/shaded",
    usingApiKey: false,
    intervalMinutes: 5,
    stepCount: 25,
  };
}

async function mockAppApisExceptRadar(page) {
  await page.route("**/api/radar/forecast/times", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockForecastTimes()),
    });
  });
  await page.route("**/api/radar/forecast/frame?*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "image/png",
      body: realisticRadarPng,
    });
  });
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
  await page.route("**/api/stations", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockStations()),
    });
  });
}

/** KNMI stations around NL so the screenshots show the station markers. */
function mockStations() {
  const slotMs = 10 * 60 * 1000;
  const time = new Date(Math.floor(Date.now() / slotMs) * slotMs - slotMs)
    .toISOString()
    .replace(/\.\d{3}Z$/, "Z");
  const rows = [
    ["0-20000-0-06240", "Amsterdam/Schiphol", 52.318, 4.79, 9.4, 22, 230],
    ["0-20000-0-06260", "De Bilt", 52.101, 5.177, 10.2, 14, 210],
    ["0-20000-0-06249", "Berkhout", 52.643, 4.979, 8.7, 6, 339],
    ["0-20000-0-06257", "Wijk aan Zee", 52.506, 4.603, 9.1, 30, 250],
    ["0-20000-0-06344", "Rotterdam", 51.962, 4.447, 10.8, 18, 200],
    ["0-20000-0-06215", "Voorschoten", 52.141, 4.437, 10.1, 16, 220],
    ["0-20000-0-06269", "Lelystad", 52.458, 5.52, 8.9, 19, 240],
    ["0-20000-0-06280", "Groningen/Eelde", 53.124, 6.585, 7.1, 13, 250],
    ["0-20000-0-06290", "Twenthe", 52.274, 6.891, 8.2, 11, 230],
    ["0-20000-0-06375", "Volkel", 51.659, 5.707, 10.4, 12, 210],
    ["0-20000-0-06380", "Maastricht", 50.906, 5.762, 11.5, 9, 180],
    ["0-20000-0-06310", "Vlissingen", 51.442, 3.596, 10.9, 28, 220],
    ["0-20000-0-06270", "Leeuwarden", 53.224, 5.752, 7.6, 21, 260],
    ["0-20000-0-06235", "De Kooy", 52.928, 4.781, 8.3, 26, 250],
    // Wind-only stations (no temperature), mostly at sea and on the IJsselmeer.
    ["0-20000-0-06248", "Wijdenes", 52.633, 5.173, null, 15, 135],
    ["0-528-0-06233", "Assendelft", 52.482, 4.726, null, 9, 10],
    ["0-20000-0-06258", "Houtribdijk", 52.649, 5.401, null, 24, 240],
    ["0-20000-0-06320", "Lichteiland Goeree", 51.926, 3.67, null, 35, 230],
    ["0-20000-0-06312", "Oosterschelde", 51.768, 3.622, null, 31, 225],
    ["0-20000-0-06209", "IJmond", 52.465, 4.518, 9.0, 27, 245],
    ["0-20000-0-06225", "IJmuiden", 52.462, 4.555, 9.3, 28, 250],
    ["0-20000-0-06330", "Hoek van Holland", 51.991, 4.122, 10.5, 25, 230],
    ["0-20000-0-06348", "Cabauw", 51.97, 4.926, 10.0, 12, 215],
    ["0-20000-0-06340", "Woensdrecht", 51.449, 4.342, 10.6, 14, 210],
    ["0-20000-0-06350", "Gilze-Rijen", 51.565, 4.936, 10.3, 13, 205],
  ];
  return {
    stations: rows.map(([id, name, latitude, longitude, t, ff, dd]) => ({
      id,
      name,
      latitude,
      longitude,
      observation: {
        time,
        ...(t === null ? {} : { temperatureC: t }),
        windSpeed10mKmh: ff,
        windDirectionDeg: dd,
      },
    })),
    source: {
      provider: "knmi-edr",
      collection: "10-minute-in-situ-meteorological-observations",
      retrievedAt: new Date().toISOString(),
      observationTime: time,
    },
  };
}

async function assertRadarOverlayLoaded(page) {
  // The radar frame is painted as a MapLibre image source on the canvas; the
  // container reports data-radar-frame="loaded" once the source has data.
  await expect(page.getByTestId("rain-radar-map")).toHaveAttribute(
    "data-radar-frame",
    "loaded",
    { timeout: 45_000 },
  );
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
    // data-basemap-grey is set on the map "load" event, which can come
    // after the radar overlay is ready (since #11): wait for it.
    await expect(page.getByTestId("rain-radar-map")).toHaveAttribute(
      "data-basemap-grey",
      "true",
      { timeout: 30_000 },
    );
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
  // data-basemap-grey is set on the map "load" event, which can come
  // after the radar overlay is ready (since #11): wait for it.
  await expect(page.getByTestId("rain-radar-map")).toHaveAttribute(
    "data-basemap-grey",
    "true",
    { timeout: 30_000 },
  );
  await page.locator(".maplibregl-ctrl-zoom-out").click();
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

/** Opens a station popover (Schiphol) so the screenshot shows the A4 UI. */
async function captureStationPopover(viewport, path) {
  const context = await browser.newContext({
    viewport,
    isMobile: viewport.width < 1024,
    hasTouch: viewport.width < 1024,
  });
  const page = await context.newPage();
  await mockAppApisExceptRadar(page);
  const origin = baseURL.replace(/\/$/, "");
  const query = new URLSearchParams({ lat: "52.37", lon: "4.9", naam: "Amsterdam" });
  if (vercelShare) {
    new URLSearchParams(vercelShare.replace(/^\?/, "")).forEach((value, key) =>
      query.set(key, value),
    );
  }
  await page.goto(`${origin}/?${query.toString()}`, { waitUntil: "load", timeout: 90_000 });
  await waitForLiveOrFixtureOverlay(page);
  const marker = page.locator(
    '[data-testid="station-marker"][data-station-id="0-20000-0-06240"]',
  );
  await marker.waitFor({ state: "attached", timeout: 15_000 });
  await marker.dispatchEvent("click");
  await page.getByTestId("station-popover").waitFor({ state: "visible" });
  await page.waitForTimeout(500);
  await page.screenshot({ path, fullPage: false });
  await context.close();
  return { path };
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

const popoverDesktop = await captureStationPopover(
  { width: 1280, height: 800 },
  `${outDir}/stations-popover-desktop-1280x800.png`,
);
const popoverMobile = await captureStationPopover(
  { width: 390, height: 844 },
  `${outDir}/stations-popover-mobile-390x844.png`,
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
    popoverDesktop: popoverDesktop.path,
    popoverMobile: popoverMobile.path,
    overlaySource: {
      desktop: desktop.overlaySource,
      mobilePeek375: mobilePeek375.overlaySource,
      mobilePeek390: mobilePeek390.overlaySource,
    },
  }),
);