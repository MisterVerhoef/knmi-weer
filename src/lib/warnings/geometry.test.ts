import { describe, expect, it } from "vitest";

import { geometryContains } from "./geometry";

const noordHolland = {
  type: "Polygon" as const,
  coordinates: [
    [
      [4.6, 52.2],
      [5.2, 52.2],
      [5.2, 52.6],
      [4.6, 52.6],
      [4.6, 52.2],
    ],
  ],
};

describe("geometryContains", () => {
  it("heeft Amsterdam in het vlak en Maastricht erbuiten", () => {
    expect(geometryContains(noordHolland, 4.9, 52.37)).toBe(true);
    expect(geometryContains(noordHolland, 5.69, 50.85)).toBe(false);
  });
});
