import { RAIN_BUCKETS } from "./pin-rain";

/** One colour stop of the KNMI rain palette on the legend bar. */
export type RadarLegendStop = {
  label: string;
  color: string;
};

/**
 * The 9 KNMI `rainrate-blue-to-purple/shaded` classes (mm/u) — the same
 * palette the radar frames themselves use. Evenly spaced over the bar,
 * each stop is 12.5% wide.
 */
export const RADAR_LEGEND_STOPS: RadarLegendStop[] = RAIN_BUCKETS.map((bucket) => ({
  label: bucket.label,
  color: bucket.color,
}));

/** A tick label under the bar, at its real position on the gradient. */
export type RadarLegendTick = {
  label: string;
  /** Position on the bar in percent: 0 = left edge, 100 = right edge. */
  at: number;
};

/**
 * Tick labels at the real bucket boundaries of the gradient: «2» sits on the
 * 2–5 mm/u colour (50%), «10» on 10–20 mm/u (75%), «>40» at the end (100%) —
 * deliberately not evenly spaced.
 */
export const RADAR_LEGEND_TICKS: readonly RadarLegendTick[] = [
  { label: "0", at: 0 },
  { label: "2", at: 50 },
  { label: "10", at: 75 },
  { label: ">40", at: 100 },
];

export function buildRadarLegendGradient(): string {
  const colors = RADAR_LEGEND_STOPS.map((s) => s.color);
  const step = 100 / (colors.length - 1);
  const parts = colors.map((color, index) => `${color} ${index * step}%`);
  return `linear-gradient(to right, ${parts.join(", ")})`;
}
