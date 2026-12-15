import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { PinRainState } from "@/lib/radar/pin-rain";
import type { WeatherForecastResponse } from "@/lib/weather/types";

import { WeatherNowPlate } from "./WeatherNowPlate";

function makeForecast(
  overrides: Partial<WeatherForecastResponse["current"]> = {},
): WeatherForecastResponse {
  return {
    location: { latitude: 52.37, longitude: 4.9, timezone: "Europe/Amsterdam" },
    current: {
      time: "2026-11-19T14:00",
      temperature2m: 8.4,
      precipitation: 0.4,
      windSpeed10m: 18.5,
      windDirection10m: 225,
      cloudCover: 100,
      weatherCode: 3,
      isDay: true,
      ...overrides,
    },
    hourly: [],
    daily: [],
    modelSwitchAt: "2026-11-21T02:00",
    source: {
      provider: "open-meteo",
      model: "knmi_seamless",
      retrievedAt: "2026-11-19T13:00:00.000Z",
    },
  };
}

const baseProps = {
  placeName: "Amsterdam",
  forecast: makeForecast(),
  pinRain: null,
};

describe("WeatherNowPlate", () => {
  afterEach(() => {
    cleanup();
  });

  it("toont plaats, temperatuur en de model-conditie met de peek-testids", () => {
    render(<WeatherNowPlate {...baseProps} />);
    const plate = screen.getByTestId("weather-now-plate");
    expect(plate).toBeTruthy();
    // De oude peek-bar/-description zitten nu op de plaat.
    expect(within(plate).getByTestId("weather-peek-bar")).toBeTruthy();
    const description = within(plate).getByTestId("weather-peek-description");
    expect(description.textContent).toContain("Bewolkt");
    expect(plate.textContent).toContain("8°");
    expect(plate.textContent).toContain("Amsterdam");
  });

  it("toont de Beaufort-korttekst met kompasrichting", () => {
    render(<WeatherNowPlate {...baseProps} />);
    const plate = screen.getByTestId("weather-now-plate");
    // 18,5 km/u → Bft 3, 225° → Z
    expect(plate.textContent).toContain("Bft 3 Z");
    expect(plate.textContent).toContain("100 %");
  });

  it("toont «Windstil» zonder richting bij windstil", () => {
    render(
      <WeatherNowPlate
        {...baseProps}
        forecast={makeForecast({ windSpeed10m: 0.4, windDirection10m: 225 })}
      />,
    );
    const plate = screen.getByTestId("weather-now-plate");
    expect(plate.textContent).toContain("Windstil");
    expect(plate.textContent).not.toContain("Bft");
  });

  it("toont «Regen» met een regenicoon als de radarpixel op de pin regen is", () => {
    const pinRain: PinRainState = { now: 4, headline: "Het blijft voorlopig regenen" };
    render(<WeatherNowPlate {...baseProps} pinRain={pinRain} />);
    const plate = screen.getByTestId("weather-now-plate");
    const description = within(plate).getByTestId("weather-peek-description");
    expect(description.textContent).toContain("Regen");
    expect(description.textContent).not.toContain("Bewolkt");
    // Het plaat-icoon is het regen-glyph (niet de wolk).
    const icon = plate.querySelector("svg[data-glyph]");
    expect(icon?.getAttribute("data-glyph")).toBe("rain");
  });

  it("toont «Regen» in plaats van het model-label «Motregen» bij regen op de pin", () => {
    const pinRain: PinRainState = { now: 4, headline: "Het blijft voorlopig regenen" };
    render(
      <WeatherNowPlate
        {...baseProps}
        forecast={makeForecast({ weatherCode: 53 })}
        pinRain={pinRain}
      />,
    );
    const plate = screen.getByTestId("weather-now-plate");
    const description = within(plate).getByTestId("weather-peek-description");
    expect(description.textContent).toContain("Regen");
    expect(description.textContent).not.toContain("Motregen");
    const icon = plate.querySelector("svg[data-glyph]");
    expect(icon?.getAttribute("data-glyph")).toBe("rain");
  });

  it("houdt de model-conditie «Bewolkt» zonder regen op de pin", () => {
    render(<WeatherNowPlate {...baseProps} pinRain={null} />);
    const plate = screen.getByTestId("weather-now-plate");
    const description = within(plate).getByTestId("weather-peek-description");
    expect(description.textContent).toContain("Bewolkt");
    const icon = plate.querySelector("svg[data-glyph]");
    expect(icon?.getAttribute("data-glyph")).toBe("cloudy");
  });

  it("leest de «nu»-neerslag uit de radarpixel: bucketlabel", () => {
    const pinRain: PinRainState = { now: 4, headline: "Het blijft voorlopig regenen" };
    render(<WeatherNowPlate {...baseProps} pinRain={pinRain} />);
    const rain = screen.getByTestId("weather-now-plate-rain");
    expect(rain.textContent).toContain("2–5 mm/u");
    // Screenreader-krijgt de radarwaarheid erbij.
    const plate = screen.getByTestId("weather-now-plate");
    expect(plate.textContent).toContain("Het regent nu op de radar in Amsterdam.");
  });

  it("toont «0 mm/u» bij een transparante radarpxel (null)", () => {
    const pinRain: PinRainState = { now: null, headline: "Geen regen verwacht" };
    render(<WeatherNowPlate {...baseProps} pinRain={pinRain} />);
    expect(screen.getByTestId("weather-now-plate-rain").textContent).toContain("0 mm/u");
    const plate = screen.getByTestId("weather-now-plate");
    expect(plate.textContent).toContain("Droog op de radar in Amsterdam.");
  });

  it("toont «— mm/u» bij unknown of geen pin-rain", () => {
    const unknown: PinRainState = { now: "unknown", headline: null };
    const { unmount } = render(
      <WeatherNowPlate {...baseProps} pinRain={unknown} />,
    );
    expect(screen.getByTestId("weather-now-plate-rain").textContent).toContain("— mm/u");
    unmount();
    cleanup();
    render(<WeatherNowPlate {...baseProps} pinRain={null} />);
    expect(screen.getByTestId("weather-now-plate-rain").textContent).toContain("— mm/u");
    // Geen radarwaarheid-zinnetje zonder sample.
    expect(screen.getByTestId("weather-now-plate").textContent).not.toContain(
      "op de radar in",
    );
  });

  it("toont in de neerslagrij in alle states een druppel en geen zon-icoon", () => {
    const states: (PinRainState | null)[] = [
      null,
      { now: null, headline: "Geen regen verwacht" },
      { now: 4, headline: "Het blijft voorlopig regenen" },
      { now: "unknown", headline: null },
    ];
    const sunRays = "M12 2v2M12 20v2";
    for (const pinRain of states) {
      const { unmount } = render(<WeatherNowPlate {...baseProps} pinRain={pinRain} />);
      const plate = screen.getByTestId("weather-now-plate");
      const rain = within(plate).getByTestId("weather-now-plate-rain");
      // De neerslagrij gebruikt het druppel-icoon (data-icon="droplet").
      expect(rain.querySelector('svg[data-icon="droplet"]')).toBeTruthy();
      // Ergens in de plaat mag geen zon met stralen (sun rays path) voorkomen.
      const paths = Array.from(plate.querySelectorAll("path"));
      expect(
        paths.some((path) => path.getAttribute("d")?.includes(sunRays)),
      ).toBe(false);
      unmount();
    }
    cleanup();
  });

  it("toont de gedeelde-momenttijd in plaats van de huidige tijd", () => {
    render(
      <WeatherNowPlate
        {...baseProps}
        sharedMoment="2026-12-08T09:45:00Z"
      />,
    );
    const plate = screen.getByTestId("weather-now-plate");
    expect(plate.textContent).toContain("di 8 dec · 10:45");
  });

  it("toont het waarschuwingsbadge bij een warningColor", () => {
    render(<WeatherNowPlate {...baseProps} warningColor="orange" />);
    const badge = screen.getByTestId("weather-peek-warning");
    expect(badge.textContent).toBeTruthy();
    expect(badge.className).toContain("weather-warning-badge--orange");
  });
});
