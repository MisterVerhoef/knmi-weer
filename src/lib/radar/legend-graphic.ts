import { RADAR_LEGEND_STOPS, RADAR_LEGEND_TICKS } from "./legend";

/** SVG gradient legend when KNMI GetLegendGraphic is unavailable (anonymous WMS). */
export function buildRadarLegendSvg(
  width = 320,
  height = 24,
): { body: string; contentType: "image/svg+xml" } {
  const stops = RADAR_LEGEND_STOPS;
  const step = 100 / (stops.length - 1);
  const gradientStops = stops
    .map((stop, index) => {
      const offset = (index * step).toFixed(2);
      return `<stop offset="${offset}%" stop-color="${stop.color}" />`;
    })
    .join("");

  const anchorFor = (at: number): string =>
    at <= 0 ? "start" : at >= 100 ? "end" : "middle";
  const labels = RADAR_LEGEND_TICKS.map((tick) => {
    const x = ((tick.at / 100) * width).toFixed(1);
    return `<text x="${x}" y="${height - 4}" font-size="10" fill="#1a1a1a" text-anchor="${anchorFor(tick.at)}">${tick.label}</text>`;
  }).join("");

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Neerslag legenda mm/u">
  <defs>
    <linearGradient id="radarLegend" x1="0" y1="0" x2="1" y2="0">
      ${gradientStops}
    </linearGradient>
  </defs>
  <rect x="0" y="0" width="${width}" height="${height}" rx="4" fill="url(#radarLegend)" />
  ${labels}
</svg>`;

  return { body, contentType: "image/svg+xml" };
}
