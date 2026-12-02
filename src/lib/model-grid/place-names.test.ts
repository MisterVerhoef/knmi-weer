import { describe, expect, it } from "vitest";

import {
  labelHitsPlaceName,
  MAJOR_PLACE_NAMES,
  MODEL_LABEL_HIT_HEIGHT_PX,
  MODEL_LABEL_HIT_WIDTH_PX,
  placeNameScreenBox,
} from "./place-names";
import { boxesOverlap } from "@/lib/station/marker-layout";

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
    expect(MAJOR_PLACE_NAMES.map((p) => p.name)).toContain("Purmerend");
  });
  it("houdt een 9°-chip van Purmerend af, ook als die ernaast landt", () => {
    const at = { x: 200, y: 200 };
    const placesPurmerend = [{ name: "Purmerend", at }];
    // A model chip on the place itself.
    expect(labelHitsPlaceName(at, placesPurmerend)).toBe(true);
    // A neighbouring grid point ~20 px east, typical at the NL overview zoom.
    expect(labelHitsPlaceName({ x: 220, y: 200 }, placesPurmerend)).toBe(true);
    const chip = {
      left: 220 - MODEL_LABEL_HIT_WIDTH_PX / 2,
      right: 220 + MODEL_LABEL_HIT_WIDTH_PX / 2,
      top: 200 - MODEL_LABEL_HIT_HEIGHT_PX,
      bottom: 200,
    };
    expect(boxesOverlap(chip, placeNameScreenBox("Purmerend", at))).toBe(true);
  });
});
