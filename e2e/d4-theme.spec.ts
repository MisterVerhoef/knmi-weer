import { expect, test, type Page } from "@playwright/test";

import {
  ensureWeatherDetailsVisible,
  registerBaselineMocks,
  visibleWeatherScope,
} from "./helpers/weather-mocks";

const KEY = "knmi-weer:theme";
const URL = "/?lat=52.37&lon=4.9&naam=Amsterdam";

const DARK_BG = "rgb(11, 18, 28)";
const LIGHT_BG = "rgb(232, 228, 218)";

async function bodyBg(page: Page) {
  return page.evaluate(() => getComputedStyle(document.body).backgroundColor);
}

async function storedTheme(page: Page) {
  return page.evaluate((k) => localStorage.getItem(k), KEY);
}

async function dataTheme(page: Page) {
  return page.evaluate(() => document.documentElement.dataset.theme);
}

function isMobile(page: Page) {
  return (page.viewportSize()?.width ?? 1280) < 1024;
}

/** Mobile: the toggle lives in the «Weergave» menu popover, not in the sheet. */
async function openThemeMenu(page: Page) {
  const button = page.getByTestId("theme-menu-button");
  await expect(button).toBeVisible();
  await button.click();
  await expect(page.getByTestId("theme-menu")).toBeVisible();
}

async function openAndFindToggle(page: Page) {
  await registerBaselineMocks(page);
  await page.goto(URL);
  await ensureWeatherDetailsVisible(page);
  if (isMobile(page)) {
    await openThemeMenu(page);
  }
  const toggle = page.locator('[data-testid="theme-toggle"]:visible').first();
  await toggle.scrollIntoViewIfNeeded();
  await expect(toggle).toBeVisible();
  return toggle;
}

function visibleOption(page: Page, id: string) {
  return page.locator(`[data-testid="theme-option-${id}"]:visible`).first();
}

test.describe("D4: weergave (systeem/licht/donker)", () => {
  test.describe("volgt het systeem", () => {
    test.use({ colorScheme: "dark" });
    test("zonder keuze: donker volgens het systeem, geen data-theme, Systeem geselecteerd", async ({
      page,
    }) => {
      const toggle = await openAndFindToggle(page);
      expect(await dataTheme(page)).toBeUndefined();
      expect(await bodyBg(page)).toBe(DARK_BG);
      await expect(toggle).toHaveAttribute("role", "radiogroup");
      await expect(visibleOption(page, "system")).toHaveAttribute("aria-checked", "true");
      await expect(visibleOption(page, "light")).toHaveAttribute("aria-checked", "false");
      await expect(visibleOption(page, "dark")).toHaveAttribute("aria-checked", "false");
    });
  });

  test.describe("systeem licht", () => {
    test.use({ colorScheme: "light" });

    test("toegankelijk: 44x44 per optie, aria-label, toetsenbord, geen horizontale overflow", async ({
      page,
    }) => {
      const toggle = await openAndFindToggle(page);
      await expect(toggle).toHaveAttribute("aria-label", "Weergave");
      for (const id of ["system", "light", "dark"]) {
        const option = visibleOption(page, id);
        const box = await option.boundingBox();
        expect(box!.width).toBeGreaterThanOrEqual(44);
        expect(box!.height).toBeGreaterThanOrEqual(44);
        await expect(option).toHaveAttribute("aria-label", `Weergave: ${id === "system" ? "Systeem" : id === "light" ? "Licht" : "Donker"}`);
      }
      // Keyboard: focus an option, Enter selects it; arrows move + select.
      const optionLight = visibleOption(page, "light");
      await optionLight.focus();
      await page.keyboard.press("Enter");
      await expect(optionLight).toHaveAttribute("aria-checked", "true");
      expect(await storedTheme(page)).toBe("light");
      await page.keyboard.press("ArrowDown");
      const optionDark = visibleOption(page, "dark");
      await expect(optionDark).toHaveAttribute("aria-checked", "true");
      await expect(optionDark).toBeFocused();
      expect(await storedTheme(page)).toBe("dark");
      await page.keyboard.press("ArrowUp");
      await expect(optionLight).toHaveAttribute("aria-checked", "true");
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });

    test("keuze donker wisselt het thema, staat in localStorage en blijft na herladen", async ({
      page,
    }) => {
      await openAndFindToggle(page);
      expect(await bodyBg(page)).toBe(LIGHT_BG);
      await (visibleOption(page, "dark")).click();
      expect(await bodyBg(page)).toBe(DARK_BG);
      expect(await storedTheme(page)).toBe("dark");
      expect(await dataTheme(page)).toBe("dark");
      await page.reload();
      await ensureWeatherDetailsVisible(page);
      if (isMobile(page)) {
        await openThemeMenu(page);
      }
      expect(await dataTheme(page)).toBe("dark");
      expect(await bodyBg(page)).toBe(DARK_BG);
      await expect(visibleOption(page, "dark")).toHaveAttribute("aria-checked", "true");
    });

    test("weer Systeem na een expliciete keuze herstelt het volgen van het systeem", async ({
      page,
    }) => {
      await openAndFindToggle(page);
      await (visibleOption(page, "dark")).click();
      expect(await dataTheme(page)).toBe("dark");
      await (visibleOption(page, "system")).click();
      expect(await storedTheme(page)).toBe("system");
      expect(await dataTheme(page)).toBeUndefined();
      // colorScheme is light in this block: the page follows the system again.
      expect(await bodyBg(page)).toBe(LIGHT_BG);
      await page.reload();
      await ensureWeatherDetailsVisible(page);
      if (isMobile(page)) {
        await openThemeMenu(page);
      }
      expect(await dataTheme(page)).toBeUndefined();
      expect(await bodyBg(page)).toBe(LIGHT_BG);
      await expect(visibleOption(page, "system")).toHaveAttribute("aria-checked", "true");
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
      expect(early.bg).toBe(DARK_BG);
    });

    test("expliciet licht wint van een donker systeem", async ({ page }) => {
      await page.addInitScript((k) => localStorage.setItem(k, "light"), KEY);
      await page.emulateMedia({ colorScheme: "dark" });
      await registerBaselineMocks(page);
      await page.goto(URL);
      expect(await bodyBg(page)).toBe(LIGHT_BG);
      await expect(visibleWeatherScope(page)).toBeDefined();
    });
  });

  test("mobiel: het Weergave-menu sluit op Escape en focus keert terug naar de knop", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-chrome", "Alleen op mobiel project");
    await openAndFindToggle(page);
    const button = page.getByTestId("theme-menu-button");
    await expect(page.getByTestId("theme-menu")).toBeVisible();
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("theme-menu")).toHaveCount(0);
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(button).toBeFocused();
  });
});

test.describe("D6-S2: basemap volgt het aufgeloste thema", () => {
  test.use({ colorScheme: "dark" });

  test('donker systeem zonder keuze → data-basemap-theme="dark"; «Licht» wisselt naar "light"', async ({
    page,
  }) => {
    await registerBaselineMocks(page);
    await page.goto(URL);
    await ensureWeatherDetailsVisible(page);
    const map = page.getByTestId("rain-radar-map");
    // Zonder opgeslagen keuze volgt de kaart het donkere systeem.
    await expect(map).toHaveAttribute("data-basemap-theme", "dark");
    // De OSM-onderlaag blijft in beide thema's grijs.
    await expect(map).toHaveAttribute("data-basemap-grey", "true");

    if (isMobile(page)) {
      await openThemeMenu(page);
    }
    await (visibleOption(page, "light")).click();
    await expect(map).toHaveAttribute("data-basemap-theme", "light");
  });

  test('dark→light→dark: data-basemap-pdok-brightness-min wisselt 0.9 → 0 → 0.9', async ({
    page,
  }) => {
    await registerBaselineMocks(page);
    await page.goto(URL);
    await ensureWeatherDetailsVisible(page);
    const map = page.getByTestId("rain-radar-map");
    // Zonder opgeslagen keuze start de kaart donker.
    await expect(map).toHaveAttribute("data-basemap-theme", "dark");
    await expect(map).toHaveAttribute("data-basemap-pdok-brightness-min", "0.9");

    if (isMobile(page)) {
      await openThemeMenu(page);
    }
    await (visibleOption(page, "light")).click();
    await expect(map).toHaveAttribute("data-basemap-theme", "light");
    // Alle vijf de raster-sleutels worden expliciet gezet, dus de donkere
    // brightness-min reset naar de MapLibre-default 0 (geen dark restant).
    await expect(map).toHaveAttribute("data-basemap-pdok-brightness-min", "0");

    // Het Weergave-menu blijft open na een keuze; direct terug naar donker.
    await (visibleOption(page, "dark")).click();
    await expect(map).toHaveAttribute("data-basemap-theme", "dark");
    await expect(map).toHaveAttribute("data-basemap-pdok-brightness-min", "0.9");
  });
});
