import { RADAR_LEGEND_STOPS } from "./legend";

/** SVG gradient legend when KNMI GetLegendGraphic is unavailable (anonymous WMS). */
export function buildRadarLegendSvg(
  width = 320,
  height = 24,
): { body: string; contentType: "image/svg+xml" } {
  const stops = RADAR_LEGEND_STOPS;
  const step = width / (stops.length - 1);
  const gradientStops = stops
    .map((stop, index) => {
      const offset = ((index / (stops.length - 1)) * 100).toFixed(2);
      return `<stop offset="${offset}%" stop-color="${stop.color}" />`;
    })
    .join("");

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Neerslag legenda mm/u">
  <defs>
    <linearGradient id="radarLegend" x1="0" y1="0" x2="1" y2="0">
      ${gradientStops}
    </linearGradient>
  </defs>
  <rect x="0" y="0" width="${width}" height="${height}" rx="4" fill="url(#radarLegend)" />
  ${stops
    .map((stop, index) => {
      const x = index * step;
      return `<text x="${x.toFixed(1)}" y="${height - 4}" font-size="10" fill="#1a1a1a" text-anchor="middle">${stop.label}</text>`;
    })
  .join("")}
</svg>`;

  return { body, contentType: "image/svg+xml" };
}