import { expect, test } from "@playwright/test";

import { registerBaselineMocks } from "./helpers/weather-mocks";

/** KNMI with a key typically lags 10–20 min: latest frame 15 min old. */
function laggingRadarTimes() {
  const slotMs = 5 * 60 * 1000;
  const newestMs = Math.floor(Date.now() / slotMs) * slotMs - 15 * 60 * 1000;
  const times = Array.from({ length: 24 }, (_, i) => newestMs - (23 - i) * slotMs).map((ms) =>
    new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z"),
  );
  return {
    times,
    defaultTime: times[times.length - 1],
    layer: "precipitation_real_time",
    style: "rainrate-blue-to-purple/shaded",
    bbox: { minLon: 0, minLat: 48.895305, maxLon: 10.856454, maxLat: 55.973601 },
    intervalMinutes: 5,
    usingApiKey: true,
    source: { dataset: "nl_rdr_data_rtcor_5m_1.0", retrievedAt: new Date().toISOString() },
  };
}

test("lagging radar: no times refetch loop, no revoked-frame errors", async ({ page }) => {
  const revoked: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("ERR_FILE_NOT_FOUND")) {
      revoked.push(message.text());
    }
  });
  await registerBaselineMocks(page);
  let timesRequests = 0;
  await page.route("**/api/radar/times", async (route) => {
    timesRequests += 1;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(laggingRadarTimes()),
    });
  });
  await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
  const map = page.getByTestId("rain-radar-map");
  await expect(map).toHaveAttribute("data-radar-frame", "loaded", { timeout: 45_000 });

  // Watch for a while: the frame must stay loaded and the error must not flash.
  const states = new Set<string>();
  for (let i = 0; i < 25; i++) {
    states.add((await map.getAttribute("data-radar-frame")) ?? "null");
    expect(await page.getByText("fout bij de bron").count()).toBe(0);
    await page.waitForTimeout(200);
  }
  // Autoplays briefly goes through "loading" as the next frame is applied.
  // The regression to catch is a stuck error or a refetch loop, not motion.
  expect([...states].sort()).toEqual(
    [...states].includes("loading") ? ["loaded", "loading"].sort() : ["loaded"],
  );
  // Initial fetch only (the next check is after a minute).
  expect(timesRequests).toBeLessThanOrEqual(2);
  expect(revoked).toEqual([]);
});
