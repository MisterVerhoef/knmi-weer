import { expect, test } from "@playwright/test";

import {
  mockRecentRadarTimes,
  mockStaleRadarTimes,
  openAmsterdamOnMap,
  precipPng,
  registerBaselineMocks,
} from "./helpers/weather-mocks";

test.describe("regenradar", () => {
  test("vraagt PDOK-tegels aan en houdt zoom boven minimum", async ({
    page,
  }) => {
    const tileRequests: string[] = [];
    const basemapHosts: string[] = [];
    await registerBaselineMocks(page);
    page.on("request", (request) => {
      const url = request.url();
      if (url.includes("tile.openstreetmap.org")) {
        basemapHosts.push("osm");
      }
      if (url.includes("cartocdn.com")) {
        basemapHosts.push("carto");
      }
    });
    await page.route("**/service.pdok.nl/**", async (route) => {
      tileRequests.push(route.request().url());
      await route.fulfill({
        status: 200,
        contentType: "image/png",
        body: precipPng,
      });
    });
    await page.route("**/api/radar/times", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockRecentRadarTimes()),
      });
    });
    await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
    await page.getByTestId("rain-radar-map").waitFor({ state: "visible", timeout: 15_000 });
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
    await expect
      .poll(() => basemapHosts.includes("osm"), { timeout: 15_000 })
      .toBe(true);
    expect(basemapHosts.includes("carto")).toBe(false);
  });

  test("toont kaart, HTML-legenda en tijd met leeftijd", async ({ page }) => {
    await page.route("**/service.pdok.nl/**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "image/png",
        body: precipPng,
      });
    });
    await openAmsterdamOnMap(page);
    await expect(page.getByTestId("rain-radar-map")).toBeVisible();
    await expect(page.getByTestId("rain-radar-legend")).toBeVisible();
    const width = page.viewportSize()?.width ?? 1280;
    if (width >= 1024) {
      await expect(
        page.getByTestId("rain-radar-legend").getByText(">40"),
      ).toBeVisible();
    } else {
      await expect(page.getByTestId("rain-radar-legend-toggle")).toBeVisible();
    }
    await expect(page.getByTestId("rain-radar-slider")).toBeVisible();
    await expect(page.getByTestId("rain-radar-play")).toBeEnabled({
      timeout: 15_000,
    });
    await expect(page.getByTestId("rain-radar-clock")).toContainText("·");
    await expect(page.locator(".radar-marker-label")).toContainText("Amsterdam");
  });

  test("loopt animatie en pauzeert", async ({ page }) => {
    await openAmsterdamOnMap(page);
    const slider = page.getByTestId("rain-radar-slider");
    await slider.fill("0");
    await page.getByTestId("rain-radar-play").click();
    await expect(page.getByTestId("rain-radar-play")).toContainText("Pauze");
    await expect(slider).not.toHaveValue("0", { timeout: 5_000 });
    await page.getByTestId("rain-radar-play").click();
    await expect(page.getByTestId("rain-radar-play")).toContainText("Afspelen");
  });

  test("tijdlijn toont waarneming, nu-markering en verwachting en start op nu", async ({
    page,
  }) => {
    await openAmsterdamOnMap(page);
    const slider = page.getByTestId("rain-radar-slider");
    // 24 observaties + 24 forecaststappen (R+5 t/m R+120)
    await expect(slider).toHaveAttribute("max", "47", { timeout: 15_000 });
    // startindex = nowIndex = laatste observatie ('nu'). Autoplays may already
    // have taken a step, so we assert the recorded start, not the live value.
    await expect(page.getByTestId("rain-radar-controls")).toHaveAttribute(
      "data-initial-index",
      "23",
    );
    await expect(page.getByTestId("rain-radar-label-observation")).toBeVisible();
    await expect(page.getByTestId("rain-radar-label-observation")).toHaveText(
      "waarneming",
    );
    await expect(page.getByTestId("rain-radar-now-marker")).toBeVisible();
    await expect(page.getByTestId("rain-radar-now-marker")).toContainText("nu");
    await expect(page.getByTestId("rain-radar-label-forecast")).toBeVisible();
    await expect(page.getByTestId("rain-radar-label-forecast")).toHaveText(
      "verwachting",
    );
  });

  test("slider naar het einde toont forecastbeeld en vraagt forecast-frame op", async ({
    page,
  }) => {
    const forecastFrameRequests: string[] = [];
    await openAmsterdamOnMap(page);
    page.on("request", (request) => {
      if (request.url().includes("/api/radar/forecast/frame")) {
        forecastFrameRequests.push(request.url());
      }
    });
    const slider = page.getByTestId("rain-radar-slider");
    await expect(slider).toHaveAttribute("max", "47", { timeout: 15_000 });
    await slider.fill("47");
    await expect(page.getByTestId("rain-radar-controls")).toHaveAttribute(
      "data-phase",
      "forecast",
    );
    await expect(page.getByTestId("rain-radar-clock")).toContainText(
      "+120 min (verwachting)",
    );
    await expect
      .poll(() => forecastFrameRequests.length, { timeout: 15_000 })
      .toBeGreaterThan(0);
    const url = new URL(forecastFrameRequests[0]!);
    expect(url.pathname).toBe("/api/radar/forecast/frame");
    expect(url.searchParams.get("reference")).toBeTruthy();
    expect(url.searchParams.get("time")).toBeTruthy();
  });

  test("stap vooruit vanaf nu gaat naar +5 min (verwachting)", async ({ page }) => {
    await openAmsterdamOnMap(page);
    const slider = page.getByTestId("rain-radar-slider");
    await expect(slider).toHaveAttribute("max", "47", { timeout: 15_000 });
    const play = page.getByTestId("rain-radar-play");
    if ((await play.getAttribute("aria-pressed")) === "true") {
      await play.click();
    }
    await slider.fill("23");
    await expect(slider).toHaveValue("23");
    await page.getByRole("button", { name: "Volgende radarbeeld" }).click();
    await expect(slider).toHaveValue("24");
    await expect(page.getByTestId("rain-radar-controls")).toHaveAttribute(
      "data-phase",
      "forecast",
    );
    await expect(page.getByTestId("rain-radar-clock")).toContainText(
      "+5 min (verwachting)",
    );
  });

  test("forecast-tijden 503: alleen waarnemingen met calm melding", async ({
    page,
  }) => {
    await registerBaselineMocks(page);
    await page.route("**/api/radar/forecast/times", async (route) => {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "upstream_error", message: "nope" },
        }),
      });
    });
    await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
    await page.getByTestId("rain-radar-map").waitFor({ state: "visible", timeout: 15_000 });
    const note = page.getByTestId("rain-radar-forecast-note");
    await expect(note).toBeVisible({ timeout: 15_000 });
    await expect(note).toContainText(
      "Verwachting tijdelijk niet beschikbaar; alleen waarnemingen.",
    );
    // geen rode alert
    await expect(page.getByTestId("rain-radar-error")).toHaveCount(0);
    await expect(page.getByTestId("rain-radar-frame-error")).toHaveCount(0);
    // alleen waarnemingen: 24 frames, geen verwachting-label
    const slider = page.getByTestId("rain-radar-slider");
    await expect(slider).toHaveAttribute("max", "23", { timeout: 15_000 });
    await expect(page.getByTestId("rain-radar-controls")).toHaveAttribute(
      "data-initial-index",
      "23",
    );
    await expect(page.getByTestId("rain-radar-label-observation")).toBeVisible();
    await expect(page.getByTestId("rain-radar-label-forecast")).toHaveCount(0);
    await expect(page.getByTestId("rain-radar-now-marker")).toBeVisible();
  });

  test("Radar loopt achter bij observaties ouder dan 20 min", async ({ page }) => {
    await registerBaselineMocks(page);
    await page.route("**/api/radar/times", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockStaleRadarTimes()),
      });
    });
    await page.route("**/api/radar/forecast/times", async (route) => {
      await route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    });
    await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
    await page.getByTestId("rain-radar-map").waitFor({ state: "visible", timeout: 15_000 });
    const lag = page.getByTestId("rain-radar-lag-notice");
    await expect(lag).toBeVisible({ timeout: 15_000 });
    await expect(lag).toContainText("Radar loopt achter");
  });

  test("toont lege staat zonder tijden", async ({ page }) => {
    await registerBaselineMocks(page);
    await page.route("**/api/radar/times", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ...mockRecentRadarTimes(),
          times: [],
          defaultTime: "",
        }),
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

  test("framefout eindigt laadtijd en toont quotummelding, ook op minZoom", async ({
    page,
  }) => {
    await registerBaselineMocks(page);
    await page.route("**/api/radar/frame?*", async (route) => {
      await route.fulfill({
        status: 429,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "rate_limited", message: "KNMI WMS rate limit exceeded." },
        }),
      });
    });
    await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
    await page.getByTestId("rain-radar-map").waitFor({ state: "visible", timeout: 15_000 });
    const map = page.getByTestId("rain-radar-map");
    await expect.poll(() => map.getAttribute("data-map-zoom"), { timeout: 15_000 }).not.toBeNull();
    const frameError = page.getByTestId("rain-radar-frame-error");
    await expect(frameError).toBeVisible({ timeout: 15_000 });
    await expect(frameError).toContainText(
      "Radar tijdelijk niet beschikbaar, probeer het zo opnieuw.",
    );
    await expect(page.getByText("anonieme KNMI WMS-toegang")).toHaveCount(0);
    await expect(page.getByTestId("rain-radar-loading")).toHaveCount(0);

    const zoomOut = page.locator("button.maplibregl-ctrl-zoom-out");
    for (let i = 0; i < 8; i += 1) {
      const zoom = Number(await map.getAttribute("data-map-zoom"));
      const minZoom = Number(await map.getAttribute("data-map-min-zoom"));
      if (Number.isFinite(zoom) && Number.isFinite(minZoom) && zoom <= minZoom) {
        break;
      }
      if (await zoomOut.isEnabled()) {
        await zoomOut.click();
      } else {
        break;
      }
    }
    await expect
      .poll(async () => {
        const zoom = Number(await map.getAttribute("data-map-zoom"));
        const minZoom = Number(await map.getAttribute("data-map-min-zoom"));
        return Number.isFinite(zoom) && Number.isFinite(minZoom) && zoom <= minZoom;
      }, { timeout: 10_000 })
      .toBe(true);
    await expect(page.getByTestId("rain-radar-loading")).toHaveCount(0);
    await expect(frameError).toBeVisible();
    const radarFrame = await map.getAttribute("data-radar-frame");
    expect(radarFrame).not.toBe("loading");
  });
});
