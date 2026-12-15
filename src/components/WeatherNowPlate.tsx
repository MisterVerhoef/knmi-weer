import { RAIN_BUCKETS, type PinRainState } from "@/lib/radar/pin-rain";
import {
  formatAmsterdamDayClockNl,
  formatPercentNl,
  formatTempIntegerNl,
  formatWindForceShortNl,
  isWindstil,
  windDirectionToCompass,
} from "@/lib/weather/format";
import type { WeatherForecastResponse } from "@/lib/weather/types";
import { describeWeather, describeWeatherWithPinRain } from "@/lib/weather/weather-code";
import { warningColorLabelNl } from "@/lib/warnings/format";
import type { WarningColor } from "@/lib/warnings/types";

import {
  IconCloud,
  IconDroplet,
  IconWind,
  WeatherConditionIcon,
} from "./icons/WeatherIcons";

type WeatherNowPlateProps = {
  placeName: string;
  forecast: WeatherForecastResponse;
  /** Rain at the pin, sampled from the radar frame pixels (never the model). */
  pinRain: PinRainState | null;
  /** Shared radar moment («t») on screen; the plate then shows its time. */
  sharedMoment?: string | null;
  warningColor?: WarningColor | null;
};

/**
 * «Nu»-neerslag comes from the SAME source the user sees on the map: the radar
 * frame pixel at the pin. A number is a RAIN_BUCKETS index, null is a
 * transparent pixel («0 mm/u»), "unknown" (or no sample yet) is «— mm/u».
 */
function pinRainNowLabel(pinRain: PinRainState | null): string {
  if (!pinRain || pinRain.now === "unknown") {
    return "— mm/u";
  }
  if (pinRain.now === null) {
    return "0 mm/u";
  }
  return RAIN_BUCKETS[pinRain.now]?.label ?? "— mm/u";
}

/**
 * Compact weather plate on the map (mobile only): place, date/time, big
 * temperature with condition, and a wind / radar-rain / cloud row.
 */
export function WeatherNowPlate({
  placeName,
  forecast,
  pinRain,
  sharedMoment = null,
  warningColor = null,
}: WeatherNowPlateProps) {
  const { current } = forecast;
  // De radar op de pin is de waarheid voor «nu»: bij regen op de radarpixel
  // toont de plaat «Regen» met een regenicoon in plaats van het model-icoon.
  const weather = describeWeatherWithPinRain(
    describeWeather(current.weatherCode),
    pinRain?.now,
  );
  const temp = formatTempIntegerNl(current.temperature2m);
  const dateTime = formatAmsterdamDayClockNl(
    sharedMoment ?? new Date().toISOString(),
  );
  const calm = isWindstil(current.windSpeed10m);
  const windLabel = calm
    ? "Windstil"
    : `${formatWindForceShortNl(current.windSpeed10m)} ${windDirectionToCompass(current.windDirection10m)}`;
  const rainLabel = pinRainNowLabel(pinRain);
  const hasCloudCover =
    typeof current.cloudCover === "number" && Number.isFinite(current.cloudCover);

  return (
    <section
      className="plate-panel weather-now-plate"
      aria-label={`Huidig weer in ${placeName}`}
      data-testid="weather-now-plate"
    >
      {/* The e2e "peek bar» lives on the plate now that the sheet peek moved. */}
      <div data-testid="weather-peek-bar">
        <p className="flex min-w-0 items-center gap-1.5 text-[15px] font-bold leading-tight text-[var(--foreground)]">
          <span className="truncate">{placeName}</span>
          {warningColor ? (
            <span
              className={`weather-warning-badge weather-warning-badge--${warningColor} shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold`}
              data-testid="weather-peek-warning"
            >
              {warningColorLabelNl(warningColor)}
            </span>
          ) : null}
        </p>
        <p className="weather-now-plate__date mt-0.5 truncate text-[11.5px] text-[var(--muted)]">
          {dateTime}
        </p>
        <div className="mt-1 flex min-w-0 items-center gap-1.5">
          <p className="weather-now-plate__temp font-bold leading-none tracking-[-0.04em] tabular-nums text-[var(--foreground)]">
            {temp}
          </p>
          <WeatherConditionIcon
            kind={weather.icon}
            isDay={current.isDay ?? true}
            size={30}
            className="shrink-0 text-[var(--accent)]"
          />
        </div>
        <p
          className="mt-1 truncate text-[13px] font-semibold text-[var(--foreground)]"
          data-testid="weather-peek-description"
        >
          {weather.label}
        </p>
        <ul className="weather-now-plate__meta mt-1.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[12px] font-semibold text-[var(--foreground)]">
          <li className="inline-flex items-center gap-1.5">
            <IconWind className="h-3.5 w-3.5 text-[var(--muted)]" />
            <span className="whitespace-nowrap">{windLabel}</span>
          </li>
          <li
            className="inline-flex items-center gap-1.5"
            data-testid="weather-now-plate-rain"
          >
            {/* Druppel (geen zon) in alle states: droog, bucket of onbekend. */}
            <IconDroplet className="h-3.5 w-3.5 text-[var(--muted)]" />
            <span className="whitespace-nowrap tabular-nums">{rainLabel}</span>
          </li>
          {hasCloudCover ? (
            <li className="inline-flex items-center gap-1.5">
              <IconCloud className="h-3.5 w-3.5 text-[var(--muted)]" />
              <span className="whitespace-nowrap tabular-nums">
                {formatPercentNl(current.cloudCover)}
              </span>
            </li>
          ) : null}
        </ul>
        {typeof pinRain?.now === "number" ? (
          <p className="sr-only">Het regent nu op de radar in {placeName}.</p>
        ) : pinRain && pinRain.now === null ? (
          <p className="sr-only">Droog op de radar in {placeName}.</p>
        ) : null}
      </div>
    </section>
  );
}
