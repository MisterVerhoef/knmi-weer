import { expect, test } from "@playwright/test";

import {
  ensureWeatherDetailsVisible,
  mockForecast,
  mockForecastWithoutEnsemble,
  openAmsterdamOnMap,
  visibleWeatherScope,
} from "./helpers/weather-mocks";

const SPREAD_LABEL =
  "De grijze spreiding laat zien hoe warmer, kouder, natter of droger het ook kan worden. Die komt uit tientallen varianten van het grovere model.";

async function openForecast(
  page: import("@playwright/test").Page,
  forecast: unknown = mockForecast,
) {
  const ensembleClientHits: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("ensemble-api.open-meteo.com")) {
      ensembleClientHits.push(request.url());
    }
  });
  await openAmsterdamOnMap(page, { forecast });
  await ensureWeatherDetailsVisible(page);
  const scope = visibleWeatherScope(page);
  await expect(scope.getByTestId("forecast-48h")).toBeVisible();
  return { scope, ensembleClientHits };
}

test.describe("C4 ensemble-spreiding", () => {
  test.describe.configure({ timeout: 60_000 });

  test("dagrijen tonen een rustige spreiding, bronregel en geen client-calls naar Open-Meteo", async ({
    page,
  }) => {
    const { scope, ensembleClientHits } = await openForecast(page);

    const label = scope.getByTestId("forecast-ensemble-label");
    await label.scrollIntoViewIfNeeded();
    await expect(label).toHaveText(SPREAD_LABEL);

    const firstDay = mockForecast.daily[0];
    expect(firstDay).toBeTruthy();
    const firstSpread = mockForecast.ensemble.days[0];
    expect(firstSpread).toBeTruthy();

    const dayRow = scope.getByTestId(`forecast-day-row-${firstDay!.date}`);
    await dayRow.scrollIntoViewIfNeeded();
    await expect(dayRow).toBeVisible();

    const spread = scope.getByTestId(`forecast-day-spread-${firstDay!.date}`);
    await expect(spread).toBeVisible();
    const spreadText = scope.getByTestId(`forecast-day-spread-text-${firstDay!.date}`);
    await expect(spreadText).toContainText("regen");
    await expect(spreadText).toContainText("%");
    await expect(spreadText).toContainText("mm");

    const source = scope.getByTestId("forecast-source");
    await source.scrollIntoViewIfNeeded();
    await expect(source).toHaveText("Open-Meteo · KNMI · ECMWF · ensemble");
    await expect(source.getByRole("link", { name: "ensemble" })).toBeVisible();

    expect(ensembleClientHits, "geen client-calls naar de Ensemble API").toEqual([]);
  });

  test("de spreiding dekt de getoonde neerslag, ook als het ensemble lager uitkomt", async ({
    page,
  }) => {
    const { scope } = await openForecast(page);
    const wettest = mockForecast.daily.find((day) => day.precipitationSum === 4.8);
    expect(wettest).toBeTruthy();
    const rawSpread = mockForecast.ensemble.days.find((day) => day.date === wettest!.date);
    expect(rawSpread?.precipitationHigh).toBeLessThan(4.8);

    const spreadText = scope.getByTestId(`forecast-day-spread-text-${wettest!.date}`);
    await spreadText.scrollIntoViewIfNeeded();
    await expect(spreadText).toContainText("4,8 mm");
    await expect(scope.getByTestId(`forecast-day-row-${wettest!.date}`)).toContainText("4,8 mm");
  });

  test("op 1280 en 375 blijft de spreiding op één regel, net als min/max en de windrichting", async ({
    page,
  }, testInfo) => {
    const targetWidth = testInfo.project.name === "mobile-chrome" ? 375 : 1280;
    const targetHeight = testInfo.project.name === "mobile-chrome" ? 667 : 800;
    await page.setViewportSize({ width: targetWidth, height: targetHeight });

    const { scope } = await openForecast(page);
    const firstDay = mockForecast.daily[0];
    const row = scope.getByTestId(`forecast-day-row-${firstDay!.date}`);
    await row.scrollIntoViewIfNeeded();

    const minmax = row.getByTestId("forecast-day-minmax");
    const minmaxBox = await minmax.evaluate((el) => ({
      text: (el.textContent ?? "").replace(/\s+/g, " ").trim(),
      whiteSpace: window.getComputedStyle(el).whiteSpace,
      lineRects: el.getClientRects().length,
    }));
    expect(minmaxBox.text).toBe("3° / 8°");
    expect(minmaxBox.whiteSpace).toBe("nowrap");
    expect(minmaxBox.lineRects).toBe(1);

    const wind = row.getByTestId("forecast-day-wind");
    await expect(wind).toHaveText(/Bft 4 ZW/);
    const windBox = await wind.evaluate((el) => ({
      text: (el.textContent ?? "").replace(/\s+/g, " ").trim(),
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    }));
    expect(windBox.text).toBe("Bft 4 ZW");
    expect(windBox.scrollWidth).toBeLessThanOrEqual(windBox.clientWidth + 1);

    const spreadText = scope.getByTestId(`forecast-day-spread-text-${firstDay!.date}`);
    await spreadText.scrollIntoViewIfNeeded();
    const spreadBox = await spreadText.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return {
        text: (el.textContent ?? "").replace(/\s+/g, " ").trim(),
        whiteSpace: window.getComputedStyle(el).whiteSpace,
        lineRects: range.getClientRects().length,
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      };
    });
    expect(spreadBox.whiteSpace).toBe("nowrap");
    expect(spreadBox.lineRects).toBe(1);
    expect(spreadBox.scrollWidth).toBeLessThanOrEqual(spreadBox.clientWidth + 1);
    expect(spreadBox.text).toMatch(/^-?\d+ tot -?\d+° · regen \d+ % · /);
  });

  test("zonder ensemble blijft de verwachting staan, zonder rode banner of spreiding", async ({
    page,
  }) => {
    const { scope, ensembleClientHits } = await openForecast(
      page,
      mockForecastWithoutEnsemble,
    );

    await expect(scope.getByTestId("forecast-48h")).toBeVisible();
    await expect(scope.getByTestId("forecast-model-switch")).toBeVisible();
    await expect(scope.getByTestId("forecast-ensemble-label")).toHaveCount(0);

    const firstDay = mockForecast.daily[0];
    await expect(scope.getByTestId(`forecast-day-row-${firstDay!.date}`)).toBeVisible();
    await expect(scope.getByTestId(`forecast-day-spread-${firstDay!.date}`)).toHaveCount(0);

    await expect(scope.getByRole("alert")).toHaveCount(0);
    await expect(scope.getByText(/tijdelijk niet beschikbaar/i)).toHaveCount(0);
    await expect(scope.getByText(/er ging iets mis/i)).toHaveCount(0);

    expect(ensembleClientHits).toEqual([]);
  });
});
