import { expect, test, type Page } from "@playwright/test";

import { registerRainFrameMocks } from "./helpers/rain-mocks";
import { registerBaselineMocks } from "./helpers/weather-mocks";

/**
 * D6 eigen vondst: het openen/sluiten van de legenda maakt de radarkaart
 * hoger, waardoor de bottom-padding van de kaartfit groeit. Dat mag de kaart
 * niet opnieuw fitten/zoomen (centrum en zoom blijven gelijk). Alleen als de
 * locatiestip anders onder de hogere radarkaart zou vallen, mag de kaart
 * verticaal net genoeg pannen (zonder zoom) om de stip zichtbaar te houden.
 */

const map = (page: Page) => page.getByTestId("rain-radar-map");

/** Zorg dat de radarbalk uitgeklapt is: klik de toggle als hij toch ingeklapt is. */
async function ensureBarExpanded(page: Page) {
  const chrome = page.getByTestId("rain-radar-chrome");
  await expect(chrome).toBeVisible({ timeout: 30_000 });
  if ((await chrome.getAttribute("data-collapsed")) === "true") {
    await page.getByTestId("rain-radar-bar-toggle").click();
  }
  await expect(chrome).toHaveAttribute("data-collapsed", "false", { timeout: 15_000 });
}

async function readView(page: Page) {
  const element = map(page);
  const [lat, lng, zoom] = await Promise.all([
    element.getAttribute("data-map-center-lat"),
    element.getAttribute("data-map-center-lng"),
    element.getAttribute("data-map-zoom"),
  ]);
  return { lat, lng, zoom };
}

/** Bottom of the marker dot vs. top of the radar card (stip moet erboven staan). */
async function markerClearOfChrome(page: Page): Promise<boolean> {
  const markerBox = await page.locator(".radar-marker-dot").boundingBox();
  const chromeBox = await page.getByTestId("rain-radar-chrome").boundingBox();
  if (!markerBox || !chromeBox) {
    return false;
  }
  return markerBox.y + markerBox.height <= chromeBox.y;
}

test.describe("D6 legenda-refit", () => {
  test.describe.configure({ timeout: 90_000 });

  test("legenda open/dicht fit de kaart niet opnieuw (390x844, regen)", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-chrome", "Alleen mobiel project (390x844)");
    await registerBaselineMocks(page);
    await registerRainFrameMocks(page);
    await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
    await ensureBarExpanded(page);
    await expect(map(page)).toHaveAttribute("data-radar-frame", "loaded", {
      timeout: 45_000,
    });
    // Wacht tot de pin-regen is gesampled en de mm/u-schaal («Legenda»-knop) er is.
    await expect(page.locator(".rain-radar-scale-row")).toBeVisible({
      timeout: 45_000,
    });
    await expect
      .poll(
        async () => {
          const value = await map(page).getAttribute("data-map-zoom");
          if (!value) {
            return null;
          }
          return Number(value) >= 8 ? value : null;
        },
        { timeout: 15_000 },
      )
      .toBeTruthy();
    // Laat de initiële fit en eventuele start-correcties settle.
    await page.waitForTimeout(600);

    const before = await readView(page);
    expect(before.lat).not.toBeNull();
    expect(before.lng).not.toBeNull();
    expect(before.zoom).not.toBeNull();
    await expect(page.locator(".radar-marker-dot")).toBeVisible();
    const markerClearBefore = await markerClearOfChrome(page);

    // Legenda openen: de radarkaart wordt hoger.
    await page.getByTestId("rain-radar-legend-toggle").click();
    await expect(page.getByRole("button", { name: "Sluiten" })).toBeVisible({
      timeout: 15_000,
    });
    // Een eventuele pan (easeTo 400ms) moet klaar zijn voor we meten.
    await page.waitForTimeout(800);

    const afterOpen = await readView(page);
    // Zoomen mag nooit door de legenda-wijziging.
    expect(afterOpen.zoom).toBe(before.zoom);
    if (markerClearBefore) {
      // De stip was al zichtbaar: het centrum mag niet verschuiven, tenzij de
      // stip anders onder de hogere radarkaart zou vallen (dan is een
      // verticale pan toegestaan — de stip moet dan boven de kaart staan).
      if (afterOpen.lat !== before.lat || afterOpen.lng !== before.lng) {
        expect(await markerClearOfChrome(page)).toBe(true);
      }
    }
    // De stip staat hoe dan ook boven de radarkaart.
    expect(await markerClearOfChrome(page)).toBe(true);

    // Legenda sluiten: idem, de kaart mag niet bewegen.
    await page.getByRole("button", { name: "Sluiten" }).click();
    await expect(page.getByTestId("rain-radar-legend-toggle")).toBeVisible({
      timeout: 15_000,
    });
    await page.waitForTimeout(800);

    const afterClose = await readView(page);
    expect(afterClose.zoom).toBe(before.zoom);
    expect(afterClose.lat).toBe(afterOpen.lat);
    expect(afterClose.lng).toBe(afterOpen.lng);
  });
});
