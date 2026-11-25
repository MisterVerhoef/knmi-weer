import { expect, test, type Page } from "@playwright/test";

import {
  ensureWeatherDetailsVisible,
  registerBaselineMocks,
  registerStationsMock,
} from "./helpers/weather-mocks";

const nearestStation = {
  station: {
    id: "0-20000-0-06240",
    name: "Amsterdam/Schiphol",
    latitude: 52.318,
    longitude: 4.79,
    distanceKm: 9.1,
  },
  observation: {
    time: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
    temperatureC: 9.4,
    windSpeed10mKmh: 22,
    windDirectionDeg: 230,
    humidityPercent: 81,
  },
  source: {
    provider: "knmi-edr",
    collection: "10-minute-in-situ-meteorological-observations",
    retrievedAt: new Date().toISOString(),
  },
};

type Setup = { stationsStatus?: number; counter?: { count: number } };

/**
 * Baseline mocks first; Playwright uses the most recently registered route,
 * so the overrides below win over the baseline station/stations mocks.
 */
async function openAmsterdam(page: Page, setup: Setup = {}) {
  await registerBaselineMocks(page);
  await page.route("**/api/station?*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(nearestStation),
    });
  });
  await registerStationsMock(page, {
    counter: setup.counter,
    status: setup.stationsStatus,
  });
  await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
  await expect(page.getByTestId("rain-radar-map")).toHaveAttribute(
    "data-radar-frame",
    "loaded",
    { timeout: 45_000 },
  );
}

function marker(page: Page, stationId: string) {
  return page.locator(`[data-testid="station-marker"][data-station-id="${stationId}"]`);
}

/**
 * Markers sit under the overlay chrome on small viewports (search bar, bottom
 * sheet), so on mobile we activate the button via the DOM instead of a
 * pointer click at its centre. The handler under test is the same.
 */
async function activate(page: Page, stationId: string) {
  const button = marker(page, stationId);
  await expect(button).toBeAttached();
  const width = page.viewportSize()?.width ?? 1280;
  if (width >= 1024) {
    await button.click();
  } else {
    await button.dispatchEvent("click");
  }
}

/** Bounding boxes of the visible (not collision-hidden) station markers. */
async function visibleMarkerBoxes(page: Page) {
  return page.locator('[data-testid="station-marker"]:not(.station-marker--hidden)').evaluateAll(
    (elements) =>
      elements.map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          id: (element as HTMLElement).dataset.stationId ?? "",
          left: rect.left,
          top: rect.top,
          right: rect.right,
          bottom: rect.bottom,
        };
      }),
  );
}

type Rect = { left: number; top: number; right: number; bottom: number };

function overlaps(a: Rect, b: Rect) {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

async function expectNoOverlaps(page: Page) {
  await expect
    .poll(async () => {
      const boxes = await visibleMarkerBoxes(page);
      const pairs: string[] = [];
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          if (overlaps(boxes[i]!, boxes[j]!)) {
            pairs.push(`${boxes[i]!.id}~${boxes[j]!.id}`);
          }
        }
      }
      return boxes.length > 0 ? pairs : ["no visible markers"];
    }, { timeout: 10_000 })
    .toEqual([]);
}

test.describe("KNMI stations on the map", () => {
  test("markers appear and selecting one links the Gemeten card", async ({ page }) => {
    await openAmsterdam(page);

    await expect(page.getByTestId("station-marker").first()).toBeAttached({
      timeout: 15_000,
    });
    const berkhout = marker(page, "0-20000-0-06249");
    await expect(berkhout).toHaveAttribute("aria-label", /Station Berkhout/);

    await activate(page, "0-20000-0-06249");
    const popover = page.getByTestId("station-popover");
    await expect(popover).toBeVisible();
    await expect(popover).toContainText("Berkhout");
    await expect(berkhout).toHaveClass(/station-marker--selected/);

    // Close the popover before opening the sheet/panel.
    await page.keyboard.press("Escape");
    await expect(popover).toBeHidden();

    await ensureWeatherDetailsVisible(page);
    const measured = page.getByTestId("measured-weather-card");
    await expect(measured).toContainText("Berkhout");
    await expect(page.getByTestId("station-selected-note")).toContainText(
      "Gekozen op kaart: Berkhout",
    );

    await page.getByTestId("station-reset").click();
    await expect(measured).toContainText("Amsterdam/Schiphol");
    await expect(page.getByTestId("station-selected-note")).toHaveCount(0);
  });

  test("keyboard: Enter opens the popover, Escape closes and restores focus", async ({
    page,
  }) => {
    await openAmsterdam(page);
    const schiphol = marker(page, "0-20000-0-06240");
    await expect(schiphol).toBeAttached({ timeout: 15_000 });

    await schiphol.focus();
    await page.keyboard.press("Enter");
    const popover = page.getByTestId("station-popover");
    await expect(popover).toBeVisible();
    await expect(popover).toHaveAttribute("role", "dialog");
    await expect(popover).toContainText("Amsterdam/Schiphol");

    await page.keyboard.press("Escape");
    await expect(popover).toBeHidden();
    await expect(schiphol).toBeFocused();
  });

  test("one /api/stations request, also after zooming and panning", async ({ page }) => {
    const counter = { count: 0 };
    await openAmsterdam(page, { counter });
    await expect(page.getByTestId("station-marker").first()).toBeAttached({
      timeout: 15_000,
    });

    const zoomIn = page.locator(".maplibregl-ctrl-zoom-in");
    const zoomOut = page.locator(".maplibregl-ctrl-zoom-out");
    await zoomOut.click();
    await zoomOut.click();
    await zoomIn.click();

    const map = page.getByTestId("rain-radar-map");
    const box = await map.boundingBox();
    if (box) {
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 3;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 80, y + 40, { steps: 5 });
      await page.mouse.up();
    }

    // Give any (unwanted) refetch a chance to happen before asserting.
    await expect(page.getByTestId("station-marker").first()).toBeAttached();
    await page.waitForLoadState("networkidle");
    expect(counter.count).toBe(1);
  });

  test("503 from /api/stations: no markers, no error UI, radar still loads", async ({
    page,
  }) => {
    await openAmsterdam(page, { stationsStatus: 503 });
    await page.waitForLoadState("networkidle");
    await expect(page.getByTestId("station-marker")).toHaveCount(0);
    await expect(page.getByTestId("station-popover")).toHaveCount(0);
    await expect(page.getByTestId("rain-radar-error")).toHaveCount(0);
    await expect(page.getByTestId("rain-radar-map")).toHaveAttribute(
      "data-radar-frame",
      "loaded",
    );
  });

  test("stations response carries no key or authorization header", async ({ page }) => {
    await registerBaselineMocks(page);
    const responsePromise = page.waitForResponse("**/api/stations");
    await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
    const response = await responsePromise;
    const body = await response.text();
    expect(body).not.toContain("KNMI_API_KEY");
    expect(response.request().headers()["authorization"]).toBeUndefined();
  });

  test("place label never covers Schiphol; Schiphol is clickable", async ({ page }) => {
    await openAmsterdam(page);
    const schiphol = marker(page, "0-20000-0-06240");
    await expect(schiphol).toBeVisible({ timeout: 15_000 });
    await expect(schiphol).not.toHaveClass(/station-marker--hidden/);
    await expect
      .poll(async () => {
        const label = await page.locator(".radar-marker-label").boundingBox();
        const dot = await page.locator(".radar-marker-dot").boundingBox();
        const box = await schiphol.boundingBox();
        if (!label || !dot || !box) {
          return "missing";
        }
        const asRect = (b: { x: number; y: number; width: number; height: number }) => ({
          left: b.x,
          top: b.y,
          right: b.x + b.width,
          bottom: b.y + b.height,
        });
        return overlaps(asRect(label), asRect(box)) || overlaps(asRect(dot), asRect(box))
          ? "overlap"
          : "clear";
      })
      .toBe("clear");
    if ((page.viewportSize()?.width ?? 1280) >= 1024) {
      // A real pointer click: Playwright checks Schiphol receives it.
      await schiphol.click();
      await expect(page.getByTestId("station-popover")).toContainText("Amsterdam/Schiphol");
    }
  });

  test("wind-only station shows arrow + Beaufort and explains it", async ({ page }) => {
    await openAmsterdam(page);
    const markers = page.locator('[data-testid="station-marker"]');
    await expect(markers.first()).toBeAttached({ timeout: 15_000 });
    // No bare "–" bubble anywhere.
    const texts = await markers.allTextContents();
    expect(texts.some((text) => text.includes("–"))).toBe(false);

    const wijdenes = marker(page, "0-20000-0-06248");
    await expect(wijdenes).toHaveAttribute("data-kind", "wind");
    await expect(wijdenes).toHaveAttribute("aria-label", /Bft 3 \(matig\), meet alleen wind/);
    // 15.1 km/u → Bft 3; wind is never shown in km/u any more.
    await expect(wijdenes).toContainText("Bft 3");
    expect(texts.some((text) => text.includes("km/u"))).toBe(false);
    await activate(page, "0-20000-0-06248");
    await expect(page.getByTestId("station-popover")).toContainText("Bft 3 (matig) · ZW");
    // 225° is a southwest wind. The chip arrow points where it blows to:
    // northeast. The SVG tip is the top of the unrotated icon (6, 1).
    const aim = await wijdenes.locator(".station-marker__arrow svg").evaluate((svg) => {
      const path = svg.querySelector("path");
      const ctm = path?.getScreenCTM();
      if (!path || !ctm) {
        return null;
      }
      const point = (svg as SVGSVGElement).createSVGPoint();
      point.x = 6;
      point.y = 1;
      const tip = point.matrixTransform(ctm);
      const box = svg.getBoundingClientRect();
      return {
        dx: tip.x - (box.left + box.width / 2),
        dy: box.top + box.height / 2 - tip.y,
      };
    });
    expect(aim, "wind chip arrow tip").not.toBeNull();
    expect(aim!.dx, "blows towards the east").toBeGreaterThan(2);
    expect(aim!.dy, "blows towards the north").toBeGreaterThan(2);
    await expect(page.getByTestId("station-popover")).not.toContainText("km/u");
    await expect(page.getByTestId("station-popover-wind-only")).toHaveText(
      "Dit station meet alleen wind.",
    );
    await page.keyboard.press("Escape");
    await ensureWeatherDetailsVisible(page);
    await expect(page.getByTestId("measured-wind-only-note")).toContainText(
      "Dit station meet alleen wind",
    );
    await expect(page.getByTestId("station-selected-note")).toContainText(
      "Gekozen op kaart: Wijdenes",
    );
    await expect(page.getByTestId("station-reset")).toHaveText("Terug naar dichtstbijzijnde");
  });

  test("visible markers never overlap, also after zooming out", async ({ page }) => {
    await openAmsterdam(page);
    await expect(page.getByTestId("station-marker").first()).toBeAttached({
      timeout: 15_000,
    });
    await expectNoOverlaps(page);
    const zoomOut = page.locator(".maplibregl-ctrl-zoom-out");
    await zoomOut.click();
    await expectNoOverlaps(page);
    await zoomOut.click();
    await expectNoOverlaps(page);
  });

  test("'Terug naar dichtstbijzijnde' closes the popover of the picked station", async ({
    page,
  }) => {
    await openAmsterdam(page);
    await activate(page, "0-20000-0-06248");
    const popover = page.getByTestId("station-popover");
    await expect(popover).toContainText("Wijdenes");

    await ensureWeatherDetailsVisible(page);
    await page.getByTestId("station-reset").click();
    await expect(page.getByTestId("measured-weather-card")).toContainText(
      "Amsterdam/Schiphol",
    );
    await expect(popover).toHaveCount(0);
  });

  test("zooming closes the popover", async ({ page }) => {
    await openAmsterdam(page);
    const schiphol = marker(page, "0-20000-0-06240");
    await expect(schiphol).toBeAttached({ timeout: 15_000 });
    await schiphol.focus();
    await page.keyboard.press("Enter");
    const popover = page.getByTestId("station-popover");
    await expect(popover).toBeVisible();

    await page.locator(".maplibregl-ctrl-zoom-in").click();
    await expect(popover).toHaveCount(0);
  });

  test("wind-only pill shows a readable 12 px arrow", async ({ page }) => {
    await openAmsterdam(page);
    const arrow = marker(page, "0-20000-0-06248").locator(".station-marker__arrow svg");
    await expect(arrow).toBeAttached({ timeout: 15_000 });
    const size = await arrow.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      // Rotation can enlarge the bounding box; the SVG itself is 12x12.
      return { width: element.clientWidth || rect.width, height: element.clientHeight || rect.height };
    });
    expect(size.width).toBeGreaterThanOrEqual(10);
    expect(size.height).toBeGreaterThanOrEqual(10);
  });
});
