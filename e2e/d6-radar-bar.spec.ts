import { expect, test, type Page, type ViewportSize } from "@playwright/test";

import { registerRainFrameMocks } from "./helpers/rain-mocks";
import { registerBaselineMocks } from "./helpers/weather-mocks";

/**
 * D6-02: ingeklapte mini-radarbalk — klok en kop mogen niet afkappen of over
 * elkaar heen lopen, en de balk blijft ≤ 76px hoog.
 */

const HEADLINES = [
  "Geen regen verwacht",
  "Het blijft voorlopig regenen",
  "Regen stopt over ongeveer 2 uur",
  "Regen verwacht over ongeveer 45 min",
];
const CLOCK_TEXT = "08:05 · 103 min geleden";

const VIEWPORTS: ViewportSize[] = [
  { width: 375, height: 667 },
  { width: 375, height: 812 },
  { width: 390, height: 844 },
];

// Realistische eerste bezoek: niets opgeslagen → de radarbalk start ingeklapt.
test.use({ storageState: { cookies: [], origins: [] } });

/**
 * Zet de teksten en meet in één evaluate: de mini-balk rendert elke 30 s
 * opnieuw (klok-tick), dus tekst zetten en meten mag niet in aparte stappen.
 * De vier headlines komen uit echte pin-regenstates die we hier niet per stuk
 * kunnen opwekken, daarom overschrijven we bewust de textContent van de
 * twee elementen vóór het meten.
 */
async function setTextsAndMeasure(page: Page, headline: string) {
  return page.evaluate(
    ({ headlineText, clockText }) => {
      const clock = document.querySelector<HTMLElement>(
        '[data-testid="rain-radar-mini-clock"]',
      )!;
      const clockLabel = clock.querySelector<HTMLElement>('span[aria-hidden="true"]')!;
      const heading = document.querySelector<HTMLElement>(
        '[data-testid="rain-radar-mini-headline"]',
      )!;
      const chrome = document.querySelector<HTMLElement>('[data-testid="rain-radar-chrome"]')!;
      clockLabel.textContent = clockText;
      heading.textContent = headlineText;

      const clockRect = clock.getBoundingClientRect();
      const headingRect = heading.getBoundingClientRect();
      const overlaps =
        clockRect.left < headingRect.right &&
        headingRect.left < clockRect.right &&
        clockRect.top < headingRect.bottom &&
        headingRect.top < clockRect.bottom;
      return {
        clockFits: clock.scrollWidth <= clock.clientWidth,
        headingFits: heading.scrollWidth <= heading.clientWidth,
        overlaps,
        chromeHeight: chrome.getBoundingClientRect().height,
      };
    },
    { headlineText: headline, clockText: CLOCK_TEXT },
  );
}

/**
 * D6-03/D6-03b: uitgeklapte radarbalk mag op korte schermen de zoom/3D-bediening
 * van de kaart (top-rechts) niet overlappen — in droge en in regenstaat, met de
 * legenda dicht én open. De kier op de 3D-knop moet 8–20px zijn (target 8–16px).
 */
const SHORT_VIEWPORTS: ViewportSize[] = [
  { width: 375, height: 667 },
  { width: 360, height: 640 },
];

// Expliciet uitgeklapt starten (de standaard storageState uit
// playwright.config.ts doet dat ook, maar mobile-collapse-tests resetten
// 'm, dus zet dit hier nogmaals hard neer).
const EXPANDED_STORAGE_STATE = {
  cookies: [],
  origins: [
    {
      origin: "http://127.0.0.1:3100",
      localStorage: [{ name: "knmi-weer:radar-bar-collapsed", value: "0" }],
    },
  ],
};

/** Zorg dat de balk uitgeklapt is: klik de toggle als hij toch ingeklapt is. */
async function ensureBarExpanded(page: Page) {
  const chrome = page.getByTestId("rain-radar-chrome");
  await expect(chrome).toBeVisible({ timeout: 30_000 });
  if ((await chrome.getAttribute("data-collapsed")) === "true") {
    await page.getByTestId("rain-radar-bar-toggle").click();
  }
  await expect(chrome).toHaveAttribute("data-collapsed", "false", { timeout: 15_000 });
}

/** Meet de ruimte tussen de bovenkant van de radarbalk en de kaartbediening. */
async function measureControlGaps(page: Page) {
  return page.evaluate(() => {
    const rect = (selector: string) =>
      document.querySelector<HTMLElement>(selector)!.getBoundingClientRect();
    const chromeTop = rect('[data-testid="rain-radar-chrome"]').top;
    const buttonBottom = (selector: string) => rect(selector).bottom;
    return {
      gap3d: chromeTop - buttonBottom('[data-testid="map-3d-toggle"]'),
      gapZoomIn: chromeTop - buttonBottom(".maplibregl-ctrl-zoom-in"),
      gapZoomOut: chromeTop - buttonBottom(".maplibregl-ctrl-zoom-out"),
    };
  });
}

for (const viewport of SHORT_VIEWPORTS) {
  test.describe(`D6-03 kort scherm ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, storageState: EXPANDED_STORAGE_STATE });

    for (const rain of [false, true]) {
      for (const legendOpen of [false, true]) {
        test(`balk staat los van zoom/3D-bediening (${rain ? "regen" : "droog"}, legenda ${legendOpen ? "open" : "dicht"})`, async ({
          page,
        }, testInfo) => {
          test.skip(testInfo.project.name !== "mobile-chrome", "Alleen op mobiel project");
          await registerBaselineMocks(page);
          if (rain) {
            await registerRainFrameMocks(page);
          }
          await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
          await ensureBarExpanded(page);
          await expect(page.getByTestId("rain-radar-map")).toHaveAttribute(
            "data-radar-frame",
            "loaded",
            { timeout: 45_000 },
          );
          await expect(page.getByTestId("rain-radar-legend")).toBeVisible({
            timeout: 45_000,
          });
          if (rain) {
            // Wacht tot de pin-regen gesampled is en de mm/u-schaal toont.
            await expect(page.locator(".rain-radar-scale-row")).toBeVisible({
              timeout: 45_000,
            });
          }
          if (legendOpen) {
            if (!rain) {
              // Droog zonder lagen is er geen «Legenda»-knop: zet de
              // atmosfeerlaag aan zodat de legenda te openen is.
              await page.getByTestId("atmosphere-toggle").click();
              await expect(page.getByTestId("atmosphere-toggle")).toHaveAttribute(
                "aria-pressed",
                "true",
                { timeout: 15_000 },
              );
            }
            await page.getByTestId("rain-radar-legend-toggle").click();
            await expect(
              page.locator('[data-testid="rain-radar-legend"] button[aria-expanded="true"]'),
            ).toBeVisible({ timeout: 15_000 });
            // De open legenda toont een «Sluiten»-knop.
            await expect(page.getByRole("button", { name: "Sluiten" })).toBeVisible({
              timeout: 15_000,
            });
          }

          const gaps = await measureControlGaps(page);
          const state = `${rain ? "regen" : "droog"}, legenda ${legendOpen ? "open" : "dicht"}`;
          // D6-03b: de kier op de laagste bediening (3D-knop) is exact:
          // minstens 8px vrij, en hooguit 20px (target 8–16px).
          expect(gaps.gap3d, `3D-knop overlapt de balk (${state})`).toBeGreaterThanOrEqual(8);
          expect(gaps.gap3d, `3D-knop staat te ver boven de balk (${state})`).toBeLessThanOrEqual(20);
          expect(gaps.gapZoomIn, `zoom-in overlapt de balk (${state})`).toBeGreaterThanOrEqual(0);
          expect(gaps.gapZoomOut, `zoom-out overlapt de balk (${state})`).toBeGreaterThanOrEqual(0);
        });
      }
    }
  });
}

/**
 * D6-03c: op korte schermen scrollt de uitgeklapte radarbalk intern
 * (max-height + overflow-y). Als de legenda open klapt, moet de balk zelf
 * scrollen zodat het legendapaneel («Legenda»-kop + kleurbalk) binnen het
 * zichtbare deel van de balk valt; de kier op de 3D-knop blijft >= 8px.
 */
for (const viewport of SHORT_VIEWPORTS) {
  test.describe(`D6-03c kort scherm ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, storageState: EXPANDED_STORAGE_STATE });

    test("open legenda is volledig zichtbaar binnen de scrollende radarbalk (regen)", async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== "mobile-chrome", "Alleen op mobiel project");
      await registerBaselineMocks(page);
      await registerRainFrameMocks(page);
      await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
      await ensureBarExpanded(page);
      await expect(page.getByTestId("rain-radar-map")).toHaveAttribute(
        "data-radar-frame",
        "loaded",
        { timeout: 45_000 },
      );
      // Wacht tot de pin-regen gesampled is en de mm/u-schaal toont.
      await expect(page.locator(".rain-radar-scale-row")).toBeVisible({
        timeout: 45_000,
      });

      await page.getByTestId("rain-radar-legend-toggle").click();
      await expect(
        page.locator('[data-testid="rain-radar-legend"] button[aria-expanded="true"]'),
      ).toBeVisible({ timeout: 15_000 });

      const m = await page.evaluate(() => {
        const chrome = document.querySelector<HTMLElement>(
          '[data-testid="rain-radar-chrome"]',
        )!;
        const legend = chrome.querySelector<HTMLElement>('[data-testid="rain-radar-legend"]')!;
        const heading = [...legend.querySelectorAll("span")].find(
          (span) => span.textContent === "Legenda",
        )!;
        // De kleurbalk van de open legenda (regen, compact). De desktop-
        // variant zit in een `hidden lg:contents`-wrapper (rect 0x0 op mobiel),
        // dus pak de zichtbare balk.
        const bar = [...legend.querySelectorAll<HTMLElement>('div[role="img"]')].find(
          (el) => el.getBoundingClientRect().height > 0,
        )!;
        const chromeRect = chrome.getBoundingClientRect();
        const within = (el: HTMLElement) => {
          const rect = el.getBoundingClientRect();
          return (
            rect.top >= chromeRect.top &&
            rect.bottom <= chromeRect.bottom &&
            rect.left >= chromeRect.left &&
            rect.right <= chromeRect.right
          );
        };
        const button3dBottom = document
          .querySelector<HTMLElement>('[data-testid="map-3d-toggle"]')!
          .getBoundingClientRect().bottom;
        return {
          cardScrolls: chrome.scrollHeight > chrome.clientHeight,
          headingWithin: within(heading),
          barWithin: within(bar),
          gap3d: chromeRect.top - button3dBottom,
        };
      });
      // Het scenario uit de bug: de balk scrollt intern.
      expect(m.cardScrolls, "radarbalk scrollt niet intern op dit scherm").toBe(true);
      expect(m.headingWithin, "«Legenda»-kop valt buiten de zichtbare balk").toBe(true);
      expect(m.barWithin, "legendakleurbalk valt buiten de zichtbare balk").toBe(true);
      expect(m.gap3d, "3D-knop overlapt de balk").toBeGreaterThanOrEqual(8);

      // Sluiten herstelt de scroll naar boven.
      await page.getByRole("button", { name: "Sluiten" }).click();
      await expect(
        page.locator('[data-testid="rain-radar-legend"] button[aria-expanded="true"]'),
      ).toHaveCount(0, { timeout: 15_000 });
      const scrollTop = await page.evaluate(
        () =>
          document.querySelector<HTMLElement>('[data-testid="rain-radar-chrome"]')!.scrollTop,
      );
      expect(scrollTop, "scroll niet hersteld naar boven na sluiten").toBe(0);
    });
  });
}

/**
 * D6-04: lege peek-stand (geen plaats gekozen) — de alinea «Zoek een plaats… »
 * mag niet onder de zwevende «Meer weer»-knop lopen: 0px overlap tussen de
 * tekst-rect van de alinea en de knop-rect, in donker en licht thema.
 */
const PEEK_VIEWPORTS: ViewportSize[] = [
  { width: 375, height: 667 },
  { width: 390, height: 844 },
];
const THEMES = ["dark", "light"] as const;
const THEME_KEY = "knmi-weer:theme";

for (const viewport of PEEK_VIEWPORTS) {
  test.describe(`D6-04 lege peek ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    for (const theme of THEMES) {
      test(`tekst overlapt «Meer weer» niet (${theme})`, async ({
        page,
      }, testInfo) => {
        test.skip(testInfo.project.name !== "mobile-chrome", "Alleen op mobiel project");
        await page.addInitScript(
          ([key, value]) => localStorage.setItem(key, value),
          [THEME_KEY, theme],
        );
        await registerBaselineMocks(page);
        // Eerste bezoek: geen ?lat/?lon en geen favorieten → lege peek-stand.
        await page.goto("/");

        const prompt = page.getByTestId("weather-prompt");
        await expect(prompt).toBeVisible({ timeout: 30_000 });
        await expect(page.getByTestId("weather-sheet-expand")).toBeVisible();

        // Meet de tekst-rect van de alinea (Range), niet de rand incl. padding.
        const overlapPx2 = await page.evaluate(() => {
          const promptEl = document.querySelector<HTMLElement>(
            '[data-testid="weather-prompt"]',
          )!;
          const range = document.createRange();
          range.selectNodeContents(promptEl);
          const textRect = range.getBoundingClientRect();
          const btnRect = document
            .querySelector<HTMLElement>('[data-testid="weather-sheet-expand"]')!
            .getBoundingClientRect();
          const width =
            Math.min(textRect.right, btnRect.right) -
            Math.max(textRect.left, btnRect.left);
          const height =
            Math.min(textRect.bottom, btnRect.bottom) -
            Math.max(textRect.top, btnRect.top);
          return width > 0 && height > 0 ? width * height : 0;
        });
        expect(
          overlapPx2,
          `tekst «Zoek een plaats…» loopt ${overlapPx2}px² onder de «Meer weer»-knop (${theme})`,
        ).toBe(0);
      });
    }
  });
}

for (const viewport of VIEWPORTS) {
  test.describe(`viewport ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    test("klok en kop passen zonder afkappen in de ingeklapte mini-balk", async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== "mobile-chrome", "Alleen op mobiel project");
      await registerBaselineMocks(page);
      // Regenframe over de pin → de mini-balk krijgt een regen-headline.
      await registerRainFrameMocks(page);
      await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");

      const chrome = page.getByTestId("rain-radar-chrome");
      await expect(chrome).toHaveAttribute("data-collapsed", "true", { timeout: 30_000 });
      await expect(page.getByTestId("rain-radar-map")).toHaveAttribute(
        "data-radar-frame",
        "loaded",
        { timeout: 45_000 },
      );
      // Wacht tot de pin-regen gesampled is en de headline rendert.
      await expect(page.getByTestId("rain-radar-mini-headline")).toBeVisible({
        timeout: 45_000,
      });

      // De 44px-tap targets van play en uitklappen blijven staan.
      for (const id of ["rain-radar-mini-play", "rain-radar-bar-toggle"]) {
        const box = await page.getByTestId(id).boundingBox();
        expect(box, id).not.toBeNull();
        expect(Math.round(box!.width)).toBeGreaterThanOrEqual(44);
        expect(Math.round(box!.height)).toBeGreaterThanOrEqual(44);
      }

      for (const headline of HEADLINES) {
        const m = await setTextsAndMeasure(page, headline);
        expect(m.clockFits, `klok afgekapt bij «${headline}»`).toBe(true);
        expect(m.headingFits, `kop afgekapt bij «${headline}»`).toBe(true);
        expect(m.overlaps, `klok en kop overlappen bij «${headline}»`).toBe(false);
        expect(m.chromeHeight, `balk te hoog bij «${headline}»`).toBeLessThanOrEqual(76);
      }
    });
  });
}
