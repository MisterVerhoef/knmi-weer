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

const mockForecast = {
  location: {
    latitude: 52.37,
    longitude: 4.9,
    timezone: "Europe/Amsterdam",
  },
  current: {
    time: "2026-11-19T14:00",
    temperature2m: 7,
    precipitation: 0,
    windSpeed10m: 18,
    windDirection10m: 225,
    cloudCover: 100,
    weatherCode: 3,
  },
  hourly: [
    {
      time: "2026-11-19T15:00",
      temperature2m: 8,
      precipitation: 0,
      windSpeed10m: 15,
      windDirection10m: 200,
      cloudCover: 100,
      weatherCode: 3,
    },
  ],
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

async function mockAppApisExceptRadar(page) {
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
    waitUntil: "networkidle",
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
  await page.waitForTimeout(2000);
  await page.screenshot({ path, fullPage: false });
  await context.close();
  return { path };
}

const desktop = await capture(
  { width: 1280, height: 800 },
  `${outDir}/map-layout-desktop-1280x800.png`,
  false,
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