import { expect, test, type Page } from "@playwright/test";

import { ensureWeatherDetailsVisible, registerBaselineMocks } from "./helpers/weather-mocks";

const URL = "/?lat=52.37&lon=4.9&naam=Amsterdam";
const SHOTS = process.env.D5_SHOTS;

async function open(page: Page, scheme: "light" | "dark", width: number) {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width, height: width === 375 ? 812 : 800 });
  await registerBaselineMocks(page);
  await page.goto(URL);
  await ensureWeatherDetailsVisible(page);
  // Mobile: the theme control lives in the «Weergave» menu popover.
  if (width < 1024) {
    const menuButton = page.getByTestId("theme-menu-button");
    await expect(menuButton).toBeVisible();
    await menuButton.click();
    await expect(page.getByTestId("theme-menu")).toBeVisible();
  }
}

for (const scheme of ["light", "dark"] as const) {
  for (const width of [375, 1280]) {
    test.describe(`D5 (${width}px, ${scheme})`, () => {
      test.beforeEach(({}, info) => {
        test.skip((width === 375) !== (info.project.name === "mobile-chrome"), "viewport hoort bij één project");
      });

      test("themaknop toont een zichtbare focusring na toetsenbordfocus", async ({ page }) => {
        await open(page, scheme, width);
        const toggle = page.locator('[data-testid="theme-toggle"]:visible').first();
        await toggle.scrollIntoViewIfNeeded();
        const option = toggle.locator('[role="radio"][aria-checked="true"]');
        await page.keyboard.press("Shift"); // keyboard modality => :focus-visible
        await option.focus();
        await page.waitForTimeout(400); // let transitions settle
        await expect(option).toBeFocused();
        const ring = await option.evaluate((el) => {
          const cs = getComputedStyle(el);
          return { style: cs.outlineStyle, width: parseFloat(cs.outlineWidth), color: cs.outlineColor };
        });
        expect(ring.style).toBe("solid");
        expect(ring.width).toBeGreaterThanOrEqual(2);
        expect(ring.color).not.toBe("rgba(0, 0, 0, 0)");
        if (SHOTS) await toggle.screenshot({ path: `${SHOTS}/focus-theme-${width}-${scheme}.png` });
      });

      test("gemeten stoffen: kleurstip heeft een tekstbetekenis", async ({ page }) => {
        await open(page, scheme, width);
        const measured = page.locator('[data-testid="air-measured-values"]:visible').first();
        await measured.scrollIntoViewIfNeeded();
        const dots = measured.locator('[data-testid$="-dot"]');
        const n = await dots.count();
        expect(n).toBeGreaterThan(0);
        for (let i = 0; i < n; i++) {
          const dot = dots.nth(i);
          await expect(dot).toHaveAttribute("title", /Goed|Redelijk|Matig|Slecht|Zeer slecht|Extreem slecht/);
          const tile = dot.locator("xpath=ancestor::li");
          await expect(tile.locator('[data-testid$="-band"]')).toHaveText(
            /, (Goed|Redelijk|Matig|Slecht|Zeer slecht|Extreem slecht)/,
          );
        }
        if (SHOTS) await measured.screenshot({ path: `${SHOTS}/air-dots-${width}-${scheme}.png` });
      });
    });
  }
}
