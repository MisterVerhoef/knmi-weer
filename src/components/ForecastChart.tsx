import { useMemo } from "react";

import { roundToOneDecimal } from "@/lib/weather/format";
import { takeNextHours } from "@/lib/weather/hourly";
import type { WeatherConditions } from "@/lib/weather/types";

type ForecastChartProps = {
  hourly: WeatherConditions[];
};

const WIDTH = 480;
const HEIGHT = 120;
const PAD = { top: 12, right: 8, bottom: 24, left: 8 };

export function ForecastChart({ hourly }: ForecastChartProps) {
  const slice = useMemo(() => takeNextHours(hourly), [hourly]);

  const { temps, precips, tempPath, precipRects } =
    useMemo(() => {
      const temps = slice.map((h) => h.temperature2m);
      const precips = slice.map((h) => h.precipitation);
      const tempMin = Math.min(...temps);
      const tempMax = Math.max(...temps);
      const tempRange = Math.max(tempMax - tempMin, 1);
      const maxPrecip = Math.max(...precips, 0.1);

      const innerW = WIDTH - PAD.left - PAD.right;
      const innerH = HEIGHT - PAD.top - PAD.bottom;
      const barW = innerW / Math.max(slice.length, 1);

      const points = temps.map((t, i) => {
        const x = PAD.left + (i + 0.5) * barW;
        const y =
          PAD.top + innerH - ((t - tempMin) / tempRange) * (innerH - 16) - 8;
        return { x, y };
      });

      const tempPath =
        points.length > 0
          ? points
              .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
              .join(" ")
          : "";

      const precipRects = precips.map((p, i) => {
        const x = PAD.left + i * barW + barW * 0.15;
        const w = barW * 0.7;
        const h = (p / maxPrecip) * (innerH * 0.35);
        const y = PAD.top + innerH - h;
        return { x, y, w, h, p };
      });

      return { temps, precips, tempPath, precipRects };
    }, [slice]);

  if (slice.length === 0) {
    return null;
  }

  return (
    <figure
      className="w-full overflow-x-auto"
      data-testid="forecast-chart"
      aria-labelledby="forecast-chart-caption"
    >
      <figcaption id="forecast-chart-caption" className="sr-only">
        Temperatuurverloop en neerslag voor de komende 48 uur
      </figcaption>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-auto w-full min-w-[280px] text-[var(--foreground)]"
        role="img"
        aria-hidden
      >
        {precipRects.map((rect, i) => (
          <rect
            key={slice[i]?.time ?? i}
            x={rect.x}
            y={rect.y}
            width={rect.w}
            height={Math.max(rect.h, 0)}
            className="fill-[var(--accent)] opacity-30"
            rx={1}
          />
        ))}
        {tempPath ? (
          <path
            d={tempPath}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ) : null}
      </svg>

      <table className="sr-only">
        <caption>48-uurs temperatuur en neerslag (tekstalternatief)</caption>
        <thead>
          <tr>
            <th scope="col">Tijd</th>
            <th scope="col">Temperatuur (°C)</th>
            <th scope="col">Neerslag (mm)</th>
          </tr>
        </thead>
        <tbody>
          {slice.map((h, i) => (
            <tr key={h.time}>
              <td>{h.time}</td>
              <td>{Math.round(temps[i] ?? 0)}</td>
              <td>{roundToOneDecimal(precips[i] ?? 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}