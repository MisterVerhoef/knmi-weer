"use client";

import { MODEL_GRID_ZOOM_HINT } from "@/lib/model-grid/constants";
import { formatAmsterdamClock } from "@/lib/weather/format";

export type ModelLayerStatus = "off" | "loading" | "ready" | "unavailable";

type ModelLayerToggleProps = {
  on: boolean;
  status: ModelLayerStatus;
  /** Valid time of the shown hour (ISO), when ready. */
  validTime: string | null;
  /** Screen-reader summary of the visible values (range, hour, source). */
  summary: string | null;
  /** Layer on, but hidden because the map is zoomed in too far. */
  zoomHidden: boolean;
  onToggle: () => void;
  /** Map-first chrome: pill sits top-right in the radar bar on mobile. */
  mapFirst?: boolean;
};

/**
 * Switch for the "Verwachting (model)" layer. The pill itself shows the state
 * (filled accent + check when on) and the model hour ("Model 13:00"); the
 * caption names it as a model forecast (HARMONIE via Open-Meteo), separate
 * from the KNMI measurements (station bubbles) and the radar.
 */
export function ModelLayerToggle({
  on,
  status,
  validTime,
  summary,
  zoomHidden,
  onToggle,
  mapFirst,
}: ModelLayerToggleProps) {
  const hour = on && status === "ready" && validTime ? formatAmsterdamClock(validTime) : null;
  const caption = !on
    ? "Temperatuur volgens het weermodel"
    : status === "loading"
      ? "Modelverwachting laden…"
      : status === "unavailable"
        ? "Modelverwachting tijdelijk niet beschikbaar"
        : zoomHidden
          ? MODEL_GRID_ZOOM_HINT
          : "HARMONIE-uurwaarde · geen meting";
  return (
    <div
      className={`model-layer flex flex-wrap items-center gap-x-2 gap-y-1 text-xs ${mapFirst ? "model-layer--map-first" : ""}`}
      data-testid="model-layer"
    >
      <button
        type="button"
        className="model-layer-toggle focus-ring"
        aria-pressed={on}
        aria-describedby="model-layer-caption"
        onClick={onToggle}
        data-testid="model-layer-toggle"
      >
        <span className="model-layer-toggle__check" aria-hidden>
          ✓
        </span>
        <span className="model-layer-swatch" aria-hidden>
          7°
        </span>
        {on ? (
          <span data-testid="model-layer-toggle-label">
            <span className={mapFirst ? "max-lg:hidden" : undefined}>Verwachting </span>
            {mapFirst ? <span className="lg:hidden">Model</span> : null}
            <span className={mapFirst ? "max-lg:hidden" : undefined}>(model)</span>
            {hour ? <span className="tabular-nums"> {hour}</span> : null}
          </span>
        ) : (
          <span data-testid="model-layer-toggle-label">
            {mapFirst ? (
              <>
                <span className="max-lg:hidden">Verwachting (model)</span>
                <span className="lg:hidden">Modelverwachting</span>
              </>
            ) : (
              "Verwachting (model)"
            )}
          </span>
        )}
      </button>
      <span
        id="model-layer-caption"
        className={`min-w-0 text-[var(--muted)] ${mapFirst ? "max-lg:hidden" : ""}`}
        data-testid="model-layer-caption"
      >
        {caption}
      </span>
      <span className="sr-only" role="status" data-testid="model-layer-summary">
        {on && status === "ready" && summary
          ? zoomHidden
            ? `${MODEL_GRID_ZOOM_HINT}.`
            : summary
          : ""}
      </span>
    </div>
  );
}
