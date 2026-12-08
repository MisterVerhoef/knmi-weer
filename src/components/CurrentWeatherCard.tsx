import type { ReactNode } from "react";

import {
  formatIntegerNl,
  formatMmNl,
  formatPercentNl,
  formatUpdatedClock,
  formatWindForceNl,
  isWindstil,
  windDirectionToCompass,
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
} from "./icons/WeatherIcons";
import { WeatherCardBadge } from "./WeatherCardBadge";

type CurrentWeatherCardProps = {
  placeName: string;
  forecast: WeatherForecastResponse;
  /** Shared radar moment («t») on screen; the card is not «Nu» then. */
  sharedMoment?: string | null;
  pinIntensity?: RadarPinIntensity | null;
};

export function CurrentWeatherCard({
  placeName,
  forecast,
  sharedMoment = null,
  pinIntensity = null,
}: CurrentWeatherCardProps) {
  const { current } = forecast;
  const temp = formatIntegerNl(current.temperature2m);
  const precip =
    pinIntensity && !sharedMoment
      ? pinIntensity.label
      : formatMmNl(current.precipitation);
  const wind = formatWindForceNl(current.windSpeed10m);
  const calm = isWindstil(current.windSpeed10m);
  const compass = windDirectionToCompass(current.windDirection10m);
  const updated = formatUpdatedClock(current.time);
  const modelWeather = describeWeather(current.weatherCode);
  const raining = pinIntensity?.hasPrecip === true && !sharedMoment;
  const weather = raining
    ? { label: "Regen", icon: "rain" as const }
    : modelWeather;

  return (
    <section
      aria-labelledby="current-weather-heading"
      className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm"
      data-testid="current-weather-card"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2
          id="current-weather-heading"
          className="text-lg font-semibold text-[var(--foreground)]"
        >
          {sharedMoment ? `Gedeeld beeld · ${placeName}` : `Nu · ${placeName}`}
        </h2>
        <WeatherCardBadge>Verwachting (model)</WeatherCardBadge>
      </div>
      <p className="mt-1 text-xs text-[var(--muted)]">
        Modeltijd {updated}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-4">
        <p className="text-5xl font-bold tracking-tight tabular-nums">
          {temp}
          <span className="text-3xl font-semibold text-[var(--muted)]">°C</span>
        </p>
        <div
          className="flex items-center gap-2 text-[var(--foreground)]"
          data-testid="weather-description"
        >
          <WeatherConditionIcon
            kind={weather.icon}
            isDay={current.isDay ?? true}
            className="text-[var(--accent)]"
          />
          <span className="text-lg font-medium">{weather.label}</span>
        </div>
      </div>

      <ul className="mt-8 grid gap-3 sm:grid-cols-2">
        <MetricItem
          icon={<IconPrecipitation className="text-[var(--accent)]" />}
          label="Neerslag"
          value={precip}
        />
        <MetricItem
          icon={<IconWind className="text-[var(--accent)]" />}
          label="Wind"
          value={
            <span className="inline-flex items-center gap-2">
              {calm ? null : (
                <IconWindArrow
                  className="text-[var(--accent)]"
                  directionDeg={current.windDirection10m}
                />
              )}
              <span>{calm ? wind : `${wind} · ${compass}`}</span>
            </span>
          }
        />
        <MetricItem
          icon={<IconCloud className="text-[var(--accent)]" />}
          label="Bewolking"
          value={formatPercentNl(current.cloudCover)}
        />
      </ul>
    </section>
  );
}

function MetricItem({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
}) {
  return (
    <li className="flex items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--background)]/50 px-3 py-3">
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">
          {label}
        </p>
        <p className="mt-0.5 text-sm font-medium text-[var(--foreground)]">
          {value}
        </p>
      </div>
    </li>
  );
}