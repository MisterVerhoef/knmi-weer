import type { ReactNode } from "react";

import {
  formatDistanceKmNl,
  formatIntegerNl,
  formatMeasuredClock,
  formatMmNl,
  formatOneDecimalNl,
  formatPercentNl,
  formatPressureHpaNl,
  formatWindKmhNl,
  windDirectionToCompass,
  windSpeedToBeaufort,
} from "@/lib/weather/format";
import type { StationObservationResponse } from "@/lib/station/types";

import {
  IconPrecipitation,
  IconWind,
  IconWindArrow,
} from "./icons/WeatherIcons";

type MeasuredWeatherCardProps = {
  data: StationObservationResponse;
};

export function MeasuredWeatherCard({ data }: MeasuredWeatherCardProps) {
  const { station, observation } = data;
  const measuredAt = formatMeasuredClock(observation.time);
  const distance = formatDistanceKmNl(station.distanceKm);

  const temp =
    observation.temperatureC !== undefined
      ? formatIntegerNl(observation.temperatureC)
      : null;

  return (
    <section
      aria-labelledby="measured-weather-heading"
      className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm"
      data-testid="measured-weather-card"
    >
      <h2
        id="measured-weather-heading"
        className="text-lg font-semibold text-[var(--foreground)]"
      >
        Gemeten · {station.name}
      </h2>
      <p className="mt-1 text-xs text-[var(--muted)]">
        {distance} · {measuredAt}
      </p>

      {temp !== null ? (
        <p className="mt-4 text-4xl font-bold tracking-tight tabular-nums">
          {temp}
          <span className="text-2xl font-semibold text-[var(--muted)]">°C</span>
        </p>
      ) : null}

      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {observation.precipitationLastHourMm !== undefined ||
        observation.precipitationIntensityMmH !== undefined ? (
          <MetricItem
            icon={<IconPrecipitation className="text-[var(--accent)]" />}
            label="Neerslag"
            value={formatPrecipitation(observation)}
          />
        ) : null}
        {observation.windSpeed10mKmh !== undefined &&
        observation.windDirectionDeg !== undefined ? (
          <MetricItem
            icon={<IconWind className="text-[var(--accent)]" />}
            label="Wind"
            value={
              <span className="inline-flex items-center gap-2">
                <IconWindArrow
                  className="text-[var(--accent)]"
                  directionDeg={observation.windDirectionDeg}
                />
                <span>
                  {formatWindKmhNl(observation.windSpeed10mKmh)} · Bft{" "}
                  {windSpeedToBeaufort(observation.windSpeed10mKmh)} ·{" "}
                  {windDirectionToCompass(observation.windDirectionDeg)}
                  {observation.windGust10mKmh !== undefined
                    ? ` · windvlaag ${formatWindKmhNl(observation.windGust10mKmh)}`
                    : ""}
                </span>
              </span>
            }
          />
        ) : null}
        {observation.humidityPercent !== undefined ? (
          <MetricItem
            icon={
              <span className="text-sm font-semibold text-[var(--accent)]">RH</span>
            }
            label="Luchtvochtigheid"
            value={formatPercentNl(observation.humidityPercent)}
          />
        ) : null}
        {observation.pressureHpa !== undefined ? (
          <MetricItem
            icon={
              <span className="text-sm font-semibold text-[var(--accent)]">p</span>
            }
            label="Luchtdruk"
            value={formatPressureHpaNl(observation.pressureHpa)}
          />
        ) : null}
      </ul>
    </section>
  );
}

function formatPrecipitation(
  observation: StationObservationResponse["observation"],
): string {
  if (observation.precipitationLastHourMm !== undefined) {
    return `${formatMmNl(observation.precipitationLastHourMm)} (afgelopen uur)`;
  }
  if (observation.precipitationIntensityMmH !== undefined) {
    return `${formatOneDecimalNl(observation.precipitationIntensityMmH)} mm/u`;
  }
  return "—";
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