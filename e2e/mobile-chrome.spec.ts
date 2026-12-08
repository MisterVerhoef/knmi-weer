import { expect, test, type Page, type Route } from "@playwright/test";

import { openAmsterdamOnMap, registerBaselineMocks } from "./helpers/weather-mocks";

/** 1×1 transparante PNG: een radarframe zonder neerslag. */
const TRANSPARENT_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

/** Radar ~15 min behind, so the clock reads "HH:MM · 15 min geleden". */
function laggingRadarTimes() {
  const slotMs = 5 * 60 * 1000;
  const newestMs = Math.floor(Date.now() / slotMs) * slotMs - 15 * 60 * 1000;
  const times = Array.from({ length: 24 }, (_, i) => newestMs - (23 - i) * slotMs).map((ms) =>
    new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z"),
  );
  return {
    times,
    defaultTime: times[times.length - 1],
    layer: "precipitation_real_time",
    style: "rainrate-blue-to-purple/shaded",
    bbox: { minLon: 0, minLat: 48.895305, maxLon: 10.856454, maxLat: 55.973601 },
    intervalMinutes: 5,
    usingApiKey: true,
    source: { dataset: "nl_rdr_data_rtcor_5m_1.0", retrievedAt: new Date().toISOString() },
  };
}

async function visibleChromeTargets(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="rain-radar-chrome"] button')]
      .filter((element) => (element as HTMLElement).offsetParent !== null)
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          name: (element.getAttribute("aria-label") ?? element.textContent ?? "").trim(),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        };
      }),
  );
}

test.describe("mobile radar bar (390 px)", () => {
  test.beforeEach(({ }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-chrome", "Alleen op mobiel project");
  });

  test("full time is visible next to the controls", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await registerBaselineMocks(page);
    await page.route("**/api/radar/times", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(laggingRadarTimes()) }),
    );
    await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
    const clock = page.getByTestId("rain-radar-clock");
    await expect(clock).toBeVisible({ timeout: 30_000 });
    const compact = page.getByTestId("rain-radar-clock-compact");
    await expect(compact).toBeVisible();
    await expect.poll(() => compact.innerText()).toMatch(/^\d{2}:\d{2} · \d+ min geleden$/);
    const fits = await clock.evaluate((element) => element.scrollWidth <= element.clientWidth + 1);
    const clockBox = await compact.boundingBox();
    const chromeBox = await page.getByTestId("rain-radar-chrome").boundingBox();
    expect(clockBox!.x + clockBox!.width).toBeLessThanOrEqual(chromeBox!.x + chromeBox!.width);
    expect(fits).toBe(true);
    // The full wording stays available to screen readers.
    await expect(clock).toContainText("min geleden");
  });

  test("every control in the radar bar is at least 44×44", async ({ page }) => {
    await openAmsterdamOnMap(page);
    const targets = await visibleChromeTargets(page);
    const names = targets.map((t) => t.name);
    expect(names).toEqual(
      expect.arrayContaining(["Vorige radarbeeld", "Volgende radarbeeld", "Legenda"]),
    );
    expect(names.some((name) => name === "Afspelen" || name === "Pauze")).toBe(true);
    expect(targets.some((t) => t.name.startsWith("✓"))).toBe(true);
    for (const target of targets) {
      expect(target.width, target.name).toBeGreaterThanOrEqual(44);
      expect(target.height, target.name).toBeGreaterThanOrEqual(44);
    }
    await page.getByTestId("rain-radar-legend-toggle").click();
    for (const target of await visibleChromeTargets(page)) {
      expect(target.height, target.name).toBeGreaterThanOrEqual(44);
    }
  });

  test("model grid is coarser, 12 px translucent pill labels on mobile", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await page.getByTestId("model-layer-toggle").click();
    const visible = page.locator('[data-testid="model-grid-label"]:not(.model-grid-label--hidden)');
    await expect(visible.first()).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(500);
    const centres = await visible.evaluateAll((elements) =>
      elements.map((element) => {
        const rect = element.getBoundingClientRect();
        return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      }),
    );
    expect(centres.length).toBeGreaterThanOrEqual(6);
    let nearest = Infinity;
    for (let i = 0; i < centres.length; i++) {
      for (let j = i + 1; j < centres.length; j++) {
        nearest = Math.min(nearest, Math.hypot(centres[i].x - centres[j].x, centres[i].y - centres[j].y));
      }
    }
    // Full grid at this zoom is ~36 px apart; every second point doubles that.
    expect(nearest).toBeGreaterThanOrEqual(55);
    await expect(visible.first()).toHaveCSS("font-size", "12px");
    // Compact translucent pill, not a solid chip: no border, 85% card background.
    await expect(visible.first()).toHaveCSS("border-top-style", "none");
    await expect(visible.first()).toHaveCSS("background-color", "color(srgb 1 0.964706 0.917647 / 0.85)");
    await expect(visible.first()).toHaveCSS("border-top-left-radius", "999px");
    // Rotterdam's grid point sits on the place name: skipped on mobile.
    await expect(page.locator('[data-testid="model-grid-label"][data-point-id="51.90_4.50"]')).toHaveCount(0);
  });

  test("mm/u-legenda alleen als het regent: transparant frame verbergt de schaal", async ({
    page,
  }) => {
    await registerBaselineMocks(page);
    const transparentPng = Buffer.from(TRANSPARENT_PNG_BASE64, "base64");
    const dryFrame = (route: Route) =>
      route.fulfill({ status: 200, contentType: "image/png", body: transparentPng });
    await page.route("**/api/radar/frame?*", dryFrame);
    await page.route("**/api/radar/forecast/frame?*", dryFrame);
    await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
    // De bedieningsrij is er gewoon; alleen de mm/u-schaal ontbreekt.
    await expect(page.getByTestId("rain-radar-controls")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("rain-radar-legend-scale")).toHaveCount(0);
    await expect(page.getByTestId("rain-radar-legend-strip")).toHaveCount(0);
    await expect(page.getByTestId("rain-radar-legend-toggle")).toHaveCount(0);
  });

  test("mm/u-legenda zichtbaar met de standaard-regenfixture", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await expect(page.getByTestId("rain-radar-legend-scale")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("rain-radar-legend-strip")).toBeVisible();
    await expect(page.getByTestId("rain-radar-legend-toggle")).toBeVisible();
  });

  test("expanded sheet: nothing floats over it, no fit warning", async ({ page }) => {
    const warnings: string[] = [];
    page.on("console", (message) => {
      if (message.text().includes("Map cannot fit within canvas")) {
        warnings.push(message.text());
      }
    });
    await openAmsterdamOnMap(page);
    await page.getByTestId("weather-sheet-expand").click();
    await expect(page.locator(".map-first-app")).toHaveAttribute("data-sheet-snap", "expanded");
    await page.waitForTimeout(600);
    await expect(page.getByTestId("rain-radar-chrome")).toBeHidden();
    const sheet = page.getByTestId("weather-bottom-sheet");
    const covered = await sheet.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const misses: string[] = [];
      for (const fx of [0.1, 0.5, 0.9]) {
        for (const fy of [0.2, 0.5, 0.8]) {
          const x = rect.left + rect.width * fx;
          const y = Math.min(window.innerHeight - 4, rect.top + (window.innerHeight - rect.top) * fy);
          const hit = document.elementFromPoint(x, y);
          if (hit && !element.contains(hit)) {
            misses.push(`${Math.round(x)},${Math.round(y)} ${hit.tagName}.${hit.className}`);
          }
        }
      }
      return misses;
    });
    expect(covered).toEqual([]);
    await page.getByTestId("weather-sheet-expand").click();
    await page.waitForTimeout(600);
    expect(warnings).toEqual([]);
  });
});

test("favicon is served (no 404)", async ({ page, request }) => {
  const missing: string[] = [];
  page.on("response", (response) => {
    if (response.status() === 404 && /favicon|icon/.test(response.url())) {
      missing.push(response.url());
    }
  });
  await registerBaselineMocks(page);
  await page.goto("/");
  await page.waitForLoadState("load");
  expect((await request.get("/favicon.ico")).status()).toBe(200);
  await expect(page.locator('link[rel="icon"]').first()).toBeAttached();
  expect(missing).toEqual([]);
});
