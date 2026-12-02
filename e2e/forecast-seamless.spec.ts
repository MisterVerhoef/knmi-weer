import { expect, test } from "@playwright/test";

import {
  ensureWeatherDetailsVisible,
  mockForecast,
  openAmsterdamOnMap,
  visibleWeatherScope,
} from "./helpers/weather-mocks";

const SWITCH_LABEL = "Vanaf hier: ECMWF-model, grover dan de uren hierboven";

async function openForecast(page: import("@playwright/test").Page) {
  const longRangeHits: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/long-range")) {
      longRangeHits.push(request.url());
    }
  });
  await openAmsterdamOnMap(page);
  await ensureWeatherDetailsVisible(page);
  const scope = visibleWeatherScope(page);
  await expect(scope.getByTestId("forecast-48h")).toBeVisible();
  return { scope, longRangeHits };
}

test.describe("C3 doorlopende verwachting (knmi_seamless)", () => {
  test.describe.configure({ timeout: 60_000 });

  test("één lijst: uren, modelwissel en dagrijen, zonder /api/long-range", async ({
    page,
  }) => {
    const { scope, longRangeHits } = await openForecast(page);

    await expect(scope.getByTestId("forecast-48h-heading")).toHaveText("Verwachting");
    await expect(scope.getByTestId("forecast-long-range")).toHaveCount(0);
    await expect(scope.getByTestId("forecast-table")).toBeVisible();
    await expect(scope.getByTestId("forecast-model-switch")).toHaveText(SWITCH_LABEL);

    const firstDay = mockForecast.daily[0];
    expect(firstDay).toBeTruthy();
    const firstRow = scope.getByTestId(`forecast-day-row-${firstDay!.date}`);
    await firstRow.scrollIntoViewIfNeeded();
    await expect(firstRow).toBeVisible();
    await expect(firstRow).toContainText("Bft");
    await expect(firstRow).toContainText("mm");

    const lastDay = mockForecast.daily[mockForecast.daily.length - 1];
    await expect(scope.getByTestId(`forecast-day-row-${lastDay!.date}`)).toBeVisible();

    const source = scope.getByTestId("forecast-source");
    await source.scrollIntoViewIfNeeded();
    await expect(source).toHaveText("Open-Meteo · KNMI · ECMWF · ensemble");
    await expect(source.getByRole("link", { name: "Open-Meteo" })).toBeVisible();
    await expect(source.getByRole("link", { name: "KNMI" })).toBeVisible();
    await expect(source.getByRole("link", { name: "ECMWF" })).toBeVisible();
    await expect(source.getByRole("link", { name: "ensemble" })).toBeVisible();

    expect(longRangeHits, "geen losse /api/long-range-aanvraag").toEqual([]);
  });

  test("op 1280 en smal scherm blijft min/max op één regel en de windrichting volledig", async ({
    page,
  }, testInfo) => {
    const targetWidth = testInfo.project.name === "mobile-chrome" ? 375 : 1280;
    const targetHeight = testInfo.project.name === "mobile-chrome" ? 667 : 800;
    await page.setViewportSize({ width: targetWidth, height: targetHeight });

    const { scope } = await openForecast(page);
    const firstDay = mockForecast.daily[0];
    const row = scope.getByTestId(`forecast-day-row-${firstDay!.date}`);
    await row.scrollIntoViewIfNeeded();

    const wind = row.getByTestId("forecast-day-wind");
    await expect(wind).toBeVisible();
    await expect(wind).toHaveText(/Bft 4 ZW/);
    const windBox = await wind.evaluate((el) => ({
      text: (el.textContent ?? "").replace(/\s+/g, " ").trim(),
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    }));
    expect(windBox.text).toBe("Bft 4 ZW");
    expect(windBox.scrollWidth).toBeLessThanOrEqual(windBox.clientWidth + 1);

    const minmax = row.getByTestId("forecast-day-minmax");
    await expect(minmax).toBeVisible();
    const minmaxBox = await minmax.evaluate((el) => {
      const style = window.getComputedStyle(el);
      return {
        text: (el.textContent ?? "").replace(/\s+/g, " ").trim(),
        whiteSpace: style.whiteSpace,
        lineRects: el.getClientRects().length,
      };
    });
    expect(minmaxBox.text).toBe("3° / 8°");
    expect(minmaxBox.whiteSpace).toBe("nowrap");
    expect(minmaxBox.lineRects).toBe(1);

    for (const cls of ["forecast-day-date", "forecast-day-precip"]) {
      const cell = row.locator(`td.${cls}`);
      await expect(cell).toBeVisible();
      const cellBox = await cell.evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return {
          whiteSpace: window.getComputedStyle(el).whiteSpace,
          lineRects: range.getClientRects().length,
        };
      });
      expect(cellBox.whiteSpace).toBe("nowrap");
      expect(cellBox.lineRects).toBe(1);
    }
  });
});
