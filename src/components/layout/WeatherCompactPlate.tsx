"use client";

import {
  formatIntegerNl,
  formatPercentNl,
  formatUpdatedClock,
  isWindstil,
  windDirectionToCompass,
  windSpeedToBeaufort,
} from "@/lib/weather/format";
import type { RadarPinIntensity } from "@/lib/radar/radar-pin-intensity";
import type { WeatherForecastResponse } from "@/lib/weather/types";
import { describeWeather } from "@/lib/weather/weather-code";

import {
  IconCloud,
  IconPrecipitation,
  IconWind,
  IconWindArrow,
  WeatherConditionIcon,
} from "../icons/WeatherIcons";

type WeatherCompactPlateProps = {
  placeName: string;
  forecast: WeatherForecastResponse;
  /** Radar intensity at the pin for «nu»; overrides model precip when set. */
  pinIntensity?: RadarPinIntensity | null;
  sharedMoment?: string | null;
};

function plateFriendlyLine(
  placeName: string,
  raining: boolean,
  weatherLabel: string,
): string {
  if (raining) {
    return `Het regent in ${placeName}.`;
  }
  if (/bewolkt|grauw|grijs/i.test(weatherLabel)) {
    return "Grijs en droog deze ochtend.";
  }
  return `Het is ${weatherLabel.toLowerCase()} in ${placeName}.`;
}

export function WeatherCompactPlate({
  placeName,
  forecast,
  pinIntensity = null,
  sharedMoment = null,
}: WeatherCompactPlateProps) {
  const { current } = forecast;
  const temp = formatIntegerNl(current.temperature2m);
  const updated = formatUpdatedClock(current.time);
  const modelWeather = describeWeather(current.weatherCode);
  const raining = pinIntensity?.hasPrecip === true;
  const weatherLabel = raining ? "Regen" : modelWeather.label;
  const weatherIcon = raining ? "rain" : modelWeather.icon;
  const precipLabel =
    pinIntensity && !sharedMoment
      ? pinIntensity.label
      : pinIntensity?.label ?? "—";
  const bft = windSpeedToBeaufort(current.windSpeed10m);
  const windLabel = isWindstil(current.windSpeed10m)
    ? "Windstil"
    : `Bft ${bft} ${windDirectionToCompass(current.windDirection10m)}`;

  return (
    <section
      className="weather-compact-plate"
      aria-labelledby="weather-compact-heading"
      data-testid="weather-compact-plate"
    >
      <div className="weather-compact-plate__inner">
        <div className="weather-compact-plate__place">
          <h1 id="weather-compact-heading" className="weather-compact-plate__title">
            {sharedMoment ? `Gedeeld · ${placeName}` : placeName}
          </h1>
          <p className="weather-compact-plate__sub">
            {sharedMoment ? formatUpdatedClock(sharedMoment) : updated}
          </p>
        </div>
        <div className="weather-compact-plate__temp-row">
          <p className="weather-compact-plate__temp">
            {temp}
            <span className="weather-compact-plate__deg">°</span>
          </p>
          <div className="weather-compact-plate__cond" data-testid="weather-compact-description">
            <WeatherConditionIcon
              kind={weatherIcon}
              isDay={current.isDay ?? true}
              className="weather-compact-plate__wx-icon"
            />
            <span>{weatherLabel}</span>
          </div>
        </div>
        <p className="weather-compact-plate__friendly">
          {plateFriendlyLine(placeName, raining, weatherLabel)}
        </p>
        <ul className="weather-compact-plate__metrics">
          <li>
            <IconWind className="weather-compact-plate__metric-icon" aria-hidden />
            <span>{windLabel}</span>
          </li>
          <li>
            <IconPrecipitation className="weather-compact-plate__metric-icon" aria-hidden />
            <span data-testid="weather-compact-precip">{precipLabel}</span>
          </li>
          <li>
            <IconCloud className="weather-compact-plate__metric-icon" aria-hidden />
            <span>{formatPercentNl(current.cloudCover)}</span>
          </li>
        </ul>
        {!isWindstil(current.windSpeed10m) ? (
          <span className="sr-only">
            <IconWindArrow directionDeg={current.windDirection10m} />
          </span>
        ) : null}
      </div>
    </section>
  );
}