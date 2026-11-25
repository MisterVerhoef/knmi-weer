"use client";

import { useState } from "react";

import {
  ATMOSPHERE_TEMP_STOPS,
  buildAtmosphereTempGradient,
} from "@/lib/atmosphere/samples";
import {
  buildRadarLegendGradient,
  RADAR_LEGEND_STOPS,
} from "@/lib/radar/legend";

type RainRadarLegendProps = {
  mapFirst?: boolean;
  /** Atmosphere layer on: also show the °C colour scale of the wind arrows. */
  atmosphereOn?: boolean;
};

/** Compact °C scale matching the atmosphere arrow colours (blue → red). */
function LegendAtmosphere({ compact }: { compact?: boolean }) {
  const gradient = buildAtmosphereTempGradient();
  return (
    <div className="flex flex-col gap-0.5" data-testid="atmosphere-legend">
      <span
        className={`font-medium text-[var(--foreground)] ${compact ? "text-[10px]" : "text-xs"}`}
      >
        Temperatuur op hoogte (°C)
      </span>
      <div
        className={`w-full rounded-sm border border-[var(--border)] ${compact ? "h-2.5" : "h-3"}`}
        style={{ background: gradient }}
        role="img"
        aria-label="Kleurlegenda temperatuur op hoogte van min 10 tot 22 graden Celsius"
      />
      <ul
        className={`flex justify-between gap-0.5 leading-tight text-[var(--muted)] ${compact ? "text-[10px]" : "text-[11px]"}`}
      >
        {ATMOSPHERE_TEMP_STOPS.map((stop) => (
          <li key={stop.t} className="tabular-nums">
            {stop.t}
          </li>
        ))}
      </ul>
    </div>
  );
}

function LegendFull({
  compact,
  atmosphereOn,
}: {
  compact?: boolean;
  atmosphereOn?: boolean;
}) {
  const gradient = buildRadarLegendGradient();
  return (
    <>
      <figcaption
        className={`font-medium text-[var(--foreground)] ${compact ? "text-xs" : "text-sm"}`}
      >
        Neerslagintensiteit (mm/u)
      </figcaption>
      <div
        className={`w-full rounded-sm border border-[var(--border)] ${compact ? "h-2.5" : "h-4"}`}
        style={{ background: gradient }}
        role="img"
        aria-label="Kleurlegenda neerslag van 0 tot meer dan 40 millimeter per uur"
      />
      <ul
        className={`flex justify-between gap-0.5 leading-tight text-[var(--muted)] ${compact ? "text-[10px]" : "text-[12px]"}`}
      >
        {(compact
          ? RADAR_LEGEND_STOPS.filter(
              (_, index) =>
                index % 2 === 0 || index === RADAR_LEGEND_STOPS.length - 1,
            )
          : RADAR_LEGEND_STOPS
        ).map((stop) => (
          <li key={stop.label} className="tabular-nums">
            {stop.label}
          </li>
        ))}
      </ul>
      {atmosphereOn ? <LegendAtmosphere compact={compact} /> : null}
    </>
  );
}

export function RainRadarLegend({ mapFirst, atmosphereOn }: RainRadarLegendProps) {
  const [open, setOpen] = useState(false);
  const gradient = buildRadarLegendGradient();

  if (!mapFirst) {
    return (
      <figure className="flex flex-col gap-2" data-testid="rain-radar-legend">
        <LegendFull atmosphereOn={atmosphereOn} />
      </figure>
    );
  }

  return (
    <figure className="flex flex-col gap-2" data-testid="rain-radar-legend">
      <div className="hidden lg:contents">
        <LegendFull atmosphereOn={atmosphereOn} />
      </div>
      <div className="flex flex-col gap-1.5 lg:hidden">
        {open ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium">Legenda</span>
              <button
                type="button"
                className="focus-ring inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--background)] px-3 text-xs font-medium"
                onClick={() => setOpen(false)}
                aria-expanded
              >
                Sluiten
              </button>
            </div>
            <LegendFull compact atmosphereOn={atmosphereOn} />
          </>
        ) : (
          <div className="flex items-center gap-2">
            <div
              className="rain-radar-legend-strip h-2 min-w-0 flex-1 rounded-sm border border-[var(--border)]"
              style={{ background: gradient }}
              role="img"
              aria-hidden
            />
            <button
              type="button"
              className="focus-ring inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--background)] px-3 text-xs font-medium"
              onClick={() => setOpen(true)}
              aria-expanded={false}
              data-testid="rain-radar-legend-toggle"
            >
              Legenda
            </button>
          </div>
        )}
      </div>
    </figure>
  );
}