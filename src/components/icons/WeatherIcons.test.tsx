import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { windArrowAngleDeg } from "@/lib/atmosphere/samples";
import { windArrowRotation } from "@/lib/station/map-stations";

import { IconWindArrow } from "./WeatherIcons";

afterEach(() => {
  cleanup();
});

describe("IconWindArrow", () => {
  it("points where the wind blows to: 225° (ZW, 'from') renders rotate(45°) = NO", () => {
    const view = render(<IconWindArrow directionDeg={225} />);
    const svg = view.container.querySelector("svg");
    expect(svg?.style.transform).toBe("rotate(45deg)");
  });

  it("normalizes like the other arrows", () => {
    const view = render(<IconWindArrow directionDeg={90} />);
    expect(view.container.querySelector("svg")?.style.transform).toBe("rotate(270deg)");
  });

  it("uses the same 'waait naar' bearing as the station chip and the field arrows", () => {
    // 225° = ZW wind, blowing towards 45° clockwise (NO / ↗).
    // The card icon and the chip are CSS rotate(), which is clockwise.
    // deck.gl's IconLayer angle is counter-clockwise, so the same arrow is
    // 315° there — the screen direction is tested in atmosphere.test.ts.
    const view = render(<IconWindArrow directionDeg={225} />);
    const cardRotation = view.container.querySelector("svg")?.style.transform;
    expect(cardRotation).toBe("rotate(45deg)");
    expect(windArrowRotation({ time: "t", windSpeed10mKmh: 15, windDirectionDeg: 225 })).toBe(45);
    expect(windArrowAngleDeg(225)).toBe(315);
  });
});
