"use client";

import { useState } from "react";

import {
  ATMOSPHERE_TEMP_STOPS,
  buildAtmosphereTempGradient,
} from "@/lib/atmosphere/samples";
import {
  CLOUD_COVER_STOPS,
  buildCloudCoverGradient,
} from "@/lib/clouds/samples";
import {
  buildRadarLegendGradient,
  RADAR_LEGEND_STOPS,
} from "@/lib/radar/legend";

type RainRadarLegendProps = {
  mapFirst?: boolean;
  /** Atmosphere layer on: also show the °C colour scale of the wind arrows. */
  atmosphereOn?: boolean;
  /** Cloud cover layer on: also show the Bewolking (%) scale. */
  cloudsOn?: boolean;
  /** When false, hide the mm/u scale (D6: only when rain is in view or at the pin). */
  showPrecipLegend?: boolean;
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

/** Compact % scale matching the cloud-cell colours (thin → overcast). */
function LegendClouds({ compact }: { compact?: boolean }) {
  const gradient = buildCloudCoverGradient();
  return (
    <div className="flex flex-col gap-0.5" data-testid="clouds-legend">
      <span
        className={`font-medium text-[var(--foreground)] ${compact ? "text-[10px]" : "text-xs"}`}
      >
        Bewolking (%)
      </span>
      <div
        className={`cloud-cover-scale w-full rounded-sm border border-[var(--border)] ${compact ? "h-2.5" : "h-3"}`}
        style={{ backgroundImage: gradient }}
        role="img"
        aria-label="Kleurlegenda bewolking van 0 tot 100 procent"
      />
      <ul
        className={`flex justify-between gap-0.5 leading-tight text-[var(--muted)] ${compact ? "text-[10px]" : "text-[11px]"}`}
      >
        {CLOUD_COVER_STOPS.map((stop) => (
          <li key={stop} className="tabular-nums">
            {stop}
          </li>
        ))}
      </ul>
    </div>
  );
}

function LegendFull({
  compact,
  atmosphereOn,
  cloudsOn,
}: {
  compact?: boolean;
  atmosphereOn?: boolean;
  cloudsOn?: boolean;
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
      {cloudsOn ? <LegendClouds compact={compact} /> : null}
    </>
  );
}

export function RainRadarLegend({
  mapFirst,
  atmosphereOn,
  cloudsOn,
  showPrecipLegend = true,
}: RainRadarLegendProps) {
  const [open, setOpen] = useState(false);
  const gradient = buildRadarLegendGradient();
  const layerLegendsOnly = !showPrecipLegend && (atmosphereOn || cloudsOn);

  if (!mapFirst) {
    if (!showPrecipLegend && !layerLegendsOnly) {
      return null;
    }
    return (
      <figure className="flex flex-col gap-2" data-testid="rain-radar-legend">
        {showPrecipLegend ? (
          <LegendFull atmosphereOn={atmosphereOn} cloudsOn={cloudsOn} />
        ) : (
          <>
            {atmosphereOn ? <LegendAtmosphere /> : null}
            {cloudsOn ? <LegendClouds /> : null}
          </>
        )}
      </figure>
    );
  }

  if (!showPrecipLegend && !layerLegendsOnly) {
    return null;
  }

  return (
    <figure className="flex flex-col gap-2" data-testid="rain-radar-legend">
      <div className="hidden lg:contents">
        {showPrecipLegend ? (
          <LegendFull atmosphereOn={atmosphereOn} cloudsOn={cloudsOn} />
        ) : (
          <>
            {atmosphereOn ? <LegendAtmosphere /> : null}
            {cloudsOn ? <LegendClouds /> : null}
          </>
        )}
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
            {showPrecipLegend ? (
              <LegendFull compact atmosphereOn={atmosphereOn} cloudsOn={cloudsOn} />
            ) : (
              <>
                {atmosphereOn ? <LegendAtmosphere compact /> : null}
                {cloudsOn ? <LegendClouds compact /> : null}
              </>
            )}
          </>
        ) : (
          <div className="flex items-center gap-2">
            {/* Bij twee schalen (neerslag + bewolking) staan ze verticaal
                gestapeld, zodat de rij met de Legenda-knop in de
                legendacel past zonder over de modelknop te lopen. */}
            <div className="flex w-14 shrink-0 flex-col gap-1">
              {showPrecipLegend ? (
                <div
                  className="rain-radar-legend-strip h-2 w-full shrink-0 rounded-sm border border-[var(--border)]"
                  style={{ background: gradient }}
                  role="img"
                  aria-hidden
                  data-testid="rain-radar-legend-strip"
                />
              ) : null}
              {cloudsOn ? (
                <div
                  className="cloud-cover-scale rain-radar-legend-clouds-strip h-2 w-full shrink-0 rounded-sm border border-[var(--border)]"
                  style={{ backgroundImage: buildCloudCoverGradient() }}
                  role="img"
                  aria-label="Kleurlegenda bewolking van 0 tot 100 procent"
                  data-testid="rain-radar-legend-clouds-strip"
                />
              ) : null}
            </div>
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