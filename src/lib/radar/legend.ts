/** Approximation of KNMI rainrate-blue-to-purple/shaded (mm/u). */
export type RadarLegendStop = {
  label: string;
  color: string;
};

export const RADAR_LEGEND_STOPS: RadarLegendStop[] = [
  { label: "0", color: "#f0f7fc" },
  { label: "0,2", color: "#7ec8f4" },
  { label: "1", color: "#3d9ad9" },
  { label: "2", color: "#2fa866" },
  { label: "5", color: "#e6c229" },
  { label: "10", color: "#e88b2d" },
  { label: "20", color: "#e04b3a" },
  { label: ">40", color: "#8b4db8" },
];

export function buildRadarLegendGradient(): string {
  const colors = RADAR_LEGEND_STOPS.map((s) => s.color);
  const step = 100 / (colors.length - 1);
  const parts = colors.map(
    (color, index) => `${color} ${(index * step).toFixed(1)}%`,
  );
  return `linear-gradient(to right, ${parts.join(", ")})`;
}