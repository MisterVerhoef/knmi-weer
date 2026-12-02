import { useMemo, useState } from "react";

import {
  filterThreeHourSlots,
  formatHourlyClock,
  groupHourlyByDay,
  takeNextHours,
} from "@/lib/weather/hourly";
import {
  formatForecastDayNl,
  formatWindForceNl,
  formatWindForceShortNl,
  isWindstil,
  formatIntegerNl,
  formatMmNl,
  formatPercentNl,
  formatTempIntegerNl,
  windDirectionToCompass,
} from "@/lib/weather/format";
import { formatEnsembleSpreadLineNl, ENSEMBLE_SPREAD_LABEL_NL } from "@/lib/ensemble/format";
import { reconcileEnsembleDay } from "@/lib/ensemble/reconcile";
import type { EnsembleDaySpread } from "@/lib/ensemble/types";
import {
  MODEL_SWITCH_LABEL_NL,
  dailyFromStart,
  dailyStartDateFromSwitch,
  hourlyBeforeDailyStart,
} from "@/lib/weather/seamless";
import type {
  DailyForecast,
  WeatherConditions,
  WeatherForecastResponse,
} from "@/lib/weather/types";
import { describeWeather, resolveDailyWeatherCode } from "@/lib/weather/weather-code";

import { ForecastChart } from "./ForecastChart";
import { IconWindArrow, WeatherConditionIcon } from "./icons/WeatherIcons";

type Forecast48hProps = {
  forecast: WeatherForecastResponse;
  /** Narrow side panel: 3-hourly table + toggle, no horizontal card strip. */
  layout?: "default" | "panel";
};

const OPEN_METEO_KNMI_URL = "https://open-meteo.com/en/docs/knmi-api";
const KNMI_DATASET_URL =
  "https://dataplatform.knmi.nl/dataset/harmonie-arome-cy43-p1-1-0";
const ECMWF_HOME_URL = "https://www.ecmwf.int";
const OPEN_METEO_ENSEMBLE_URL = "https://open-meteo.com/en/docs/ensemble-api";

export function Forecast48h({ forecast, layout = "default" }: Forecast48hProps) {
  const dailyStart = forecast.modelSwitchAt
    ? dailyStartDateFromSwitch(forecast.modelSwitchAt)
    : null;
  const slice = useMemo(
    () =>
      dailyStart
        ? hourlyBeforeDailyStart(forecast.hourly, dailyStart)
        : takeNextHours(forecast.hourly),
    [forecast.hourly, dailyStart],
  );
  const dailyRows = useMemo(
    () => (dailyStart ? dailyFromStart(forecast.daily ?? [], dailyStart) : []),
    [forecast.daily, dailyStart],
  );
  const [showAllHours, setShowAllHours] = useState(false);

  const tableHours = useMemo(
    () => (showAllHours ? slice : filterThreeHourSlots(slice)),
    [showAllHours, slice],
  );

  const dayGroups = useMemo(
    () => groupHourlyByDay(tableHours),
    [tableHours],
  );

  const ensembleByDate = useMemo(() => {
    const ensemble = forecast.ensemble;
    if (!ensemble || ensemble.status !== "ok") {
      return new Map<string, EnsembleDaySpread>();
    }
    return new Map(ensemble.days.map((day) => [day.date, day]));
  }, [forecast.ensemble]);

  const compact = layout === "panel" || dailyRows.length > 0;

  if (slice.length === 0 && dailyRows.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="forecast-48h-heading"
      className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm sm:p-6"
      data-testid="forecast-48h"
    >
      <h2 id="forecast-48h-heading" data-testid="forecast-48h-heading" className="text-lg font-semibold">
        Verwachting
      </h2>

      {slice.length > 0 ? (
        <div className="mt-4">
          <ForecastChart hourly={slice} />
        </div>
      ) : null}

      {compact ? null : <ForecastMobile hourly={slice} />}
      <ForecastDesktopTable
        dayGroups={dayGroups}
        dailyRows={dailyRows}
        ensembleByDate={ensembleByDate}
        showAllHours={showAllHours}
        onToggle={() => setShowAllHours((v) => !v)}
        rowCount={tableHours.length}
        totalHours={slice.length}
        panelLayout={compact}
      />
    </section>
  );
}

function ForecastSourceLine() {
  return (
    <p className="mt-4 text-xs text-[var(--muted)]" data-testid="forecast-source">
      <a
        href={OPEN_METEO_KNMI_URL}
        className="text-[var(--accent)] underline-offset-2 hover:underline"
        rel="noopener noreferrer"
        target="_blank"
      >
        Open-Meteo
      </a>
      {" · "}
      <a
        href={KNMI_DATASET_URL}
        className="text-[var(--accent)] underline-offset-2 hover:underline"
        rel="noopener noreferrer"
        target="_blank"
      >
        KNMI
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
      {" · "}
      <a
        href={OPEN_METEO_ENSEMBLE_URL}
        className="text-[var(--accent)] underline-offset-2 hover:underline"
        rel="noopener noreferrer"
        target="_blank"
      >
        ensemble
      </a>
    </p>
  );
}

function ForecastMobile({ hourly }: { hourly: WeatherConditions[] }) {
  const dayGroups = useMemo(() => groupHourlyByDay(hourly), [hourly]);
  return (
    <div className="mt-6 md:hidden" data-testid="forecast-mobile">
      <MotionStrip dayGroups={dayGroups} />
    </div>
  );
}

function MotionStrip({
  dayGroups,
}: {
  dayGroups: ReturnType<typeof groupHourlyByDay>;
}) {
  return (
    <div
      className="focus-ring -mx-1 flex gap-2 overflow-x-auto pb-2 snap-x snap-mandatory"
      tabIndex={0}
      role="region"
      aria-label="Uurlijkse verwachting, horizontaal scrollen"
    >
      {dayGroups.flatMap((group) =>
        group.hours.map((hour) => (
          <HourCard key={hour.time} hour={hour} compact />
        )),
      )}
    </div>
  );
}

function ForecastDesktopTable({
  dayGroups,
  dailyRows,
  ensembleByDate,
  showAllHours,
  onToggle,
  rowCount,
  totalHours,
  panelLayout,
}: {
  dayGroups: ReturnType<typeof groupHourlyByDay>;
  dailyRows: DailyForecast[];
  ensembleByDate: Map<string, EnsembleDaySpread>;
  showAllHours: boolean;
  onToggle: () => void;
  rowCount: number;
  totalHours: number;
  panelLayout?: boolean;
}) {
  const hasSpread = dailyRows.some((day) => ensembleByDate.has(day.date));
  const wrapClass = panelLayout
    ? "mt-6 overflow-x-auto"
    : "mt-6 hidden overflow-x-auto md:block";
  return (
    <div className={wrapClass} data-testid="forecast-table-wrap">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-[var(--muted)]">
          {showAllHours
            ? `Alle ${formatIntegerNl(totalHours)} uren`
            : `Elke 3 uur (${formatIntegerNl(rowCount)} regels)`}
        </p>
        <button
          type="button"
          className="focus-ring rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-sm font-medium"
          aria-expanded={showAllHours}
          data-testid="forecast-hour-toggle"
          onClick={onToggle}
        >
          {showAllHours ? "Toon minder uren" : "Toon alle uren"}
        </button>
      </div>
      <div className="overflow-x-auto">
        <table
          className={`w-full border-collapse text-left text-sm ${panelLayout ? "forecast-table--panel" : "min-w-[640px]"}`}
          data-testid="forecast-table"
          data-layout={panelLayout ? "panel" : "default"}
        >
          <caption className="sr-only">
            Verwachting per uur en per dag
          </caption>
          {panelLayout ? (
            <colgroup>
              <col className="w-[17%]" />
              <col className="w-[12%]" />
              <col className="w-[14%]" />
              <col className="w-[16%]" />
              <col className="w-[20%]" />
              <col className="w-[21%]" />
            </colgroup>
          ) : null}
          <thead>
            <tr className="border-b border-[var(--border)] text-xs uppercase tracking-wide text-[var(--muted)]">
              {panelLayout ? (
                <>
                  <th scope="col" className="py-2 font-medium">
                    Tijd
                  </th>
                  <th scope="col" className="py-2 font-medium">
                    <span className="sr-only">Weer</span>
                  </th>
                  <th scope="col" className="py-2 font-medium">
                    Temp.
                  </th>
                  <th scope="col" className="py-2 font-medium">
                    Regen
                  </th>
                  <th scope="col" className="py-2 font-medium">
                    Wind
                  </th>
                  <th scope="col" className="forecast-cloud-col py-2 font-medium">
                    Wolk
                  </th>
                </>
              ) : (
                <>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Tijd
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Weer
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Temp.
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Neerslag
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Wind
                  </th>
                  <th scope="col" className="forecast-cloud-col py-2 font-medium">
                    Bewolking
                  </th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {dayGroups.map((group) => (
              <DayTableSection
                key={group.dayKey}
                group={group}
                panelLayout={panelLayout}
              />
            ))}
            {dailyRows.length > 0 ? (
              <>
                <tr data-testid="forecast-model-switch">
                  <td
                    colSpan={6}
                    className="bg-[var(--background)]/80 px-2 py-3 text-left text-sm text-[var(--muted)]"
                  >
                    {MODEL_SWITCH_LABEL_NL}
                  </td>
                </tr>
                {hasSpread ? (
                  <tr data-testid="forecast-ensemble-label">
                    <td
                      colSpan={6}
                      className="bg-[var(--background)]/60 px-2 pb-3 pt-0 text-left text-xs text-[var(--muted)]"
                    >
                      {ENSEMBLE_SPREAD_LABEL_NL}
                    </td>
                  </tr>
                ) : null}
                {dailyRows.map((day) => (
                  <DailyTableRow
                    key={day.date}
                    day={day}
                    spread={ensembleByDate.get(day.date)}
                    panelLayout={panelLayout}
                  />
                ))}
              </>
            ) : null}
          </tbody>
        </table>
      </div>
      <p className="sr-only">{rowCount} uren weergegeven</p>
      {dailyRows.length > 0 ? <ForecastSourceLine /> : null}
    </div>
  );
}

function DayTableSection({
  group,
  panelLayout,
}: {
  group: ReturnType<typeof groupHourlyByDay>[number];
  panelLayout?: boolean;
}) {
  return (
    <>
      <tr data-testid={`day-separator-${group.dayKey}`}>
        <th
          scope="colgroup"
          colSpan={6}
          className="bg-[var(--background)]/60 px-2 py-2 text-left text-sm font-semibold text-[var(--accent)]"
        >
          {group.dayLabel}
        </th>
      </tr>
      {group.hours.map((hour) => (
        <HourTableRow key={hour.time} hour={hour} panelLayout={panelLayout} />
      ))}
    </>
  );
}

function HourTableRow({
  hour,
  panelLayout,
}: {
  hour: WeatherConditions;
  panelLayout?: boolean;
}) {
  const weather = describeWeather(hour.weatherCode);
  const precip = formatMmNl(hour.precipitation);
  const calm = isWindstil(hour.windSpeed10m);
  const bft = formatWindForceShortNl(hour.windSpeed10m);
  const bftLong = formatWindForceNl(hour.windSpeed10m);
  const compass = windDirectionToCompass(hour.windDirection10m);
  const hasRain = hour.precipitation > 0;

  const windTitle = calm ? "Windstil" : `${bftLong} · ${compass}`;

  return (
    <tr className="border-b border-[var(--border)]/70">
      <td className="py-2 pr-3 tabular-nums">{formatHourlyClock(hour.time)}</td>
      <td className="py-2 pr-3">
        {panelLayout ? (
          <span
            className="inline-flex justify-center"
            title={weather.label}
            aria-label={weather.label}
          >
            <WeatherConditionIcon
              kind={weather.icon}
              isDay={hour.isDay ?? true}
              className="text-[var(--accent)]"
            />
          </span>
        ) : (
          <span className="inline-flex items-center gap-2">
            <WeatherConditionIcon
              kind={weather.icon}
              isDay={hour.isDay ?? true}
              className="text-[var(--accent)]"
            />
            <span>{weather.label}</span>
          </span>
        )}
      </td>
      <td className="py-2 pr-3 font-medium tabular-nums">
        {formatIntegerNl(hour.temperature2m)}°
      </td>
      <td
        className={`py-2 pr-3 tabular-nums ${hasRain ? "font-semibold text-[var(--accent)]" : ""}`}
      >
        {precip}
      </td>
      <td className="py-2 pr-3">
        {panelLayout ? (
          <span className="forecast-panel-wind" title={windTitle}>
            {calm ? null : (
              <IconWindArrow
                className="shrink-0 text-[var(--accent)]"
                directionDeg={hour.windDirection10m}
              />
            )}
            <span className="tabular-nums">{bft}</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5">
            {calm ? null : (
              <IconWindArrow
                className="shrink-0 text-[var(--accent)]"
                directionDeg={hour.windDirection10m}
              />
            )}
            <span className="tabular-nums">
              {calm ? bftLong : `${bftLong} · ${compass}`}
            </span>
          </span>
        )}
      </td>
      <td className="forecast-cloud-col py-2 tabular-nums">{formatPercentNl(hour.cloudCover)}</td>
    </tr>
  );
}


function DailyTableRow({
  day,
  spread,
  panelLayout,
}: {
  day: DailyForecast;
  spread?: EnsembleDaySpread;
  panelLayout?: boolean;
}) {
  const weatherCode = resolveDailyWeatherCode(
    day.weatherCode,
    day.precipitationSum,
    spread?.precipitationChance,
  );
  const weather = describeWeather(weatherCode);
  const reconciledSpread = spread ? reconcileEnsembleDay(spread, day) : undefined;
  const precip = formatMmNl(day.precipitationSum);
  const hasRain = day.precipitationSum > 0;
  const calm = isWindstil(day.windSpeedMax);
  const bft = formatWindForceShortNl(day.windSpeedMax);
  const compass = windDirectionToCompass(day.windDirectionDominant);
  const windLabel = calm ? "Windstil" : `${bft} ${compass}`;
  const minmax = `${formatTempIntegerNl(day.temperatureMin)} / ${formatTempIntegerNl(day.temperatureMax)}`;

  const spreadLine = reconciledSpread ? formatEnsembleSpreadLineNl(reconciledSpread) : null;

  return (
    <>
    <tr
      className={spreadLine ? "" : "border-b border-[var(--border)]/70"}
      data-testid={`forecast-day-row-${day.date}`}
    >
      <td className="forecast-day-date py-2 pr-3 whitespace-nowrap">
        {formatForecastDayNl(day.date)}
      </td>
      <td className="py-2 pr-3">
        <span
          className="inline-flex justify-center"
          title={weather.label}
          aria-label={weather.label}
        >
          <WeatherConditionIcon
            kind={weather.icon}
            isDay
            className="text-[var(--accent)]"
          />
        </span>
      </td>
      <td className="py-2 pr-3 font-medium tabular-nums">
        <span className="forecast-day-minmax whitespace-nowrap" data-testid="forecast-day-minmax">
          {minmax}
        </span>
      </td>
      <td
        className={`forecast-day-precip py-2 pr-3 tabular-nums whitespace-nowrap ${hasRain ? "font-semibold text-[var(--accent)]" : ""}`}
      >
        {precip}
      </td>
      <td className="py-2 pr-3">
        <span
          className="forecast-day-wind inline-flex items-center gap-1 whitespace-nowrap tabular-nums"
          title={calm ? "Windstil" : `${formatWindForceNl(day.windSpeedMax)} · ${compass}`}
          data-testid="forecast-day-wind"
        >
          <span>{windLabel}</span>
        </span>
      </td>
      <td className="forecast-cloud-col py-2 tabular-nums" aria-hidden={panelLayout ? true : undefined}>
        {panelLayout ? null : "—"}
      </td>
    </tr>
    {spreadLine ? (
      <tr
        className="border-b border-[var(--border)]/70"
        data-testid={`forecast-day-spread-${day.date}`}
      >
        <td
          colSpan={6}
          className="forecast-day-spread-cell px-2 pb-2 pt-0 text-left text-[var(--muted)]"
        >
          <span
            className="forecast-day-spread whitespace-nowrap"
            data-testid={`forecast-day-spread-text-${day.date}`}
          >
            {spreadLine}
          </span>
        </td>
      </tr>
    ) : null}
    </>
  );
}

function HourCard({
  hour,
  compact,
}: {
  hour: WeatherConditions;
  compact?: boolean;
}) {
  const weather = describeWeather(hour.weatherCode);
  const precip = formatMmNl(hour.precipitation);
  const hasRain = hour.precipitation > 0;
  const calm = isWindstil(hour.windSpeed10m);
  const windLabel = calm
    ? "Windstil"
    : `${formatWindForceNl(hour.windSpeed10m)} · ${windDirectionToCompass(hour.windDirection10m)}`;

  return (
    <article
      className={`snap-start shrink-0 rounded-lg border border-[var(--border)] bg-[var(--background)]/50 px-3 py-2 ${compact ? "w-28" : ""}`}
    >
      <p className="text-xs font-medium tabular-nums">{formatHourlyClock(hour.time)}</p>
      <div className="mt-1 flex justify-center">
        <WeatherConditionIcon
          kind={weather.icon}
          isDay={hour.isDay ?? true}
          className="text-[var(--accent)]"
        />
      </div>
      <p className="mt-1 text-center text-lg font-bold tabular-nums">
        {formatIntegerNl(hour.temperature2m)}°
      </p>
      <p
        className={`text-center text-xs tabular-nums ${hasRain ? "font-semibold text-[var(--accent)]" : "text-[var(--muted)]"}`}
      >
        {precip}
      </p>
      <p
        className="mt-1 flex items-center justify-center gap-1 whitespace-nowrap text-xs font-medium tabular-nums"
        title={windLabel}
        data-testid="forecast-hour-card-wind"
      >
        {calm ? null : (
          <IconWindArrow
            className="shrink-0 text-[var(--accent)]"
            directionDeg={hour.windDirection10m}
          />
        )}
        <span aria-hidden>{formatWindForceShortNl(hour.windSpeed10m)}</span>
        <span className="sr-only">Wind {windLabel}</span>
      </p>
    </article>
  );
}