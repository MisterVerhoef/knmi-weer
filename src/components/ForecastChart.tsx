import { useMemo } from "react";

import { formatIntegerNl, formatOneDecimalNl } from "@/lib/weather/format";
import {
  chartDayBoundaryMarkers,
  chartSixHourTickIndices,
  takeNextHours,
} from "@/lib/weather/hourly";
import type { WeatherConditions } from "@/lib/weather/types";

type ForecastChartProps = {
  hourly: WeatherConditions[];
};

const WIDTH = 720;
const HEIGHT = 168;
const PAD = { top: 28, right: 12, bottom: 40, left: 34 };

export function ForecastChart({ hourly }: ForecastChartProps) {
  const slice = useMemo(() => takeNextHours(hourly, Math.min(hourly.length, 84)), [hourly]);

  const chart = useMemo(() => {
    const temps = slice.map((h) => h.temperature2m);
    const precips = slice.map((h) => h.precipitation);
    const tempMin = Math.min(...temps);
    const tempMax = Math.max(...temps);
    const tempRange = Math.max(tempMax - tempMin, 1);
    const maxPrecip = Math.max(...precips, 0.1);

    const innerW = WIDTH - PAD.left - PAD.right;
    const innerH = HEIGHT - PAD.top - PAD.bottom;
    const barW = innerW / Math.max(slice.length, 1);

    const yForTemp = (t: number) =>
      PAD.top + innerH - ((t - tempMin) / tempRange) * (innerH - 20) - 10;

    const points = temps.map((t, i) => ({
      x: PAD.left + (i + 0.5) * barW,
      y: yForTemp(t),
      t,
    }));

    const tempPath =
      points.length > 0
        ? points
            .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
            .join(" ")
        : "";

    const precipRects = precips.map((p, i) => {
      const x = PAD.left + i * barW + barW * 0.15;
      const w = barW * 0.7;
      const h = (p / maxPrecip) * (innerH * 0.32);
      const y = PAD.top + innerH - h;
      return { x, y, w, h, p };
    });

    let minIdx = 0;
    let maxIdx = 0;
    temps.forEach((t, i) => {
      if (t < temps[minIdx]!) minIdx = i;
      if (t > temps[maxIdx]!) maxIdx = i;
    });

    const sixHourTicks = chartSixHourTickIndices(slice);
    const dayBoundaries = chartDayBoundaryMarkers(slice);

    return {
      temps,
      precips,
      tempPath,
      precipRects,
      tempMin,
      tempMax,
      points,
      minIdx,
      maxIdx,
      sixHourTicks,
      dayBoundaries,
      barW,
      innerH,
    };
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
        Temperatuurverloop en neerslag voor de komende uren
      </figcaption>
      <div className="mb-2 flex flex-wrap items-center gap-3 text-xs text-[var(--muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block h-2.5 w-2.5 rounded-sm bg-[var(--accent)]"
            aria-hidden
          />
          Temperatuur (°C)
        </span>
        <span
          className="inline-flex items-center gap-1.5"
          data-testid="forecast-chart-precip-legend"
        >
          <span
            className="inline-block h-3 w-2 rounded-sm bg-[var(--accent)] opacity-30"
            aria-hidden
          />
          Neerslag (mm)
        </span>
      </div>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-auto w-full min-w-[320px] text-[var(--foreground)]"
        role="img"
        aria-hidden
      >
        <text
          x={PAD.left - 6}
          y={chart.points[chart.minIdx]?.y ?? PAD.top}
          textAnchor="end"
          className="fill-[var(--muted)] text-[11px]"
        >
          {formatIntegerNl(chart.tempMin)}°
        </text>
        <text
          x={PAD.left - 6}
          y={chart.points[chart.maxIdx]?.y ?? PAD.top}
          textAnchor="end"
          className="fill-[var(--muted)] text-[11px]"
        >
          {formatIntegerNl(chart.tempMax)}°
        </text>

        {chart.precipRects.map((rect, i) => (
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

        {chart.dayBoundaries.map((marker) => {
          const x = PAD.left + marker.index * chart.barW;
          return (
            <g key={marker.dayKey}>
              <line
                x1={x}
                x2={x}
                y1={PAD.top}
                y2={PAD.top + chart.innerH}
                className="stroke-[var(--border)]"
                strokeWidth={1}
              />
              <text
                x={x + 3}
                y={PAD.top - 8}
                className="fill-[var(--accent)] text-[11px] font-medium"
              >
                {marker.label}
              </text>
            </g>
          );
        })}

        {chart.tempPath ? (
          <path
            d={chart.tempPath}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ) : null}

        {chart.points.map((p, i) => {
          if (i !== chart.minIdx && i !== chart.maxIdx) return null;
          return (
            <text
              key={`${slice[i]?.time}-peak`}
              x={p.x}
              y={p.y - 6}
              textAnchor="middle"
              className="fill-[var(--foreground)] text-[11px] font-semibold"
            >
              {formatIntegerNl(p.t)}°
            </text>
          );
        })}

        {chart.sixHourTicks.map((index) => {
          const time = slice[index]?.time ?? "";
          const match = time.match(/T(\d{2}:\d{2})/);
          const label = match?.[1] ?? "";
          const x = PAD.left + (index + 0.5) * chart.barW;
          return (
            <text
              key={time}
              x={x}
              y={HEIGHT - 10}
              textAnchor="middle"
              className="fill-[var(--muted)] text-[11px] tabular-nums"
            >
              {label}
            </text>
          );
        })}
      </svg>

      <table className="sr-only">
        <caption>Temperatuurverloop en neerslag (tekstalternatief)</caption>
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
              <td>{formatIntegerNl(chart.temps[i] ?? 0)}</td>
              <td>{formatOneDecimalNl(chart.precips[i] ?? 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}