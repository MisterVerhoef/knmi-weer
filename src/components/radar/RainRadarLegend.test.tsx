import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { RainRadarLegend, RainRadarRainScale } from "./RainRadarLegend";

afterEach(cleanup);

describe("RainRadarLegend (map-first, ingeklapt)", () => {
  it("toont bij regen de inline mm/u-schaal én de mini-strip bij de Legenda-knop", () => {
    // D6-S6: de inline schaal is een eigen rij in de radarkaart (RainRadarRainScale).
    render(
      <>
        <RainRadarRainScale />
        <RainRadarLegend mapFirst cloudsOn />
      </>,
    );
    const scale = screen.getByTestId("rain-radar-legend-scale");
    expect(screen.getByTestId("rain-radar-legend").contains(scale)).toBe(false);
    const rainStrip = screen.getByTestId("rain-radar-legend-strip");
    const cloudsStrip = screen.getByTestId("rain-radar-legend-clouds-strip");
    const toggle = screen.getByTestId("rain-radar-legend-toggle");

    // mm/u-label en de KNMI-paletbalk zitten in de inline schaal.
    expect(scale.textContent).toContain("mm/u");
    expect(scale.querySelector(".radar-legend-bar")).not.toBeNull();
    // Ticklabels op de echte bucketgrenzen.
    const ticks = [...scale.querySelectorAll(".radar-legend-tick")].map((tick) => ({
      label: tick.textContent,
      at: Number((tick as HTMLElement).dataset.at),
    }));
    expect(ticks).toEqual([
      { label: "0", at: 0 },
      { label: "2", at: 50 },
      { label: "10", at: 75 },
      { label: ">40", at: 100 },
    ]);

    // Beide schalen zitten in dezelfde verticale stack, dus de rij met de
    // Legenda-knop blijft smal genoeg voor de legendacel op 375 px.
    const stack = cloudsStrip.parentElement;
    expect(stack).not.toBeNull();
    expect(stack!.contains(rainStrip)).toBe(true);
    expect(stack!.className).toContain("flex-col");
    expect(toggle.parentElement!.contains(stack!)).toBe(true);
  });

  it("toont zonder bewolkingslaag alleen de neerslagschalen", () => {
    render(<RainRadarLegend mapFirst cloudsOn={false} />);
    expect(screen.getByTestId("rain-radar-legend-strip")).toBeTruthy();
    expect(screen.queryByTestId("rain-radar-legend-clouds-strip")).toBeNull();
    expect(screen.getByTestId("rain-radar-legend-toggle")).toBeTruthy();
  });

  it("verbergt de hele mm/u-schaal als het droog is, ook de Legenda-knop", () => {
    render(<RainRadarLegend mapFirst rain={false} />);
    expect(screen.queryByTestId("rain-radar-legend-scale")).toBeNull();
    expect(screen.queryByTestId("rain-radar-legend-strip")).toBeNull();
    expect(screen.queryByTestId("rain-radar-legend-toggle")).toBeNull();
    expect(screen.queryByTestId("rain-radar-legend-clouds-strip")).toBeNull();
  });

  it("houdt bij droog weer de Legenda-knop voor de bewolkingsschaal", () => {
    render(<RainRadarLegend mapFirst rain={false} cloudsOn />);
    expect(screen.queryByTestId("rain-radar-legend-scale")).toBeNull();
    expect(screen.queryByTestId("rain-radar-legend-strip")).toBeNull();
    expect(screen.getByTestId("rain-radar-legend-clouds-strip")).toBeTruthy();
    expect(screen.getByTestId("rain-radar-legend-toggle")).toBeTruthy();
  });
});
