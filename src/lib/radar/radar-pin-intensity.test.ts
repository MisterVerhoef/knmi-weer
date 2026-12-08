import { describe, expect, it } from "vitest";

import { lonLatToRadarPixel } from "./radar-pin-intensity";

describe("lonLatToRadarPixel", () => {
  it("mapt Amsterdam in het 768×768-frame", () => {
    const { x, y } = lonLatToRadarPixel(4.9041, 52.3676);
    expect(x).toBeGreaterThan(300);
    expect(x).toBeLessThan(500);
    expect(y).toBeGreaterThan(200);
    expect(y).toBeLessThan(400);
  });

  it("klemt buiten NL naar de rand", () => {
    const corner = lonLatToRadarPixel(-5, 60);
    expect(corner.x).toBe(0);
    expect(corner.y).toBe(0);
  });
});