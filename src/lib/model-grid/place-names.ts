/**
 * Larger Dutch place names drawn in the (raster) basemap. The basemap labels
 * cannot be queried, so model labels that would land on one of these names
 * are skipped on every viewport (see {@link labelHitsPlaceName}).
 */
export const MAJOR_PLACE_NAMES: ReadonlyArray<{ name: string; latitude: number; longitude: number }> = [
  { name: "Amsterdam", latitude: 52.37, longitude: 4.9 },
  { name: "Rotterdam", latitude: 51.92, longitude: 4.48 },
  { name: "Den Haag", latitude: 52.08, longitude: 4.3 },
  { name: "Utrecht", latitude: 52.09, longitude: 5.12 },
  { name: "Eindhoven", latitude: 51.44, longitude: 5.48 },
  { name: "Groningen", latitude: 53.22, longitude: 6.57 },
  { name: "Tilburg", latitude: 51.56, longitude: 5.09 },
  { name: "Almere", latitude: 52.37, longitude: 5.22 },
  { name: "Breda", latitude: 51.59, longitude: 4.78 },
  { name: "Nijmegen", latitude: 51.84, longitude: 5.86 },
  { name: "Arnhem", latitude: 51.98, longitude: 5.91 },
  { name: "Haarlem", latitude: 52.38, longitude: 4.64 },
  { name: "Alkmaar", latitude: 52.63, longitude: 4.75 },
  { name: "Zwolle", latitude: 52.52, longitude: 6.08 },
  { name: "Leeuwarden", latitude: 53.2, longitude: 5.8 },
  { name: "Maastricht", latitude: 50.85, longitude: 5.69 },
  { name: "Enschede", latitude: 52.22, longitude: 6.89 },
  { name: "Amersfoort", latitude: 52.16, longitude: 5.39 },
  { name: "Apeldoorn", latitude: 52.21, longitude: 5.97 },
  { name: "Den Helder", latitude: 52.96, longitude: 4.76 },
  { name: "Hilversum", latitude: 52.22, longitude: 5.17 },
  { name: "Leiden", latitude: 52.16, longitude: 4.49 },
  { name: "Dordrecht", latitude: 51.81, longitude: 4.67 },
  { name: "'s-Hertogenbosch", latitude: 51.69, longitude: 5.3 },
  { name: "Lelystad", latitude: 52.52, longitude: 5.47 },
  { name: "Purmerend", latitude: 52.5, longitude: 4.95 },
  { name: "Zaandam", latitude: 52.44, longitude: 4.83 },
  { name: "Delft", latitude: 52.01, longitude: 4.36 },
  { name: "Ede", latitude: 52.04, longitude: 5.66 },
  { name: "Deventer", latitude: 52.25, longitude: 6.16 },
  { name: "Assen", latitude: 52.99, longitude: 6.56 },
  { name: "Venlo", latitude: 51.37, longitude: 6.17 },
  { name: "Middelburg", latitude: 51.5, longitude: 3.61 },
  { name: "Gouda", latitude: 52.01, longitude: 4.71 },
];

type Point = { x: number; y: number };

/**
 * Approximate on-screen size of a model temperature chip (icon + "9°"), used
 * when testing whether it would cover a basemap place name.
 */
export const MODEL_LABEL_HIT_WIDTH_PX = 48;
export const MODEL_LABEL_HIT_HEIGHT_PX = 22;

/** Approximate on-screen box of a basemap place name (centred on the place). */
export function placeNameScreenBox(name: string, at: Point) {
  // Generous enough that a nearby "9°" chip cannot sit on "Purmerend".
  const halfWidth = name.length * 5 + 10;
  return { left: at.x - halfWidth, right: at.x + halfWidth, top: at.y - 14, bottom: at.y + 14 };
}

/**
 * Whether a model label anchored (bottom-centre) at `labelAt`, about
 * `labelWidth`×`labelHeight` px, would cover one of the projected place names.
 */
export function labelHitsPlaceName(
  labelAt: Point,
  places: ReadonlyArray<{ name: string; at: Point }>,
  labelWidth = MODEL_LABEL_HIT_WIDTH_PX,
  labelHeight = MODEL_LABEL_HIT_HEIGHT_PX,
): boolean {
  const label = {
    left: labelAt.x - labelWidth / 2,
    right: labelAt.x + labelWidth / 2,
    top: labelAt.y - labelHeight,
    bottom: labelAt.y,
  };
  return places.some(({ name, at }) => {
    const box = placeNameScreenBox(name, at);
    return label.left < box.right && box.left < label.right && label.top < box.bottom && box.top < label.bottom;
  });
}
