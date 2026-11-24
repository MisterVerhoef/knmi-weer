"use client";

import { MODEL_GRID_LABEL } from "@/lib/model-grid/constants";
import { formatAmsterdamClock } from "@/lib/weather/format";

export type ModelLayerStatus = "off" | "loading" | "ready" | "unavailable";

type ModelLayerToggleProps = {
  on: boolean;
  status: ModelLayerStatus;
  /** Valid time of the shown hour (ISO), when ready. */
  validTime: string | null;
  /** Screen-reader summary of the visible values (range, hour, source). */
  summary: string | null;
  onToggle: () => void;
  compact?: boolean;
};

/**
 * Switch for the "Verwachting (model)" layer plus its caption. The caption
 * names it as a model forecast (HARMONIE via Open-Meteo), separate from the
 * KNMI measurements (station bubbles) and the radar.
 */
export function ModelLayerToggle({
  on,
  status,
  validTime,
  summary,
  onToggle,
  compact,
}: ModelLayerToggleProps) {
  const text = compact ? "text-[11px]" : "text-xs";
  return (
    <div
      className={`flex flex-wrap items-center gap-x-2 gap-y-1 ${text} ${compact ? "max-lg:shrink-0" : ""}`}
      data-testid="model-layer"
    >
      <button
        type="button"
        className="focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] px-2 py-1 font-medium"
        aria-pressed={on}
        aria-describedby="model-layer-caption"
        onClick={onToggle}
        data-testid="model-layer-toggle"
      >
        <span className="model-layer-swatch" aria-hidden>
          7°
        </span>
        {MODEL_GRID_LABEL}
      </button>
      <span
        id="model-layer-caption"
        className={`min-w-0 text-[var(--muted)] ${compact ? "max-lg:hidden" : ""}`}
        data-testid="model-layer-caption"
      >
        {!on
          ? compact
            ? null
            : "Temperatuur volgens het weermodel (uit)"
          : status === "loading"
            ? "Modelverwachting laden…"
            : status === "unavailable"
              ? "Modelverwachting tijdelijk niet beschikbaar"
              : `HARMONIE · ${validTime ? formatAmsterdamClock(validTime) : "–"} · geen meting`}
      </span>
      <span className="sr-only" role="status" data-testid="model-layer-summary">
        {on && status === "ready" && summary ? summary : ""}
      </span>
    </div>
  );
}
