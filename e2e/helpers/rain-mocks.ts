import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { Page } from "@playwright/test";

/** 256×256 effen KNMI-blauw regenframe (bucket 2–5 mm/u) voor de pin-regen. */
export const rainFramePng = readFileSync(
  join(process.cwd(), "e2e/fixtures/radar-rain-frame.png"),
);

/**
 * Serveert het regenframe voor alle radarframe-routes (waarneming + nu + de
 * verwachting), zodat de pin-regen «regen» rapporteert en de mini-balk een
 * regen-headline toont. Registreer ná registerBaselineMocks /
 * registerRadarForecastMocks (latere routes winnen).
 */
export async function registerRainFrameMocks(page: Page) {
  await Promise.all([
    page.route("**/api/radar/frame?*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "image/png",
        body: rainFramePng,
      });
    }),
    page.route("**/api/radar/forecast/frame?*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "image/png",
        body: rainFramePng,
      });
    }),
  ]);
}
