import { readFileSync } from "node:fs";
import { join } from "node:path";
import { mkdir } from "node:fs/promises";

import { chromium, expect } from "@playwright/test";

const baseURL =
  process.env.SCREENSHOT_BASE_URL ?? "http://127.0.0.1:3100";

const outDir = "/opt/cursor/artifacts";
const radarPng = readFileSync(
  join(process.cwd(), "e2e/fixtures/radar-frame.png"),
);

const radarTimes = {
  times: [
    "2026-11-19T18:40:00Z",
    "2026-11-19T18:45:00Z",
    "2026-11-19T18:50:00Z",
  ],
  defaultTime: "2026-11-19T18:50:00Z",
  layer: "precipitation_real_time",
  style: "rainrate-blue-to-purple/shaded",
  bbox: {
    minLon: 0,
    minLat: 48.895305,
    maxLon: 10.856454,
    maxLat: 55.973601,
  },
  intervalMinutes: 5,
  usingApiKey: true,
  source: {
    dataset: "nl_rdr_data_rtcor_5m_1.0",
    retrievedAt: "2026-11-19T18:55:00.000Z",
  },
};

async function mockRadarOnly(page) {
  await page.route("**/api/radar/times", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(radarTimes),
    });
  });
  await page.route("**/api/radar/frame?*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "image/png",
      body: radarPng,
    });
  });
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
  await mockRadarOnly(page);
  await page.goto(`${baseURL}/?lat=52.37&lon=4.9&naam=Amsterdam`, {
    waitUntil: "networkidle",
    timeout: 60_000,
  });
  await page.getByTestId("rain-radar-map").waitFor({
    state: "visible",
    timeout: 45_000,
  });
  await page.getByTestId("rain-radar-chrome").waitFor({
    state: "visible",
    timeout: 45_000,
  });
  await page.getByTestId("rain-radar-overlay-img").waitFor({
    state: "visible",
    timeout: 45_000,
  });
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
  if (zoom < 7) {
    throw new Error(`Map zoom ${zoom} too far out; Netherlands should fill the viewport`);
  }
  await page.waitForTimeout(2500);
  await page.screenshot({ path, fullPage: false });
  await context.close();
  return path;
}

const desktop = await capture(
  { width: 1280, height: 800 },
  `${outDir}/map-layout-desktop-1280x800.png`,
  false,
);
const mobile = await capture(
  { width: 390, height: 844 },
  `${outDir}/map-layout-mobile-390x844-peek.png`,
  true,
);

await browser.close();
console.log(JSON.stringify({ baseURL, desktop, mobile }));