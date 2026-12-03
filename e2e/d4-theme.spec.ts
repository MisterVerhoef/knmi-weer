import { expect, test, type Page } from "@playwright/test";

import {
  ensureWeatherDetailsVisible,
  registerBaselineMocks,
  visibleWeatherScope,
} from "./helpers/weather-mocks";

const KEY = "knmi-weer:theme";
const URL = "/?lat=52.37&lon=4.9&naam=Amsterdam";

async function bodyBg(page: Page) {
  return page.evaluate(() => getComputedStyle(document.body).backgroundColor);
}

async function openAndFindToggle(page: Page) {
  await registerBaselineMocks(page);
  await page.goto(URL);
  await ensureWeatherDetailsVisible(page);
  const toggle = page.locator('[data-testid="theme-toggle"]:visible').first();
  await toggle.scrollIntoViewIfNeeded();
  await expect(toggle).toBeVisible();
  return toggle;
}

test.describe("D4: licht/donker-schakelaar", () => {
  test.describe("volgt het systeem", () => {
    test.use({ colorScheme: "dark" });
    test("zonder keuze: donker volgens het systeem, geen data-theme", async ({ page }) => {
      const toggle = await openAndFindToggle(page);
      expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBeUndefined();
      expect(await bodyBg(page)).toBe("rgb(15, 20, 25)");
      await expect(toggle).toHaveAttribute("aria-pressed", "true");
    });
  });

  test.describe("systeem licht", () => {
    test.use({ colorScheme: "light" });

    test("toegankelijk: 44x44, label, aria-pressed, toetsenbord", async ({ page }) => {
      const toggle = await openAndFindToggle(page);
      const box = await toggle.boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
      await expect(toggle).toHaveAttribute("aria-label", "Donkere modus");
      await expect(toggle).toHaveAttribute("aria-pressed", "false");
      await toggle.focus();
      await page.keyboard.press("Enter");
      await expect(toggle).toHaveAttribute("aria-pressed", "true");
      await page.keyboard.press("Space");
      await expect(toggle).toHaveAttribute("aria-pressed", "false");
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });

    test("keuze wisselt het thema, blijft na herladen en staat in localStorage", async ({ page }) => {
      const toggle = await openAndFindToggle(page);
      expect(await bodyBg(page)).toBe("rgb(244, 246, 248)");
      await toggle.click();
      expect(await bodyBg(page)).toBe("rgb(15, 20, 25)");
      expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBe("dark");
      await page.reload();
      await ensureWeatherDetailsVisible(page);
      expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe("dark");
      expect(await bodyBg(page)).toBe("rgb(15, 20, 25)");
      await expect(page.locator('[data-testid="theme-toggle"]:visible').first()).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    });

    test("geen flits: opgeslagen donker staat al vóór hydratie op <html>", async ({ page }) => {
      await page.addInitScript((k) => localStorage.setItem(k, "dark"), KEY);
      await page.addInitScript(() => {
        document.addEventListener("DOMContentLoaded", () => {
          (window as unknown as Record<string, unknown>).__early = {
            theme: document.documentElement.dataset.theme,
            bg: getComputedStyle(document.body).backgroundColor,
          };
        });
      });
      await registerBaselineMocks(page);
      await page.goto(URL, { waitUntil: "domcontentloaded" });
      const early = await page.evaluate(
        () => (window as unknown as Record<string, { theme: string; bg: string }>).__early,
      );
      expect(early.theme).toBe("dark");
      expect(early.bg).toBe("rgb(15, 20, 25)");
    });

    test("expliciet licht wint van een donker systeem", async ({ page }) => {
      await page.addInitScript((k) => localStorage.setItem(k, "light"), KEY);
      await page.emulateMedia({ colorScheme: "dark" });
      await registerBaselineMocks(page);
      await page.goto(URL);
      expect(await bodyBg(page)).toBe("rgb(244, 246, 248)");
      await expect(visibleWeatherScope(page)).toBeDefined();
    });
  });
});
