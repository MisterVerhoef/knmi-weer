/**
 * Rain at the location pin, read from the radar frame pixels themselves.
 *
 * The «nu» precipitation value on the weather plate and the radar headline
 * both come from the SAME source the user sees on the map: the radar frame
 * image at the pin position. Gaps without data stay transparent in the frame
 * and a transparent pixel means "no rain" (null), never a filled colour.
 */

/** KNMI palette of WMS style `rainrate-blue-to-purple/shaded` (9 classes, mm/u). */
export const RAIN_BUCKETS: readonly {
  color: string;
  label: string;
  minMmPerHour: number;
}[] = [
  { color: "#98d8fa", label: "0–0,2 mm/u", minMmPerHour: 0 },
  { color: "#1da9f4", label: "0,2–0,5 mm/u", minMmPerHour: 0.2 },
  { color: "#31b7fe", label: "0,5–1 mm/u", minMmPerHour: 0.5 },
  { color: "#0781f2", label: "1–2 mm/u", minMmPerHour: 1 },
  { color: "#0268c6", label: "2–5 mm/u", minMmPerHour: 2 },
  { color: "#ffd46d", label: "5–10 mm/u", minMmPerHour: 5 },
  { color: "#feac31", label: "10–20 mm/u", minMmPerHour: 10 },
  { color: "#dc5145", label: "20–40 mm/u", minMmPerHour: 20 },
  { color: "#b949ee", label: ">40 mm/u", minMmPerHour: 40 },
];

/** Squared RGB distance beyond which a pixel is not a palette colour. */
const UNKNOWN_MAX_SQ_DISTANCE = 60 * 60;

/** Transparent below this alpha: no rain / no data, stays transparent. */
const TRANSPARENT_ALPHA_MAX = 40;

function hexToRgb(hex: string): [number, number, number] {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

const RAIN_BUCKET_RGB = RAIN_BUCKETS.map((bucket) => hexToRgb(bucket.color));

/**
 * Classify one radar frame pixel against the KNMI palette.
 * - a < 40 → null (transparent: no rain, no data)
 * - nearest palette colour further than 60 (squared RGB distance > 60²)
 *   → "unknown" (background or anti-aliased edge)
 * - otherwise the index into {@link RAIN_BUCKETS}.
 */
export function classifyRadarPixel(
  r: number,
  g: number,
  b: number,
  a: number,
): number | null | "unknown" {
  if (a < TRANSPARENT_ALPHA_MAX) {
    return null;
  }
  let bestIndex = -1;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let i = 0; i < RAIN_BUCKET_RGB.length; i += 1) {
    const [pr, pg, pb] = RAIN_BUCKET_RGB[i];
    const dr = r - pr;
    const dg = g - pg;
    const db = b - pb;
    const distance = dr * dr + dg * dg + db * db;
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = i;
    }
  }
  if (bestDistance > UNKNOWN_MAX_SQ_DISTANCE) {
    return "unknown";
  }
  return bestIndex;
}

export type RadarFrameBBox = {
  minLon: number;
  minLat: number;
  maxLon: number;
  maxLat: number;
};

/**
 * Web Mercator y of a latitude in degrees: mercY(φ) = ln(tan(π/4 + φ/2)),
 * φ in radians. Same projection MapLibre uses to place image sources.
 */
function mercY(latDeg: number): number {
  const phi = (latDeg * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + phi / 2));
}

/**
 * Pixel in the radar frame image that the user sees at the location pin.
 *
 * The frame is drawn on the MapLibre map as an image source whose 4 corners
 * come from `radarImageCoordinates()` (bbox RADAR_NL_BBOX). MapLibre
 * interpolates image sources linearly in Web Mercator, so the pin pixel is:
 *   x = (lon − minLon) / (maxLon − minLon) · width
 *   y = (mercY(maxLat) − mercY(lat)) / (mercY(maxLat) − mercY(minLat)) · height
 * Returns the integer pixel clamped to the image, or null when the point is
 * outside the bbox.
 */
export function radarPixelForLonLat(
  lon: number,
  lat: number,
  width: number,
  height: number,
  bbox: RadarFrameBBox,
): { x: number; y: number } | null {
  if (
    lon < bbox.minLon ||
    lon > bbox.maxLon ||
    lat < bbox.minLat ||
    lat > bbox.maxLat
  ) {
    return null;
  }
  const x = ((lon - bbox.minLon) / (bbox.maxLon - bbox.minLon)) * width;
  const top = mercY(bbox.maxLat);
  const bottom = mercY(bbox.minLat);
  const y = ((top - mercY(lat)) / (top - bottom)) * height;
  return {
    x: Math.min(Math.max(Math.floor(x), 0), width - 1),
    y: Math.min(Math.max(Math.floor(y), 0), height - 1),
  };
}

/** One timeline entry with its sampled pin bucket (undefined = not sampled yet). */
export type PinRainTimelineEntry = {
  time: string;
  phase: "observation" | "forecast";
  bucket: number | null | "unknown" | undefined;
};

export type PinRainState = {
  now: number | null | "unknown";
  headline: string | null;
};

/** «over ongeveer {d}» — minutes < 55 min round to 5 min (min. 5), else to the nearest half hour. */
function formatLeadDuration(minutes: number): string {
  if (minutes < 55) {
    const rounded = Math.max(5, Math.round(minutes / 5) * 5);
    return `${rounded} min`;
  }
  const halfHours = Math.round(minutes / 30);
  const hours = halfHours / 2;
  return `${hours.toString().replace(".", ",")} uur`;
}

/**
 * Summarize the sampled pin buckets into the «nu» value and the radar
 * headline, both derived from the same radar frames.
 *
 * - now = bucket at nowIndex (undefined → "unknown").
 * - headline stays null until the now frame and ALL forecast entries after
 *   nowIndex are sampled, so it does not flicker while frames stream in.
 *   "unknown" buckets count as dry for the headline.
 * - Raining now: first later dry entry → «Regen stopt over ongeveer {d}»;
 *   no dry entry → «Het blijft voorlopig regenen».
 * - Dry now: first later rainy entry → «Regen verwacht over ongeveer {d}»;
 *   none → «Geen regen verwacht».
 * {d} is the minutes between that entry's time and entries[nowIndex].time
 * (not the wall clock).
 */
export function summarizePinRain(
  entries: PinRainTimelineEntry[],
  nowIndex: number,
  nowMs: number,
): PinRainState {
  void nowMs; // lead times are measured against entries[nowIndex].time, not the wall clock
  const nowEntry = entries[nowIndex];
  const now: number | null | "unknown" =
    nowEntry && nowEntry.bucket !== undefined ? nowEntry.bucket : "unknown";

  const complete =
    nowEntry !== undefined &&
    nowEntry.bucket !== undefined &&
    entries.every(
      (entry, i) =>
        i <= nowIndex ||
        entry.phase !== "forecast" ||
        entry.bucket !== undefined,
    );
  if (!complete || !nowEntry) {
    return { now, headline: null };
  }

  const nowMsOfEntry = Date.parse(nowEntry.time);
  const leadOf = (index: number): string => {
    const minutes = (Date.parse(entries[index].time) - nowMsOfEntry) / 60_000;
    return formatLeadDuration(minutes);
  };
  const isDry = (bucket: number | null | "unknown" | undefined): boolean =>
    typeof bucket !== "number";

  if (typeof now === "number") {
    const firstDry = entries.findIndex(
      (entry, i) => i > nowIndex && isDry(entry.bucket),
    );
    return {
      now,
      headline:
        firstDry >= 0
          ? `Regen stopt over ongeveer ${leadOf(firstDry)}`
          : "Het blijft voorlopig regenen",
    };
  }

  const firstRain = entries.findIndex(
    (entry, i) => i > nowIndex && typeof entry.bucket === "number",
  );
  return {
    now,
    headline:
      firstRain >= 0
        ? `Regen verwacht over ongeveer ${leadOf(firstRain)}`
        : "Geen regen verwacht",
  };
}
