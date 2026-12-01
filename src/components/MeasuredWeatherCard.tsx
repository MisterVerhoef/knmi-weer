import type { ReactNode } from "react";

import {
  formatBeaufortNl,
  formatWindForceNl,
  isWindstil,
  formatDistanceKmNl,
  formatIntegerNl,
  formatMeasuredSubtitle,
  formatMmNl,
  formatOneDecimalNl,
  formatPercentNl,
  formatPressureHpaNl,
  windDirectionToCompass,
} from "@/lib/weather/format";
import { stationMeasuresOnlyWind, WIND_ONLY_NOTE } from "@/lib/station/map-stations";
import type { StationObservationResponse } from "@/lib/station/types";

import {
  IconHumidity,
  IconPrecipitation,
  IconPressure,
  IconWind,
  IconWindArrow,
} from "./icons/WeatherIcons";
import { WeatherCardBadge } from "./WeatherCardBadge";

type MeasuredWeatherCardProps = {
  data: StationObservationResponse;
  /** For tests: fixed "current" time when evaluating staleness. */
  now?: Date;
};

export function MeasuredWeatherCard({ data, now }: MeasuredWeatherCardProps) {
  const { station, observation } = data;
  const measuredSubtitle = formatMeasuredSubtitle(observation.time, now);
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
      <div className="flex flex-wrap items-center gap-2">
        <h2
          id="measured-weather-heading"
          className="text-lg font-semibold text-[var(--foreground)]"
        >
          Gemeten · {station.name}
        </h2>
        <WeatherCardBadge>Meting KNMI-station</WeatherCardBadge>
      </div>
      <p
        className={`mt-1 text-xs ${measuredSubtitle.isStale ? "text-[var(--stale-fg)]" : "text-[var(--muted)]"}`}
        data-testid="measured-weather-subtitle"
      >
        {distance} · {measuredSubtitle.text}
      </p>

      {temp !== null ? (
        <p className="mt-4 text-4xl font-bold tracking-tight tabular-nums">
          {temp}
          <span className="text-2xl font-semibold text-[var(--muted)]">°C</span>
        </p>
      ) : stationMeasuresOnlyWind(observation) ? (
        <p
          className="mt-4 text-sm text-[var(--muted)]"
          data-testid="measured-wind-only-note"
        >
          {WIND_ONLY_NOTE}, dus er is geen temperatuur.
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
        {observation.windSpeed10mKmh !== undefined ? (
          <MetricItem
            icon={<IconWind className="text-[var(--accent)]" />}
            label="Wind"
            value={
              <span className="inline-flex items-center gap-2">
                {isWindstil(observation.windSpeed10mKmh) ||
                observation.windDirectionDeg === undefined ? null : (
                  <IconWindArrow
                    className="text-[var(--accent)]"
                    directionDeg={observation.windDirectionDeg}
                  />
                )}
                <span>
                  {formatWindForceNl(observation.windSpeed10mKmh)}
                  {!isWindstil(observation.windSpeed10mKmh) &&
                  observation.windDirectionDeg !== undefined
                    ? ` · ${windDirectionToCompass(observation.windDirectionDeg)}`
                    : ""}
                  {observation.windGust10mKmh !== undefined &&
                  !isWindstil(observation.windGust10mKmh)
                    ? ` · windstoten ${formatBeaufortNl(observation.windGust10mKmh)}`
                    : ""}
                </span>
              </span>
            }
          />
        ) : null}
        {observation.humidityPercent !== undefined ? (
          <MetricItem
            icon={<IconHumidity className="text-[var(--accent)]" />}
            label="Luchtvochtigheid"
            value={formatPercentNl(observation.humidityPercent)}
          />
        ) : null}
        {observation.pressureHpa !== undefined ? (
          <MetricItem
            icon={<IconPressure className="text-[var(--accent)]" />}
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