import { expect, test, type Page } from "@playwright/test";

import {
  ensureWeatherDetailsVisible,
  registerBaselineMocks,
  registerAirMock,
  visibleWeatherScope,
  type AirMockVariant,
} from "./helpers/weather-mocks";

const AMSTERDAM_URL = "/?lat=52.37&lon=4.9&naam=Amsterdam";

async function openWithAir(page: Page, variant: AirMockVariant) {
  await registerBaselineMocks(page);
  await registerAirMock(page, variant);
  await page.goto(AMSTERDAM_URL);
  await ensureWeatherDetailsVisible(page);
  return visibleWeatherScope(page).getByTestId("air-quality-card");
}

async function noHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe("D4: lucht en pollen", () => {
  test("toont model en meting, duidelijk onderscheiden, met bronvermelding", async ({ page }) => {
    const card = await openWithAir(page, "ok");
    await card.scrollIntoViewIfNeeded();
    await expect(card.getByRole("heading", { name: "Lucht", level: 2 })).toBeVisible();

    const model = card.getByTestId("air-model");
    await expect(model).toContainText("Model (CAMS), geen meting");
    await expect(card.getByTestId("air-eaqi")).toContainText("Matig");
    await expect(card.getByTestId("air-model-values")).toContainText("PM2,5");
    await expect(card.getByTestId("air-model-values")).toContainText("12,4");
    await expect(card.getByTestId("air-model-values")).toContainText("NO₂");

    const measured = card.getByTestId("air-measured");
    await expect(measured).toContainText("Gemeten · Amsterdam-Stadhouderskade");
    await expect(measured).toContainText("Meting Luchtmeetnet");
    await expect(card.getByTestId("air-measured-subtitle")).toContainText(/^1 km · gemeten \d{2}:\d{2}$/);
    await expect(card.getByTestId("air-measured-values")).toContainText("24,5");

    // Buiten het seizoen: geen pollenregel en geen valse alarmen.
    await expect(card.getByTestId("air-pollen")).toHaveCount(0);

    await expect(card.getByTestId("air-attribution")).toContainText("Open-Meteo");
    await expect(card.getByTestId("air-attribution")).toContainText("CAMS");
    await expect(card.getByTestId("air-attribution")).toContainText("RIVM/Luchtmeetnet");
    const credit = visibleWeatherScope(page).getByTestId("air-credit");
    await expect(credit).toContainText("Open-Meteo");
    await expect(credit).toContainText("CAMS");
    await expect(credit).toContainText("RIVM/Luchtmeetnet");
    await noHorizontalOverflow(page);
  });

  test("dichtstbijzijnde station ver weg: afstand gemarkeerd, model en meting blijven zichtbaar", async ({ page }) => {
    const card = await openWithAir(page, "far-station");
    await card.scrollIntoViewIfNeeded();
    const measured = card.getByTestId("air-measured");
    await expect(measured).toContainText("Gemeten · Breukelen-A2");
    await expect(card.getByTestId("air-measured-subtitle")).toContainText(
      /^dichtstbijzijnde station op 18 km · gemeten \d{2}:\d{2}$/,
    );
    await expect(card.getByTestId("air-eaqi")).toContainText("Matig");
    await expect(card.getByTestId("air-model-values")).toContainText("12,4");
    await expect(card.getByTestId("air-measured-values")).toContainText("24,5");
  });

  test("pollen verschijnt alleen in het seizoen", async ({ page }) => {
    const card = await openWithAir(page, "pollen");
    await card.scrollIntoViewIfNeeded();
    const pollen = card.getByTestId("air-pollen");
    await expect(pollen).toContainText("Els laag");
    await expect(pollen).toContainText("Berk hoog");
    await expect(pollen).toContainText("Gras matig");
  });

  test("verouderde meting wordt als verouderd getoond", async ({ page }) => {
    const card = await openWithAir(page, "stale");
    await card.scrollIntoViewIfNeeded();
    await expect(card.getByTestId("air-measured-subtitle")).toContainText(/verouderd \(\d+ uur geleden\)/);
    await expect(card.getByTestId("air-eaqi")).toBeVisible();
  });

  test("geen meetstation in de buurt: model blijft, rustige melding", async ({ page }) => {
    const card = await openWithAir(page, "no-station");
    await card.scrollIntoViewIfNeeded();
    await expect(card.getByTestId("air-eaqi")).toBeVisible();
    await expect(card.getByTestId("air-measured")).toHaveCount(0);
    await expect(card.getByTestId("air-measured-missing")).toContainText(
      "Geen meetstation van Luchtmeetnet in de buurt",
    );
  });

  test("model uit de lucht: metingen blijven zichtbaar", async ({ page }) => {
    const card = await openWithAir(page, "model-down");
    await card.scrollIntoViewIfNeeded();
    await expect(card.getByTestId("air-model-unavailable")).toBeVisible();
    await expect(card.getByTestId("air-measured")).toBeVisible();
  });

  test("metingen uit de lucht: model blijft zichtbaar", async ({ page }) => {
    const card = await openWithAir(page, "measured-down");
    await card.scrollIntoViewIfNeeded();
    await expect(card.getByTestId("air-eaqi")).toBeVisible();
    await expect(card.getByTestId("air-measured-missing")).toContainText("niet beschikbaar");
  });

  for (const variant of ["all-down", "http-error"] as const) {
    test(`alles stuk (${variant}): nette melding, geen leeg of kapot paneel`, async ({ page }) => {
      const card = await openWithAir(page, variant);
      await card.scrollIntoViewIfNeeded();
      await expect(card.getByTestId("air-unavailable")).toHaveText(
        "Luchtkwaliteit is nu niet beschikbaar.",
      );
      await expect(card.getByTestId("air-eaqi")).toHaveCount(0);
      await expect(card.getByTestId("air-attribution")).toBeVisible();
      await expect(visibleWeatherScope(page).getByTestId("forecast-48h")).toHaveCount(1);
      await noHorizontalOverflow(page);
    });
  }

  test("de kaart start zonder extra luchtlaag", async ({ page }) => {
    await registerBaselineMocks(page);
    await page.goto(AMSTERDAM_URL);
    await expect(page.getByTestId("rain-radar-map")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/luchtlaag|pollenlaag/i)).toHaveCount(0);
  });

  test("het paneel haalt lucht alleen via de eigen server-route op", async ({ page }) => {
    const external: string[] = [];
    page.on("request", (req) => {
      const url = req.url();
      if (/open-meteo\.com|luchtmeetnet\.nl/.test(url)) external.push(url);
    });
    const card = await openWithAir(page, "ok");
    await expect(card.getByTestId("air-model")).toBeVisible();
    expect(external).toEqual([]);
  });
});
