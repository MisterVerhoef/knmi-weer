"use client";

import {
  ATMOSPHERE_HEIGHT_LEVELS,
  ATMOSPHERE_LABEL,
  ATMOSPHERE_PRESSURE_LEVELS,
  atmosphereLevelById,
  atmosphereLevelCaption,
  type AtmosphereLevel,
} from "@/lib/atmosphere/constants";
import { formatModelHourNl } from "@/lib/weather/format";

export type AtmosphereLayerStatus = "off" | "loading" | "ready" | "unavailable";

type AtmosphereToggleProps = {
  on: boolean;
  status: AtmosphereLayerStatus;
  levelId: string;
  validTime: string | null;
  onToggle: () => void;
  onLevelChange: (levelId: string) => void;
  mapFirst?: boolean;
};

function optionLabel(level: AtmosphereLevel): string {
  return `${level.shortLabel} · ${level.domainLabel}`;
}

export function AtmosphereToggle({
  on,
  status,
  levelId,
  validTime,
  onToggle,
  onLevelChange,
  mapFirst,
}: AtmosphereToggleProps) {
  const level = atmosphereLevelById(levelId);
  const hour = on && status === "ready" && validTime ? formatModelHourNl(validTime) : null;
  const levelCaption = on && status === "ready" && level ? atmosphereLevelCaption(level) : null;
  const caption = !on
    ? "Wind en temperatuur op hoogte"
    : status === "loading"
      ? "Atmosfeer laden…"
      : status === "unavailable"
        ? "Atmosfeer tijdelijk niet beschikbaar"
        : level
          ? atmosphereLevelCaption(level)
          : "";

  return (
    <div
      className={`atmosphere-layer flex items-center gap-x-2 gap-y-1 text-xs ${mapFirst ? "atmosphere-layer--map-first max-lg:flex-nowrap" : "flex-wrap"}`}
      data-testid="atmosphere-layer"
    >
      <button
        type="button"
        className={`atmosphere-layer-toggle focus-ring ${mapFirst ? "glass-chip" : ""}`}
        aria-pressed={on}
        aria-describedby="atmosphere-layer-caption"
        aria-label={hour ? `${ATMOSPHERE_LABEL}, ${hour}` : undefined}
        onClick={onToggle}
        data-testid="atmosphere-toggle"
      >
        <span className="atmosphere-layer-toggle__check" aria-hidden>
          ✓
        </span>
        <span data-testid="atmosphere-toggle-label">
          {ATMOSPHERE_LABEL}
          {hour ? (
            <span className={`tabular-nums ${mapFirst ? "max-lg:hidden" : ""}`}>
              {" "}
              {hour}
            </span>
          ) : null}
        </span>
      </button>
      {/* Settings of a layer that is off stay hidden; the pill remains so the
          layer can be turned back on. */}
      {on ? (
        <label className="atmosphere-level-label">
          <span className="sr-only">Hoogte of drukvlak</span>
          <select
            className="atmosphere-level-select focus-ring"
            value={levelId}
            onChange={(event) => onLevelChange(event.target.value)}
            data-testid="atmosphere-level"
            aria-label="Hoogte of drukvlak van de atmosfeerlaag"
          >
            <optgroup label="NL-model (2 km)">
              {ATMOSPHERE_HEIGHT_LEVELS.map((item) => (
                <option key={item.id} value={item.id}>
                  {optionLabel(item)}
                </option>
              ))}
            </optgroup>
            <optgroup label="5,5 km-model">
              {ATMOSPHERE_PRESSURE_LEVELS.map((item) => (
                <option key={item.id} value={item.id}>
                  {optionLabel(item)}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
      ) : null}
      <span
        id="atmosphere-layer-caption"
        className={`min-w-0 text-[var(--muted)] ${
          mapFirst ? "max-lg:hidden" : ""
        } ${levelCaption ? "lg:hidden" : ""}`}
        data-testid="atmosphere-caption"
      >
        {caption}
      </span>
    </div>
  );
}
