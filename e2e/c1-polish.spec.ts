import { expect, test, type Page } from "@playwright/test";

import {
  mockForecast,
  mockModelGridResponse,
  openAmsterdamOnMap,
  registerBaselineMocks,
  registerModelGridMock,
} from "./helpers/weather-mocks";

const map = (page: Page) => page.getByTestId("rain-radar-map");

async function expandRadarBarIfNeeded(page: Page) {
  const chrome = page.getByTestId("rain-radar-chrome");
  await expect(chrome).toBeVisible();
  if ((await chrome.getAttribute("data-collapsed")) === "true") {
    await page.getByTestId("rain-radar-bar-toggle").click();
    await expect(chrome).toHaveAttribute("data-collapsed", "false");
  }
}

test.describe("C1 polish", () => {
  test.describe.configure({ timeout: 60_000 });

  test("Atmosfeer staat bij een eerste bezoek uit", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await expect(page.getByTestId("atmosphere-toggle")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await expect(map(page)).toHaveAttribute("data-atmosphere", "off");
    await expect(page.locator(".deck-atmosphere-overlay")).toHaveCount(0);
  });

  test("wie Atmosfeer aanzet, houdt die aan na herladen", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await page.getByTestId("atmosphere-toggle").click();
    await expect(page.getByTestId("atmosphere-toggle")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByTestId("atmosphere-toggle")).toHaveAttribute(
      "aria-pressed",
      "true",
      { timeout: 15_000 },
    );
  });

  test("Windstil zonder pijl of richting bij 0 km/u", async ({ page }) => {
    await registerBaselineMocks(page);
    await page.route("**/api/weather?*", async (route) => {
      const body = structuredClone(mockForecast) as typeof mockForecast & {
        current: { windSpeed10m: number; windDirection10m: number };
      };
      body.current = { ...body.current, windSpeed10m: 0, windDirection10m: 180 };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    });
    await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
    await expect(map(page)).toHaveAttribute("data-radar-frame", "loaded", {
      timeout: 45_000,
    });
    const card = page.getByTestId("current-weather-card");
    // Desktop: side panel; mobile: expand the sheet if needed.
    if (!(await card.isVisible())) {
      const more = page.getByRole("button", { name: /Meer weer/i });
      if (await more.isVisible()) {
        await more.click();
      }
    }
    await expect(card).toContainText("Windstil");
    await expect(card).not.toContainText(/Bft 0/);
    await expect(card).not.toContainText(/· (N|NO|O|ZO|Z|ZW|W|NW)\b/);
  });

  test("modeluur op de bewolkingschip, radarbalk blijft zijn eigen tijd", async ({
    page,
  }) => {
    await openAmsterdamOnMap(page);
    await expandRadarBarIfNeeded(page);
    await page.getByTestId("clouds-toggle").click();
    await expect(page.getByTestId("clouds-toggle")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const isNarrow = (page.viewportSize()?.width ?? 1280) < 1024;
    if (isNarrow) {
      await expect(page.getByTestId("clouds-toggle")).toHaveAttribute(
        "aria-label",
        /Bewolking, model \d{2}:\d{2}/,
        { timeout: 15_000 },
      );
      await expect
        .poll(() => page.getByTestId("clouds-toggle-label").innerText())
        .toMatch(/^Bewolking$/);
    } else {
      await expect
        .poll(() => page.getByTestId("clouds-toggle-label").innerText(), {
          timeout: 15_000,
        })
        .toMatch(/^Bewolking model \d{2}:\d{2}$/);
    }
  });

  test("HARMONIE-modelgrid loopt mee met de tijdbalk", async ({ page }) => {
    const hourMs = 60 * 60 * 1000;
    const firstHour = Math.floor(Date.now() / hourMs) * hourMs;
    const times = [-2, -1, 0, 1, 2].map((i) =>
      new Date(firstHour + i * hourMs).toISOString(),
    );
    await registerBaselineMocks(page);
    await registerModelGridMock(page);
    await page.route("**/api/model-grid", async (route) => {
      const grid = mockModelGridResponse();
      const base = grid.points[0]!;
      const padded = grid.points.map((point) => ({
        ...point,
        values: [point.values[0]! - 2, point.values[0]! - 1, ...point.values],
        weatherCodes: point.weatherCodes
          ? [point.weatherCodes[0]!, point.weatherCodes[0]!, ...point.weatherCodes]
          : undefined,
        isDay: point.isDay
          ? [point.isDay[0]!, point.isDay[0]!, ...point.isDay]
          : undefined,
      }));
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ...grid, times, points: padded.length ? padded : [base] }),
      });
    });
    await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
    await expect(map(page)).toHaveAttribute("data-radar-frame", "loaded", {
      timeout: 45_000,
    });
    await expandRadarBarIfNeeded(page);
    await page.getByTestId("model-layer-toggle").click();
    await expect(page.getByTestId("model-layer-toggle")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const labelNow = page.getByTestId("model-layer-toggle-label");
    await expect.poll(() => labelNow.innerText()).toMatch(
      /^Verwachting \(model\) \d{2}:\d{2}$/,
    );
    const hourAtNow = (await labelNow.innerText()).replace(
      /^Verwachting \(model\) /,
      "",
    );
    const slider = page.getByTestId("rain-radar-slider");
    const clock = page.getByTestId("rain-radar-clock");
    const datetimeNow = await clock.getAttribute("datetime");
    expect(datetimeNow).toBeTruthy();
    await slider.fill("0");
    await expect(clock).not.toHaveAttribute("datetime", datetimeNow!);
    await expect
      .poll(async () => (await labelNow.innerText()).replace(/^Verwachting \(model\) /, ""), {
        timeout: 10_000,
      })
      .not.toBe(hourAtNow);
  });

  test("mini-legendablokje is geen streepje", async ({ page }) => {
    test.skip(
      (page.viewportSize()?.width ?? 1280) >= 1024,
      "Mini-legenda alleen in de mobiele balk",
    );
    await openAmsterdamOnMap(page);
    await expandRadarBarIfNeeded(page);
    const strip = page.getByTestId("rain-radar-legend-strip");
    await expect(strip).toBeVisible();
    const box = await strip.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(40);
    expect(box!.height).toBeGreaterThanOrEqual(6);
  });

  test("op 375 blijft de stip van Amsterdam zichtbaar met de legenda open", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-chrome", "Alleen 375");
    await openAmsterdamOnMap(page);
    await expandRadarBarIfNeeded(page);
    await page.getByTestId("rain-radar-legend-toggle").click();
    await expect(page.getByRole("button", { name: "Sluiten" })).toBeVisible();
    const marker = page.locator(".radar-marker-dot");
    await expect(marker).toBeVisible();
    const markerBox = await marker.boundingBox();
    const chromeBox = await page.getByTestId("rain-radar-chrome").boundingBox();
    const sheetBox = await page.getByTestId("weather-bottom-sheet").boundingBox();
    expect(markerBox).not.toBeNull();
    expect(chromeBox).not.toBeNull();
    const midY = markerBox!.y + markerBox!.height / 2;
    expect(midY).toBeLessThan(chromeBox!.y - 2);
    if (sheetBox) {
      expect(midY).toBeLessThan(sheetBox.y - 2);
    }
  });

  test("skiplink is als eerste bereikbaar en springt naar de kaart", async ({
    page,
  }) => {
    await openAmsterdamOnMap(page);
    await page.keyboard.press("Tab");
    const skip = page.locator(".map-first-skip-link");
    await expect(skip).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(map(page)).toBeFocused();
  });
});
