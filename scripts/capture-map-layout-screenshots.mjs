import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const mockForecast = {
  location: { latitude: 52.37, longitude: 4.9, timezone: "Europe/Amsterdam" },
  current: {
    time: "2026-11-19T14:00",
    temperature2m: 11.2,
    precipitation: 0.4,
    windSpeed10m: 18.5,
    windDirection10m: 225,
    cloudCover: 72,
    weatherCode: 3,
  },
  hourly: [
    {
      time: "2026-11-19T15:00",
      temperature2m: 12,
      precipitation: 0,
      windSpeed10m: 15,
      windDirection10m: 200,
      cloudCover: 80,
      weatherCode: 3,
    },
  ],
  source: {
    provider: "open-meteo",
    model: "knmi_harmonie_arome_netherlands",
    retrievedAt: "2026-11-19T13:00:00.000Z",
  },
};

const radarTimes = {
  times: ["2026-11-19T18:40:00Z", "2026-11-19T18:45:00Z", "2026-11-19T18:50:00Z"],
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

const precipPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABW08JjAAAAF0lEQVQI12P4z8BQz0AEYBxVSFUCAAQkBfgVn0HfAAAAAElFTkSuQmCC",
  "base64",
);

async function mockBaseline(page) {
  await page.route("**/api/weather?*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockForecast),
    });
  });
  await page.route("**/api/station?*", async (route) => {
    await route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
  });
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
      body: precipPng,
    });
  });
  await page.route("**/service.pdok.nl/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "image/png",
      body: precipPng,
    });
  });
}

const baseURL = process.env.SCREENSHOT_BASE_URL ?? "http://127.0.0.1:3100";
const outDir = "/opt/cursor/artifacts";

await mkdir(outDir, { recursive: true });

const browser = await chromium.launch();
const ctxDesktop = await browser.newContext({
  viewport: { width: 1280, height: 800 },
});
const desktop = await ctxDesktop.newPage();
await mockBaseline(desktop);
await desktop.goto(`${baseURL}/?lat=52.37&lon=4.9&naam=Amsterdam`);
await desktop.getByTestId("rain-radar-map").waitFor({ state: "visible", timeout: 20_000 });
await desktop.waitForTimeout(1200);
await desktop.screenshot({
  path: `${outDir}/map-layout-desktop-1280x800.png`,
  fullPage: false,
});

const ctxMobile = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
const mobile = await ctxMobile.newPage();
await mockBaseline(mobile);
await mobile.goto(`${baseURL}/?lat=52.37&lon=4.9&naam=Amsterdam`);
await mobile.getByTestId("weather-peek-bar").waitFor({ state: "visible", timeout: 20_000 });
await mobile.waitForTimeout(1200);
await mobile.screenshot({
  path: `${outDir}/map-layout-mobile-390x844-peek.png`,
  fullPage: false,
});

await browser.close();
console.log("Saved desktop and mobile screenshots to", outDir);