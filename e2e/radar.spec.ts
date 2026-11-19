import { expect, test } from "@playwright/test";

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

/** 2×2 PNG with a saturated blue pixel (counts as precipitation). */
const precipPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABW08JjAAAAF0lEQVQI12P4z8BQz0AEYBxVSFUCAAQkBfgVn0HfAAAAAElFTkSuQmCC",
  "base64",
);

const amsterdamSuggestion = {
  id: "wpl-test",
  label: "Amsterdam, Amsterdam, Noord-Holland",
  name: "Amsterdam",
  subtitle: "Woonplaats · Noord-Holland",
  type: "woonplaats",
};

function registerBaselineMocks(page: import("@playwright/test").Page) {
  return Promise.all([
    page.route("**/api/locations?q=*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ results: [amsterdamSuggestion] }),
      });
    }),
    page.route("**/api/weather?*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockForecast),
      });
    }),
    page.route("**/api/station?*", async (route) => {
      await route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    }),
  ]);
}

async function openAmsterdamWithRadar(page: import("@playwright/test").Page) {
  await registerBaselineMocks(page);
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

  await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
  await expect(page.getByTestId("rain-radar-section")).toBeVisible({
    timeout: 15_000,
  });
}

test.describe("regenradar", () => {
  test("vraagt PDOK-tegels aan en houdt zoom boven minimum", async ({
    page,
  }) => {
    const tileRequests: string[] = [];
    await page.route("**/service.pdok.nl/**", async (route) => {
      tileRequests.push(route.request().url());
      await route.fulfill({
        status: 200,
        contentType: "image/png",
        body: precipPng,
      });
    });
    await openAmsterdamWithRadar(page);
    await expect
      .poll(() => tileRequests.length, { timeout: 10_000 })
      .toBeGreaterThan(0);
    const map = page.getByTestId("rain-radar-map");
    await expect
      .poll(() => map.getAttribute("data-map-zoom"), { timeout: 10_000 })
      .not.toBeNull();
    const zoom = Number(await map.getAttribute("data-map-zoom"));
    const minZoom = Number(await map.getAttribute("data-map-min-zoom"));
    expect(Number.isFinite(zoom)).toBe(true);
    expect(zoom).toBeGreaterThanOrEqual(minZoom);
    expect(tileRequests.some((url) => /EPSG:3857\/\d+\//.test(url))).toBe(true);
  });

  test("toont kaart, HTML-legenda en tijd met leeftijd", async ({ page }) => {
    await openAmsterdamWithRadar(page);
    await expect(page.getByTestId("rain-radar-map")).toBeVisible();
    await expect(page.getByTestId("rain-radar-legend")).toBeVisible();
    await expect(page.getByText("0,2")).toBeVisible();
    await expect(page.getByTestId("rain-radar-slider")).toBeVisible();
    await expect(page.getByTestId("rain-radar-play")).toBeEnabled();
    await expect(page.getByTestId("rain-radar-clock")).toContainText("·");
    await expect(page.locator(".radar-marker-label")).toContainText("Amsterdam");
  });

  test("loopt animatie en pauzeert", async ({ page }) => {
    await openAmsterdamWithRadar(page);
    const slider = page.getByTestId("rain-radar-slider");
    await slider.fill("0");
    await page.getByTestId("rain-radar-play").click();
    await expect(page.getByTestId("rain-radar-play")).toContainText("Pauze");
    await expect(slider).not.toHaveValue("0", { timeout: 5_000 });
    await page.getByTestId("rain-radar-play").click();
    await expect(page.getByTestId("rain-radar-play")).toContainText("Afspelen");
  });

  test("toont lege staat zonder tijden", async ({ page }) => {
    await registerBaselineMocks(page);
    await page.route("**/api/radar/times", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ...radarTimes, times: [], defaultTime: "" }),
      });
    });
    await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
    await expect(page.getByTestId("rain-radar-empty")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId("rain-radar-empty")).toContainText(
      "Geen neerslag",
    );
  });

  test("foutstatus bij ontbrekende sleutel", async ({ page }) => {
    await registerBaselineMocks(page);
    await page.route("**/api/radar/times", async (route) => {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "missing_key", message: "No key" },
        }),
      });
    });

    await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
    await expect(page.getByTestId("rain-radar-error")).toBeVisible({
      timeout: 15_000,
    });
  });
});