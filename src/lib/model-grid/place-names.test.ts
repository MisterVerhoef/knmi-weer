import { describe, expect, it } from "vitest";

import { labelHitsPlaceName, MAJOR_PLACE_NAMES } from "./place-names";

describe("labelHitsPlaceName", () => {
  const places = [{ name: "Rotterdam", at: { x: 100, y: 200 } }];
  it("ziet een label op de plaatsnaam", () => {
    expect(labelHitsPlaceName({ x: 110, y: 205 }, places)).toBe(true);
  });
  it("laat een label ver van de naam staan", () => {
    expect(labelHitsPlaceName({ x: 100, y: 280 }, places)).toBe(false);
    expect(labelHitsPlaceName({ x: 200, y: 205 }, places)).toBe(false);
  });
  it("kent de grote plaatsen", () => {
    expect(MAJOR_PLACE_NAMES.map((p) => p.name)).toContain("Rotterdam");
  });
});
