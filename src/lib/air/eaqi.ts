import type { EaqiLevel, PollenKey, PollenLevel } from "./types";

/** European AQI bands (EEA) with Dutch labels. Upper bounds are inclusive. */
const BANDS: { max: number; level: EaqiLevel; label: string }[] = [
  { max: 20, level: 1, label: "Goed" },
  { max: 40, level: 2, label: "Redelijk" },
  { max: 60, level: 3, label: "Matig" },
  { max: 80, level: 4, label: "Slecht" },
  { max: 100, level: 5, label: "Zeer slecht" },
  { max: Infinity, level: 6, label: "Extreem slecht" },
];

export function eaqiBand(value: number): { level: EaqiLevel; label: string } {
  const band = BANDS.find((b) => value <= b.max) ?? BANDS[BANDS.length - 1];
  return { level: band.level, label: band.label };
}

export const POLLEN_LABELS: Record<PollenKey, string> = {
  alder: "Els",
  birch: "Berk",
  grass: "Gras",
};

/** Simple concentration bands (grains/m³). */
export function pollenLevel(value: number): PollenLevel {
  if (value < 10) return "laag";
  if (value < 50) return "matig";
  return "hoog";
}
