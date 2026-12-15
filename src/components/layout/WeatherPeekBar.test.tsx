import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type {
  WeatherConditions,
  WeatherForecastResponse,
} from "@/lib/weather/types";

import { WeatherPeekBar } from "./WeatherPeekBar";

function makeHour(time: string, temperature2m: number): WeatherConditions {
  return {
    time,
    temperature2m,
    precipitation: 0,
    windSpeed10m: 12,
    windDirection10m: 200,
    cloudCover: 40,
    weatherCode: 3,
    isDay: true,
  };
}

function makeForecast(): WeatherForecastResponse {
  const hourly = Array.from({ length: 12 }, (_, i) =>
    makeHour(`2026-11-19T${String(10 + i).padStart(2, "0")}:00`, 8 + i),
  );
  return {
    location: { latitude: 52.37, longitude: 4.9, timezone: "Europe/Amsterdam" },
    current: makeHour("2026-11-19T10:00", 8),
    hourly,
    daily: [],
    modelSwitchAt: "2026-11-21T02:00",
    source: {
      provider: "open-meteo",
      model: "knmi_seamless",
      retrievedAt: "2026-11-19T13:00:00.000Z",
    },
  };
}

describe("WeatherPeekBar", () => {
  afterEach(() => {
    cleanup();
  });

  it("toont de komende 6 uren, de eerste is «Nu»", () => {
    render(<WeatherPeekBar forecast={makeForecast()} onOpenDays={() => {}} />);
    const strip = screen.getByTestId("peek-hours");
    expect(strip.getAttribute("aria-label")).toBe("Komende uren");
    const cards = within(strip).getAllByRole("listitem");
    expect(cards).toHaveLength(6);
    expect(cards[0].textContent).toContain("Nu");
    expect(cards[0].className).toContain("peek-hour--now");
    expect(cards[1].textContent).toContain("11u");
    expect(cards[2].textContent).toContain("12u");
    expect(cards[5].textContent).toContain("15u");
    // Temperaturen uit de uurdata (8° t/m 13° → «8°»…«13°»).
    expect(cards[0].textContent).toContain("8°");
    expect(cards[5].textContent).toContain("13°");
  });

  it("begint bij het huidige uur als de uurreeks om middernacht start", () => {
    const forecast = makeForecast();
    const fromMidnight = Array.from({ length: 24 }, (_, i) =>
      makeHour(`2026-11-19T${String(i).padStart(2, "0")}:00`, i),
    );
    render(
      <WeatherPeekBar
        forecast={{ ...forecast, current: makeHour("2026-11-19T10:30", 9), hourly: fromMidnight }}
        onOpenDays={() => {}}
      />,
    );
    const cards = within(screen.getByTestId("peek-hours")).getAllByRole("listitem");
    expect(cards).toHaveLength(6);
    expect(cards[0].textContent).toContain("Nu");
    expect(cards[0].textContent).toContain("10°");
    expect(cards[1].textContent).toContain("11u");
    expect(cards[5].textContent).toContain("15u");
  });

  it("toont «Komende uren» als kop", () => {
    render(<WeatherPeekBar forecast={makeForecast()} onOpenDays={() => {}} />);
    expect(screen.getByText("Komende uren")).toBeTruthy();
  });

  it("toont «Regen» met een regenicoon op de «Nu»-kaart bij regen op de pin", () => {
    render(
      <WeatherPeekBar
        forecast={makeForecast()}
        onOpenDays={() => {}}
        pinRainNow={4}
      />,
    );
    const cards = within(screen.getByTestId("peek-hours")).getAllByRole("listitem");
    // De sr-only label van de «Nu»-kaart zegt «Regen».
    const nowCard = cards[0];
    const srOnly = nowCard.querySelector(".sr-only");
    expect(srOnly?.textContent).toBe("Regen");
    // Het icoon van de «Nu»-kaart is het regen-glyph.
    expect(nowCard.querySelector("svg[data-glyph]")?.getAttribute("data-glyph")).toBe("rain");
    // Latere uurkaarten blijven model-only (bewolkt).
    expect(cards[1].querySelector(".sr-only")?.textContent).toBe("Bewolkt");
    expect(cards[1].querySelector("svg[data-glyph]")?.getAttribute("data-glyph")).toBe("cloudy");
  });

  it("houdt de model-conditie op de «Nu»-kaart zonder pin-rain", () => {
    render(<WeatherPeekBar forecast={makeForecast()} onOpenDays={() => {}} />);
    const cards = within(screen.getByTestId("peek-hours")).getAllByRole("listitem");
    expect(cards[0].querySelector(".sr-only")?.textContent).toBe("Bewolkt");
    expect(cards[0].querySelector("svg[data-glyph]")?.getAttribute("data-glyph")).toBe("cloudy");
  });

  it("roept onOpenDays aan bij «7 dagen»", () => {
    const onOpenDays = vi.fn();
    render(<WeatherPeekBar forecast={makeForecast()} onOpenDays={onOpenDays} />);
    const button = screen.getByTestId("peek-days");
    expect(button.textContent).toContain("7 dagen");
    fireEvent.click(button);
    expect(onOpenDays).toHaveBeenCalledTimes(1);
  });
});
