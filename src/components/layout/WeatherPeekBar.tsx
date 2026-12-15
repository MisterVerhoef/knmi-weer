import { takeNextHours } from "@/lib/weather/hourly";
import { formatTempIntegerNl } from "@/lib/weather/format";
import {
  describeWeather,
  describeWeatherWithPinRain,
  weatherCodeForFrost,
} from "@/lib/weather/weather-code";
import type {
  WeatherConditions,
  WeatherForecastResponse,
} from "@/lib/weather/types";

import { IconChevronUp } from "../icons/ChromeIcons";
import { WeatherConditionIcon } from "../icons/WeatherIcons";

/** Number of upcoming hours in the peek strip. */
const PEEK_HOUR_COUNT = 6;

type WeatherPeekBarProps = {
  forecast: WeatherForecastResponse;
  /** Opens the expanded sheet (the «7 dagen» details). */
  onOpenDays: () => void;
  /** Rain bucket at the pin for the «Nu» card, from the radar pixel (model stays for later hours). */
  pinRainNow?: number | null | "unknown";
};

/**
 * Peek content of the mobile bottom sheet: the next hours strip and the
 * «7 dagen» row that expands the sheet. The place/temperature moved to the
 * weather plate on the map (WeatherNowPlate).
 */
export function WeatherPeekBar({
  forecast,
  onOpenDays,
  pinRainNow,
}: WeatherPeekBarProps) {
  // The hourly series starts at local midnight: begin at the current hour
  // (model-local ISO times, compared on "YYYY-MM-DDTHH").
  const currentHour = forecast.current.time.slice(0, 13);
  const hours = takeNextHours(
    forecast.hourly.filter((hour) => hour.time.slice(0, 13) >= currentHour),
    PEEK_HOUR_COUNT,
  );

  return (
    <div className="px-4 pb-1 pt-0.5">
      <h2 className="peek-hours-title">Komende uren</h2>
      <ol
        className="peek-hours"
        aria-label="Komende uren"
        data-testid="peek-hours"
      >
        {hours.map((hour, index) => (
          <PeekHourCard
            key={hour.time}
            hour={hour}
            isNow={index === 0}
            pinRainNow={index === 0 ? pinRainNow : undefined}
          />
        ))}
      </ol>
      <button
        type="button"
        className="peek-days focus-ring"
        data-testid="peek-days"
        onClick={onOpenDays}
      >
        <span>7 dagen</span>
        <IconChevronUp className="h-5 w-5 text-[var(--muted)]" />
      </button>
    </div>
  );
}

function PeekHourCard({
  hour,
  isNow,
  pinRainNow,
}: {
  hour: WeatherConditions;
  isNow: boolean;
  /** Alleen voor de «Nu»-kaart: radar-bucket op de pin (anders model). */
  pinRainNow?: number | null | "unknown";
}) {
  // Alleen de «Nu»-kaart volgt de radar op de pin; latere uren blijven model.
  const weather = describeWeatherWithPinRain(
    describeWeather(weatherCodeForFrost(hour.weatherCode, hour.temperature2m)),
    isNow ? pinRainNow : undefined,
  );
  const hourMatch = hour.time.match(/T(\d{2})/);
  const label = isNow ? "Nu" : `${hourMatch?.[1] ?? "—"}u`;

  return (
    <li className={`peek-hour${isNow ? " peek-hour--now" : ""}`}>
      <span className="peek-hour__label tabular-nums">{label}</span>
      <WeatherConditionIcon
        kind={weather.icon}
        isDay={hour.isDay ?? true}
        size={26}
        className="peek-hour__icon"
      />
      <span className="peek-hour__temp">
        {formatTempIntegerNl(hour.temperature2m)}
      </span>
      <span className="sr-only">{weather.label}</span>
    </li>
  );
}
