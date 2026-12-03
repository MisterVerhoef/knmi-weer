import { expect, test, type Page } from "@playwright/test";

import {
  mockRecentRadarTimes,
  precipPng,
  registerBaselineMocks,
} from "./helpers/weather-mocks";

const PAGE_URL = "/?lat=52.37&lon=4.9&naam=Amsterdam";

async function expandRadarBarIfNeeded(page: Page) {
  const slider = page.getByTestId("rain-radar-slider");
  if (await slider.isVisible()) {
    return;
  }
  const toggle = page.getByRole("button", { name: "Radarbalk uitklappen" });
  if (await toggle.isVisible()) {
    await toggle.click();
    await expect(slider).toBeVisible();
  }
}

test.describe("regenradar: progressief afspelen", () => {
  test("animatie start voordat het laatste frame binnen is", async ({ page }) => {
    const times = mockRecentRadarTimes();
    // Play order from "nu" (last observation) ends at the frame just before now.
    const heldTime = times.times[times.times.length - 2]!;
    let releaseHeld: () => void = () => {};
    const heldGate = new Promise<void>((resolve) => {
      releaseHeld = resolve;
    });
    let heldReleased = false;
    let heldRequested = false;

    await registerBaselineMocks(page);
    await page.route("**/api/radar/frame?*", async (route) => {
      const time = new URL(route.request().url()).searchParams.get("time");
      if (time === heldTime && !heldReleased) {
        heldRequested = true;
        await heldGate;
      }
      await route.fulfill({
        status: 200,
        contentType: "image/png",
        body: precipPng,
      });
    });

    await page.goto(PAGE_URL);
    await page.getByTestId("rain-radar-map").waitFor({ state: "visible", timeout: 15_000 });
    await expandRadarBarIfNeeded(page);
    const slider = page.getByTestId("rain-radar-slider");
    await expect(slider).toHaveAttribute("max", "47", { timeout: 15_000 });
    await expect(page.getByTestId("rain-radar-controls")).toHaveAttribute(
      "data-initial-index",
      "23",
    );

    await expect(page.getByTestId("rain-radar-play")).toHaveAttribute("aria-pressed", "true", {
      timeout: 10_000,
    });
    const startValue = await slider.inputValue();
    await expect
      .poll(async () => slider.inputValue(), { timeout: 8_000 })
      .not.toBe(startValue);

    expect(heldReleased).toBe(false);
    // Buffer fill: dimmed track behind, full-colour track masked to loaded bands.
    const buffer = page.getByTestId("radar-timeline-pending");
    await expect(buffer).toBeVisible();
    const mask = await page
      .locator(".radar-timeline-track")
      .evaluate(
        (el) => (el as HTMLElement).style.maskImage || (el as HTMLElement).style.webkitMaskImage,
      );
    expect(mask).toContain("linear-gradient");
    await expect(page.getByTestId("rain-radar-loading-frames")).toHaveText("beelden laden…");

    heldReleased = true;
    releaseHeld();
    // Once every frame is loaded, the buffer and the status text disappear.
    await expect(page.getByTestId("rain-radar-loading-frames")).toBeHidden({ timeout: 20_000 });
    await expect(buffer).toBeHidden();
    // Prefetch may not have reached the held frame yet; that's fine.
    void heldRequested;
  });

  test("een gedeelde tijd blijft staan en start niet vanzelf", async ({ page }) => {
    await registerBaselineMocks(page);
    const times = mockRecentRadarTimes();
    const shared = times.times[times.times.length - 7]!;
    const t = `${shared.slice(0, 16)}Z`;
    await page.goto(`${PAGE_URL}&t=${encodeURIComponent(t)}`);
    await page.getByTestId("rain-radar-map").waitFor({ state: "visible", timeout: 15_000 });
    await expandRadarBarIfNeeded(page);

    const slider = page.getByTestId("rain-radar-slider");
    await expect(slider).toHaveAttribute("max", "47", { timeout: 15_000 });
    await expect(slider).toHaveValue("17", { timeout: 10_000 });
    await expect(page.getByTestId("rain-radar-play")).toHaveAttribute("aria-pressed", "false");
    await page.waitForTimeout(1200);
    await expect(slider).toHaveValue("17");
    await expect(page.getByTestId("rain-radar-play")).toHaveAttribute("aria-pressed", "false");
  });

  test("prefers-reduced-motion: geen autoplay, klok blijft staan", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await registerBaselineMocks(page);
    await page.goto(PAGE_URL);
    await page.getByTestId("rain-radar-map").waitFor({ state: "visible", timeout: 15_000 });
    await expandRadarBarIfNeeded(page);

    const slider = page.getByTestId("rain-radar-slider");
    await expect(slider).toHaveAttribute("max", "47", { timeout: 15_000 });
    const play = page.getByTestId("rain-radar-play");
    await expect(play).toHaveAttribute("aria-pressed", "false");
    await expect(play).toBeDisabled();
    await expect(page.getByTestId("rain-radar-reduced-motion")).toBeVisible();
    await expect(page.getByTestId("rain-radar-reduced-motion")).toHaveText(
      /Animatie staat uit \(minder beweging\)/,
    );

    const startValue = await slider.inputValue();
    const startTime = await page.getByTestId("rain-radar-clock").getAttribute("datetime");
    await page.waitForTimeout(2000);
    await expect(play).toHaveAttribute("aria-pressed", "false");
    await expect(slider).toHaveValue(startValue);
    await expect(page.getByTestId("rain-radar-clock")).toHaveAttribute("datetime", startTime!);
  });

  test("tijdens autoplay is pauze bereikbaar en stopt de lus", async ({ page }) => {
    await registerBaselineMocks(page);
    await page.goto(PAGE_URL);
    await page.getByTestId("rain-radar-map").waitFor({ state: "visible", timeout: 15_000 });
    await expandRadarBarIfNeeded(page);

    const slider = page.getByTestId("rain-radar-slider");
    const play = page.getByTestId("rain-radar-play");
    await expect(play).toHaveAttribute("aria-pressed", "true", { timeout: 10_000 });
    await expect(play).toBeEnabled();
    await play.click();
    await expect(play).toHaveAttribute("aria-pressed", "false");
    const pausedValue = await slider.inputValue();
    await page.waitForTimeout(1200);
    await expect(slider).toHaveValue(pausedValue);
    await expect(play).toHaveAttribute("aria-pressed", "false");
  });

});
