"use client";

import { useEffect, useRef, useState } from "react";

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
  RADAR_LEGEND_TICKS,
} from "@/lib/radar/legend";

type RainRadarLegendProps = {
  mapFirst?: boolean;
  /** Atmosphere layer on: also show the °C colour scale of the wind arrows. */
  atmosphereOn?: boolean;
  /** Cloud cover layer on: also show the Bewolking (%) scale. */
  cloudsOn?: boolean;
  /**
   * The radar currently shows rain. Mobile map-first hides the whole mm/u
   * scale when dry; desktop always shows it (default true).
   */
  rain?: boolean;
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

/** Tick labels under the rain bar, at the real bucket boundaries (0/50/75/100%). */
function LegendRainTicks({ compact }: { compact?: boolean }) {
  return (
    <div
      className={`radar-legend-labels ${compact ? "radar-legend-labels--compact" : ""}`}
      aria-hidden="true"
    >
      {RADAR_LEGEND_TICKS.map((tick) => (
        <span
          key={tick.label}
          className="radar-legend-tick tabular-nums"
          data-at={tick.at}
          style={{ left: `${tick.at}%` }}
        >
          {tick.label}
        </span>
      ))}
    </div>
  );
}

/**
 * Inline mm/u scale of the mobile radar card (mockup style): «mm/u» label
 * left, 8px bar with the KNMI palette, ticks at the real bucket boundaries.
 */
export function RainRadarRainScale() {
  const gradient = buildRadarLegendGradient();
  return (
    <div className="radar-legend" data-testid="rain-radar-legend-scale">
      <span className="radar-legend-title">mm/u</span>
      <div className="radar-legend-main">
        <div
          className="radar-legend-bar"
          style={{ background: gradient }}
          role="img"
          aria-label="Kleurlegenda neerslagintensiteit in millimeter per uur, van 0 tot meer dan 40"
        />
        <LegendRainTicks compact />
      </div>
    </div>
  );
}

function LegendFull({
  compact,
  atmosphereOn,
  cloudsOn,
  rain = true,
}: {
  compact?: boolean;
  atmosphereOn?: boolean;
  cloudsOn?: boolean;
  rain?: boolean;
}) {
  const gradient = buildRadarLegendGradient();
  return (
    <>
      {rain ? (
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
          <LegendRainTicks compact={compact} />
        </>
      ) : null}
      {atmosphereOn ? <LegendAtmosphere compact={compact} /> : null}
      {cloudsOn ? <LegendClouds compact={compact} /> : null}
    </>
  );
}

export function RainRadarLegend({
  mapFirst,
  atmosphereOn,
  cloudsOn,
  rain = true,
}: RainRadarLegendProps) {
  const [open, setOpen] = useState(false);
  const gradient = buildRadarLegendGradient();
  const figureRef = useRef<HTMLElement>(null);

  // D6-03c: op korte schermen is de radarbalk (max-height + overflow-y) de
  // scrollcontainer. Bij het openen van de legenda renderet het paneel onder
  // het zichtbare deel van de balk — scroll de balk dan precies ver genoeg om
  // het hele legendapaneel in beeld te brengen (de kaart zelf beweegt niet).
  // Bij sluiten zet de balk de scroll terug naar boven.
  useEffect(() => {
    const figure = figureRef.current;
    if (!mapFirst || !figure) {
      return;
    }
    // Zoek de eerste intern scrollende voorouder (de radarbalk). Bij een balk
    // zonder interne scroll (tallere schermen) verandert er niets.
    let card: HTMLElement | null = figure.parentElement;
    while (card && card !== document.body) {
      const overflowY = getComputedStyle(card).overflowY;
      if (
        (overflowY === "auto" || overflowY === "scroll") &&
        card.scrollHeight > card.clientHeight
      ) {
        break;
      }
      card = card.parentElement;
    }
    if (!card || card === document.body) {
      return;
    }
    if (!open) {
      card.scrollTop = 0;
      return;
    }
    const cardRect = card.getBoundingClientRect();
    const legendRect = figure.getBoundingClientRect();
    if (legendRect.height > card.clientHeight) {
      // Paneel hoger dan de balk: bovenaan uitlijnen.
      card.scrollTop += legendRect.top - cardRect.top;
    } else if (legendRect.bottom > cardRect.bottom) {
      card.scrollTop += legendRect.bottom - cardRect.bottom;
    } else if (legendRect.top < cardRect.top) {
      card.scrollTop += legendRect.top - cardRect.top;
    }
  }, [open, mapFirst]);

  if (!mapFirst) {
    return (
      <figure className="flex flex-col gap-2" data-testid="rain-radar-legend">
        <LegendFull atmosphereOn={atmosphereOn} cloudsOn={cloudsOn} rain={rain} />
      </figure>
    );
  }

  // Dry radar: no mm/u scale at all (and no «Legenda» button for it); the
  // atmosphere/clouds scales keep their own behaviour.
  const showLegendToggle = rain || Boolean(atmosphereOn) || Boolean(cloudsOn);

  return (
    <figure ref={figureRef} className="flex flex-col gap-2" data-testid="rain-radar-legend">
      <div className="hidden lg:contents">
        <LegendFull atmosphereOn={atmosphereOn} cloudsOn={cloudsOn} rain={rain} />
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
            <LegendFull
              compact
              atmosphereOn={atmosphereOn}
              cloudsOn={cloudsOn}
              rain={rain}
            />
          </>
        ) : (
          <>
            {showLegendToggle ? (
              <div className="flex items-center gap-2">
                {rain || cloudsOn ? (
                  <div className="flex w-14 shrink-0 flex-col gap-1">
                    {rain ? (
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
                ) : null}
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
            ) : null}
          </>
        )}
      </div>
    </figure>
  );
}
