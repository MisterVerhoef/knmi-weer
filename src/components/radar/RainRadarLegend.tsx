import {
  buildRadarLegendGradient,
  RADAR_LEGEND_STOPS,
} from "@/lib/radar/legend";

export function RainRadarLegend() {
  const gradient = buildRadarLegendGradient();

  return (
    <figure className="flex flex-col gap-2" data-testid="rain-radar-legend">
      <figcaption className="text-sm font-medium text-[var(--foreground)]">
        Neerslagintensiteit (mm/u)
      </figcaption>
      <div
        className="h-4 w-full rounded-sm border border-[var(--border)]"
        style={{ background: gradient }}
        role="img"
        aria-label="Kleurlegenda neerslag van 0 tot meer dan 40 millimeter per uur"
      />
      <ul className="flex justify-between gap-1 text-[length:12px] leading-tight text-[var(--muted)]">
        {RADAR_LEGEND_STOPS.map((stop) => (
          <li key={stop.label} className="tabular-nums">
            {stop.label}
          </li>
        ))}
      </ul>
    </figure>
  );
}