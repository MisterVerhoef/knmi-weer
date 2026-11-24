import { expect, test, type Page } from "@playwright/test";

import { registerBaselineMocks, registerModelGridMock } from "./helpers/weather-mocks";

type Rect = { x: number; y: number; width: number; height: number };

async function openAmsterdam(page: Page, options: { counter?: { count: number }; status?: number } = {}) {
  await registerBaselineMocks(page);
  await registerModelGridMock(page, options);
  await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
  await expect(page.getByTestId("rain-radar-map")).toHaveAttribute(
    "data-radar-frame",
    "loaded",
    { timeout: 45_000 },
  );
  await expect(page.getByTestId("station-marker").first()).toBeAttached({ timeout: 15_000 });
}

async function visibleBoxes(page: Page, selector: string, hiddenClass: string): Promise<Rect[]> {
  return page.locator(selector).evaluateAll(
    (elements, hidden) =>
      elements
        .filter((element) => !element.classList.contains(hidden))
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
        })
        .filter((rect) => rect.width > 0 && rect.height > 0),
    hiddenClass,
  );
}

function overlaps(a: Rect, b: Rect) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

async function expectModelLabelsClear(page: Page) {
  const labels = await visibleBoxes(page, '[data-testid="model-grid-label"]', "model-grid-label--hidden");
  const stations = await visibleBoxes(page, '[data-testid="station-marker"]', "station-marker--hidden");
  expect(labels.length).toBeGreaterThan(0);
  for (const label of labels) {
    for (const station of stations) {
      expect(overlaps(label, station)).toBe(false);
    }
  }
  for (let i = 0; i < labels.length; i++) {
    for (let j = i + 1; j < labels.length; j++) {
      expect(overlaps(labels[i], labels[j])).toBe(false);
    }
  }
}

test.describe("Verwachting (model) layer", () => {
  test("off by default: no labels and no model request", async ({ page }) => {
    const counter = { count: 0 };
    await openAmsterdam(page, { counter });
    const toggle = page.getByTestId("model-layer-toggle");
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(toggle).toContainText("Verwachting (model)");
    await expect(page.getByTestId("model-grid-label")).toHaveCount(0);
    expect(counter.count).toBe(0);
  });

  test("toggle on: one request, labelled as model, no fetch on zoom/pan, labels clear of stations", async ({
    page,
  }) => {
    const counter = { count: 0 };
    await openAmsterdam(page, { counter });
    const toggle = page.getByTestId("model-layer-toggle");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("model-grid-label").first()).toBeAttached({ timeout: 10_000 });
    await expect(page.getByTestId("model-layer-caption")).toContainText("HARMONIE");
    await expect(page.getByTestId("model-layer-caption")).toContainText("geen meting");
    await expect(page.getByTestId("model-layer-summary")).toContainText(
      /Verwachting \(model\) voor \d{2}:\d{2}: .*° tot .*° in Nederland/,
    );
    // Labels are decorative for assistive tech; the summary carries the values.
    await expect(page.getByTestId("model-grid-label").first()).toHaveAttribute("aria-hidden", "true");
    await expectModelLabelsClear(page);

    await page.locator(".maplibregl-ctrl-zoom-out").click();
    await page.waitForTimeout(800);
    await expectModelLabelsClear(page);
    await page.locator(".maplibregl-ctrl-zoom-in").click();
    await page.locator(".maplibregl-ctrl-zoom-in").click();
    await page.waitForTimeout(800);
    expect(counter.count).toBe(1);

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByTestId("model-grid-label")).toHaveCount(0);
  });

  test("choice is remembered after a reload", async ({ page }) => {
    await openAmsterdam(page);
    await page.getByTestId("model-layer-toggle").click();
    await expect(page.getByTestId("model-grid-label").first()).toBeAttached({ timeout: 10_000 });
    await page.reload();
    await expect(page.getByTestId("model-layer-toggle")).toHaveAttribute("aria-pressed", "true", {
      timeout: 45_000,
    });
    await expect(page.getByTestId("model-grid-label").first()).toBeAttached({ timeout: 15_000 });
  });

  test("upstream failure: clear note, no labels, map keeps working", async ({ page }) => {
    await openAmsterdam(page, { status: 503 });
    await page.getByTestId("model-layer-toggle").click();
    await expect(page.getByTestId("model-layer-caption")).toContainText(
      "Modelverwachting tijdelijk niet beschikbaar",
    );
    await expect(page.getByTestId("model-grid-label")).toHaveCount(0);
    await expect(page.getByTestId("station-marker").first()).toBeAttached();
  });
});
