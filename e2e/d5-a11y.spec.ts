import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import {
  ensureWeatherDetailsVisible,
  registerBaselineMocks,
} from "./helpers/weather-mocks";

const URL = "/?lat=52.37&lon=4.9&naam=Amsterdam";

async function open(page: Page, scheme: "light" | "dark", width: number) {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width, height: width === 375 ? 812 : 800 });
  await registerBaselineMocks(page);
  await page.goto(URL);
  await ensureWeatherDetailsVisible(page);
  await page.locator('[data-testid="air-quality-card"]:visible').first().waitFor();
  await page.getByTestId("air-eaqi").first().waitFor();
}

async function violations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    // The basemap canvas and map attribution are third-party rendering.
    .exclude(".maplibregl-canvas-container")
    .analyze();
  return results.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    nodes: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
  }));
}

for (const scheme of ["light", "dark"] as const) {
  for (const width of [375, 1280]) {
    test(`axe: geen WCAG A/AA-schendingen (${width}px, ${scheme})`, async ({ page }, info) => {
      test.skip(
        (width === 375) !== (info.project.name === "mobile-chrome"),
        "viewport hoort bij één project",
      );
      await open(page, scheme, width);
      expect(await violations(page)).toEqual([]);
    });
  }
}
