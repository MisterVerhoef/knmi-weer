import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { RainRadarLegend } from "./RainRadarLegend";

afterEach(cleanup);

describe("RainRadarLegend (map-first, ingeklapt)", () => {
  it("stapelt neerslag- en bewolkingsschaal in één kolom bij de Legenda-knop", () => {
    render(<RainRadarLegend mapFirst cloudsOn />);
    const rainStrip = screen.getByTestId("rain-radar-legend-strip");
    const cloudsStrip = screen.getByTestId("rain-radar-legend-clouds-strip");
    const toggle = screen.getByTestId("rain-radar-legend-toggle");

    // Beide schalen zitten in dezelfde verticale stack, dus de rij met de
    // Legenda-knop blijft smal genoeg voor de legendacel op 375 px.
    const stack = cloudsStrip.parentElement;
    expect(stack).not.toBeNull();
    expect(stack!.contains(rainStrip)).toBe(true);
    expect(stack!.className).toContain("flex-col");
    expect(toggle.parentElement!.contains(stack!)).toBe(true);
  });

  it("toont zonder bewolkingslaag alleen de neerslagschaal", () => {
    render(<RainRadarLegend mapFirst cloudsOn={false} />);
    expect(screen.getByTestId("rain-radar-legend-strip")).toBeTruthy();
    expect(screen.queryByTestId("rain-radar-legend-clouds-strip")).toBeNull();
    expect(screen.getByTestId("rain-radar-legend-toggle")).toBeTruthy();
  });
});
