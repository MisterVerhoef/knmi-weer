"use client";

import { useState } from "react";

import {
  ECMWF_HOME_URL,
  LONG_RANGE_MODEL_LABEL_NL,
  OPEN_METEO_ECMWF_DOCS_URL,
} from "@/lib/long-range/constants";
import { formatLongRangeDateNl } from "@/lib/long-range/format";
import type { LongRangeDay, LongRangeStatus } from "@/lib/long-range/types";
import { useMediaQuery } from "@/lib/use-media-query";
import {
  formatMmNl,
  formatTempIntegerNl,
  formatWindForceNl,
  formatWindForceShortNl,
  isWindstil,
  windDirectionToCompass,
} from "@/lib/weather/format";
import { describeWeather } from "@/lib/weather/weather-code";

import { IconWindArrow, WeatherConditionIcon } from "./icons/WeatherIcons";

type LongRangeForecastProps = {
  status: LongRangeStatus | null;
  days: LongRangeDay[];
};

export function LongRangeForecast({ status, days }: LongRangeForecastProps) {
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const [mobileOpen, setMobileOpen] = useState(false);
  const open = isDesktop || mobileOpen;

  if (status === null) {
    return null;
  }

  const hasDays = status === "ok" && days.length > 0;

  return (
    <section
      aria-labelledby="forecast-long-range-heading"
      className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm sm:p-6"
      data-testid="forecast-long-range"
      data-open={open ? "true" : "false"}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 id="forecast-long-range-heading" className="text-lg font-semibold">
            Langere termijn (ECMWF)
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]" data-testid="forecast-long-range-model">
            Model {LONG_RANGE_MODEL_LABEL_NL}, niet het HARMONIE 2 km-model.
          </p>
        </div>
        <button
          type="button"
          className="focus-ring rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-sm font-medium lg:hidden"
          aria-expanded={open}
          aria-controls="forecast-long-range-body"
          data-testid="forecast-long-range-toggle"
          onClick={() => setMobileOpen((value) => !value)}
        >
          {open ? "Verberg dagen" : "Toon dagen"}
        </button>
      </div>

      <div id="forecast-long-range-body" hidden={!open || undefined}>
        {open && !hasDays ? (
          <p
            className="mt-4 text-sm text-[var(--muted)]"
            data-testid="forecast-long-range-unavailable"
          >
            Langere termijn tijdelijk niet beschikbaar
          </p>
        ) : null}

        {open && hasDays ? (
          <div className="mt-4 overflow-x-auto">
            <table
              className="w-full border-collapse text-left text-sm"
              data-testid="forecast-long-range-table"
            >
              <caption className="sr-only">
                Dagoverzicht van de ECMWF IFS-verwachting, dag 3 tot en met dag 15
              </caption>
              <thead>
                <tr className="border-b border-[var(--border)] text-xs uppercase tracking-wide text-[var(--muted)]">
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Dag
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Min / max
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Neerslag
                  </th>
                  <th scope="col" className="py-2 font-medium">
                    Wind
                  </th>
                </tr>
              </thead>
              <tbody>
                {days.map((day) => (
                  <LongRangeRow key={day.date} day={day} />
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {open ? (
          <p className="mt-4 text-xs text-[var(--muted)]" data-testid="forecast-long-range-source">
            Bron:{" "}
            <a
              href={OPEN_METEO_ECMWF_DOCS_URL}
              className="text-[var(--accent)] underline-offset-2 hover:underline"
              rel="noopener noreferrer"
              target="_blank"
            >
              Open-Meteo
            </a>
            {" · "}
            <a
              href={ECMWF_HOME_URL}
              className="text-[var(--accent)] underline-offset-2 hover:underline"
              rel="noopener noreferrer"
              target="_blank"
            >
              ECMWF
            </a>
          </p>
        ) : null}
      </div>
    </section>
  );
}

function LongRangeRow({ day }: { day: LongRangeDay }) {
  const weather = describeWeather(day.weatherCode);
  const calm = isWindstil(day.windSpeedMax);
  const compass = windDirectionToCompass(day.windDirectionDominant);
  const bftShort = formatWindForceShortNl(day.windSpeedMax);
  const bftLong = formatWindForceNl(day.windSpeedMax);
  const windLabel = calm ? "Windstil" : `${bftLong} · ${compass}`;
  const hasRain = day.precipitationSum > 0;
  const temps = `${formatTempIntegerNl(day.temperatureMin)} / ${formatTempIntegerNl(day.temperatureMax)}`;

  return (
    <tr className="border-b border-[var(--border)]/70" data-testid={`forecast-long-range-row-${day.date}`}>
      <th scope="row" className="py-2 pr-3 font-medium whitespace-nowrap">
        {formatLongRangeDateNl(day.date)}
      </th>
      <td className="py-2 pr-3">
        <span
          className="inline-flex items-center gap-2 font-medium tabular-nums"
          title={weather.label}
        >
          <WeatherConditionIcon
            kind={weather.icon}
            isDay
            className="text-[var(--accent)]"
          />
          <span>{temps}</span>
          <span className="sr-only">{weather.label}</span>
        </span>
      </td>
      <td
        className={`py-2 pr-3 tabular-nums ${hasRain ? "font-semibold text-[var(--accent)]" : ""}`}
      >
        {formatMmNl(day.precipitationSum)}
      </td>
      <td className="py-2">
        <span className="inline-flex items-center gap-1.5" title={windLabel}>
          {calm ? null : (
            <IconWindArrow
              className="shrink-0 text-[var(--accent)]"
              directionDeg={day.windDirectionDominant}
            />
          )}
          <span className="tabular-nums whitespace-nowrap">
            {calm ? bftShort : `${bftShort} ${compass}`}
          </span>
          <span className="sr-only">Wind {windLabel}</span>
        </span>
      </td>
    </tr>
  );
}
