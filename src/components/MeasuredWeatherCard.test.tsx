import { cleanup, render, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { StationObservationResponse } from "@/lib/station/types";

import { MeasuredWeatherCard } from "./MeasuredWeatherCard";

const base: StationObservationResponse = {
  station: {
    id: "test",
    name: "De Bilt",
    latitude: 52.1,
    longitude: 5.18,
    distanceKm: 4,
  },
  observation: {
    time: "2026-11-19T18:20:00Z",
    temperatureC: 9,
    humidityPercent: 90,
    pressureHpa: 1013,
  },
  source: {
    provider: "knmi-edr",
    collection: "10-minute-in-situ-meteorological-observations",
    retrievedAt: "2026-11-19T19:00:00.000Z",
  },
};

describe("MeasuredWeatherCard", () => {
  afterEach(() => {
    cleanup();
  });

  it("shows Amsterdam local measured time for UTC observation", () => {
    const view = render(<MeasuredWeatherCard data={base} />);
    const subtitle = within(view.getByTestId("measured-weather-card")).getByTestId(
      "measured-weather-subtitle",
    );
    expect(subtitle.textContent).toContain("gemeten 19:20");
  });

  it("shows stale relative age in warning tone", () => {
    const stale: StationObservationResponse = {
      ...base,
      observation: { ...base.observation, time: "2026-11-19T16:00:00Z" },
    };
    const now = new Date("2026-11-19T18:00:00Z");
    const view = render(<MeasuredWeatherCard data={stale} now={now} />);
    const subtitle = within(view.getByTestId("measured-weather-card")).getByTestId(
      "measured-weather-subtitle",
    );
    expect(subtitle.textContent).toContain("2 uur geleden");
    expect(subtitle.className).toContain("stale-fg");
  });

  it("shows station measurement badge", () => {
    const view = render(<MeasuredWeatherCard data={base} />);
    expect(
      within(view.getByTestId("measured-weather-card")).getByText(
        "Meting KNMI-station",
      ),
    ).toBeTruthy();
  });

  it("wind arrow points 'towards' while the compass label keeps the 'from' direction", () => {
    const windy: StationObservationResponse = {
      ...base,
      observation: {
        ...base.observation,
        windSpeed10mKmh: 22,
        windDirectionDeg: 225, // ZW: arrow must point NO (45°)
      },
    };
    const view = render(<MeasuredWeatherCard data={windy} />);
    const card = view.getByTestId("measured-weather-card");
    const arrow = card.querySelector<SVGSVGElement>("svg[style]");
    expect(arrow?.style.transform).toBe("rotate(45deg)");
    expect(card.textContent).toContain("ZW");
  });
});