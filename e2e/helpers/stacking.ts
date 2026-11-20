import { expect, type Locator, type Page } from "@playwright/test";

/** Hit target must be the UI element (or descendant), not the radar image overlay. */
export async function expectHitTargetAboveRadar(
  page: Page,
  locator: Locator,
): Promise<void> {
  await expect(locator).toBeVisible();
  const hit = await locator.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const top = document.elementFromPoint(x, y);
    if (!top) {
      return { ok: false, reason: "no element" };
    }
    if (el.contains(top) || top === el) {
      return { ok: true, tag: top.tagName };
    }
    return {
      ok: false,
      reason: "wrong element",
      tag: top.tagName,
      className: top instanceof HTMLElement ? top.className : "",
    };
  });
  expect(hit.ok, JSON.stringify(hit)).toBe(true);
}