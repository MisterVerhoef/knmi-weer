"use client";

import {
  CLOUD_BANDS,
  CLOUDS_LABEL,
  cloudBandById,
  cloudBandCaption,
  type CloudBand,
} from "@/lib/clouds/constants";
import { useMediaQuery } from "@/lib/use-media-query";
import { formatModelHourNl } from "@/lib/weather/format";

export type CloudsLayerStatus = "off" | "loading" | "ready" | "unavailable";

type CloudsToggleProps = {
  on: boolean;
  status: CloudsLayerStatus;
  bandId: string;
  validTime: string | null;
  onToggle: () => void;
  onBandChange: (bandId: string) => void;
  mapFirst?: boolean;
};

export function CloudsToggle({
  on,
  status,
  bandId,
  validTime,
  onToggle,
  onBandChange,
  mapFirst,
}: CloudsToggleProps) {
  const band = cloudBandById(bandId);
  // Op smalle schermen (max-lg, oa. de map-first radarbalk) passen de korte
  // bandlabels in de select; op desktop (>= lg) de volledige namen.
  const isDesktopLayout = useMediaQuery("(min-width: 1024px)");
  const bandOptionLabel = (item: CloudBand) =>
    isDesktopLayout ? item.longLabel : item.shortLabel;
  const hour = on && status === "ready" && validTime ? formatModelHourNl(validTime) : null;
  const bandCaption = on && status === "ready" && band ? cloudBandCaption(band) : null;
  const caption = !on
    ? "Lage, middelhoge of hoge bewolking"
    : status === "loading"
      ? "Bewolking laden…"
      : status === "unavailable"
        ? "Bewolking tijdelijk niet beschikbaar"
        : band
          ? cloudBandCaption(band)
          : "";

  return (
    <div
      className={`cloud-layer flex items-center gap-x-2 gap-y-1 text-xs ${mapFirst ? "cloud-layer--map-first max-lg:flex-nowrap" : "flex-wrap"}`}
      data-testid="cloud-layer"
    >
      <button
        type="button"
        className={`cloud-layer-toggle focus-ring ${mapFirst ? "glass-chip" : ""}`}
        aria-pressed={on}
        aria-describedby="cloud-layer-caption"
        aria-label={hour ? `${CLOUDS_LABEL}, ${hour}` : undefined}
        onClick={onToggle}
        data-testid="clouds-toggle"
      >
        <span className="cloud-layer-toggle__check" aria-hidden>
          ✓
        </span>
        <span data-testid="clouds-toggle-label">
          {CLOUDS_LABEL}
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
        <label className="cloud-band-label">
          <span className="sr-only">Wolklaag</span>
          <select
            className="cloud-band-select focus-ring"
            value={bandId}
            onChange={(event) => onBandChange(event.target.value)}
            data-testid="clouds-band"
            aria-label="Wolklaag: laag, midden of hoog"
          >
            {CLOUD_BANDS.map((item) => (
              <option key={item.id} value={item.id}>
                {bandOptionLabel(item)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <span
        id="cloud-layer-caption"
        className={`min-w-0 text-[var(--muted)] ${
          mapFirst ? "max-lg:hidden" : ""
        } ${bandCaption ? "lg:hidden" : ""}`}
        data-testid="clouds-caption"
      >
        {caption}
      </span>
    </div>
  );
}
