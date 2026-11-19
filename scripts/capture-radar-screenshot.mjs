/**
 * Capture default regenradar view (live PDOK + KNMI via preview/local).
 * Usage: node scripts/capture-radar-screenshot.mjs [baseURL]
 */
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const baseURL =
  process.argv[2] ?? process.env.RADAR_SCREENSHOT_BASE_URL ?? "http://127.0.0.1:3100";

const outPath = "/opt/cursor/artifacts/rain-radar-default-load.png";

async function main() {
  await mkdir("/opt/cursor/artifacts", { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 430, height: 900 } });
  await page.goto(
    `${baseURL}/?lat=52.37&lon=4.9&naam=Amsterdam`,
    { waitUntil: "networkidle", timeout: 120_000 },
  );
  await page.getByTestId("rain-radar-map").waitFor({ timeout: 60_000 });
  await page
    .locator("[data-testid=rain-radar-map][data-map-zoom]")
    .waitFor({ timeout: 30_000 });
  await page.waitForTimeout(2000);
  await page.locator("[data-testid=rain-radar-map]").screenshot({ path: outPath });
  await browser.close();
  console.log(outPath);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});