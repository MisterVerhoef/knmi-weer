import { describeWeather } from "@/lib/weather/weather-code";
import { formatIntegerNl } from "@/lib/weather/format";
import { warningColorLabelNl } from "@/lib/warnings/format";
import type { WarningColor } from "@/lib/warnings/types";
import type { WeatherForecastResponse } from "@/lib/weather/types";

import { WeatherConditionIcon } from "../icons/WeatherIcons";

type WeatherPeekBarProps = {
  placeName: string;
  forecast: WeatherForecastResponse;
  warningColor?: WarningColor | null;
};

export function WeatherPeekBar({ placeName, forecast, warningColor }: WeatherPeekBarProps) {
  const weather = describeWeather(forecast.current.weatherCode);
  const temp = formatIntegerNl(forecast.current.temperature2m);

  return (
    <div
      className="flex min-h-[5.5rem] w-full items-center gap-3 px-4 py-3"
      data-testid="weather-peek-bar"
    >
      <p className="text-3xl font-bold tabular-nums tracking-tight">
        {temp}
        <span className="text-xl font-semibold text-[var(--muted)]">°C</span>
      </p>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 truncate text-sm font-semibold text-[var(--foreground)]">
          <span className="truncate">{placeName}</span>
          {warningColor ? (
            <span
              className={`weather-warning-badge weather-warning-badge--${warningColor} shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold`}
              data-testid="weather-peek-warning"
            >
              {warningColorLabelNl(warningColor)}
            </span>
          ) : null}
        </p>
        <p
          className="flex items-center gap-1.5 truncate text-sm text-[var(--muted)]"
          data-testid="weather-peek-description"
        >
          <WeatherConditionIcon
            kind={weather.icon}
            isDay={forecast.current.isDay ?? true}
            className="shrink-0 text-[var(--accent)]"
          />
          <span>{weather.label}</span>
        </p>
      </div>
    </div>
  );
}