import type { WeatherGlyphKind } from "@/lib/weather/weather-code";

/**
 * Colour weather pictograms on a 24×24 grid, shared by the React
 * WeatherConditionIcon and the plain-DOM map markers (one source of truth).
 */
export type GlyphShape = {
  tag: "path" | "circle";
  attrs: Record<string, string>;
};

const SUN_COLOR = "#f2a900";
const MOON_COLOR = "#7d8fd0";
const CLOUD_FILL = "#d5dbe3";
const CLOUD_STROKE = "#7f8b9b";
const DARK_CLOUD_FILL = "#9aa4b2";
const RAIN_COLOR = "#2f7fe0";
const SNOW_COLOR = "#5aa3e6";

const CLOUD_PATH =
  "M6.5 18.5h11a4 4 0 0 0 .4-7.98 6 6 0 0 0-11.6 1.6A3.2 3.2 0 0 0 6.5 18.5z";

function sun(transform?: string): GlyphShape[] {
  const extra: Record<string, string> = transform ? { transform } : {};
  return [
    {
      tag: "path",
      attrs: {
        d: "M12 2.6v2.3M12 19.1v2.3M2.6 12h2.3M19.1 12h2.3M5.35 5.35l1.6 1.6M17.05 17.05l1.6 1.6M5.35 18.65l1.6-1.6M17.05 6.95l1.6-1.6",
        stroke: SUN_COLOR,
        "stroke-width": "2",
        "stroke-linecap": "round",
        fill: "none",
        ...extra,
      },
    },
    { tag: "circle", attrs: { cx: "12", cy: "12", r: "4.6", fill: SUN_COLOR, ...extra } },
  ];
}

function moon(transform?: string): GlyphShape[] {
  return [
    {
      tag: "path",
      attrs: {
        d: "M14.2 3.3a8.7 8.7 0 1 0 6.5 13.2A7 7 0 0 1 14.2 3.3z",
        fill: MOON_COLOR,
        ...(transform ? { transform } : {}),
      },
    },
  ];
}

function cloud(transform?: string, fill = CLOUD_FILL): GlyphShape[] {
  return [
    {
      tag: "path",
      attrs: {
        d: CLOUD_PATH,
        fill,
        stroke: CLOUD_STROKE,
        "stroke-width": "1.3",
        "stroke-linejoin": "round",
        ...(transform ? { transform } : {}),
      },
    },
  ];
}

function lines(d: string, color: string, width = "2"): GlyphShape {
  return {
    tag: "path",
    attrs: { d, stroke: color, "stroke-width": width, "stroke-linecap": "round", fill: "none" },
  };
}

/** Cloud raised to leave room for precipitation underneath. */
const RAISED = "translate(0 -4)";
/** Small sun / moon peeking out at the top left. */
const PEEK = "translate(-0.6 -0.6) scale(0.66)";
/** Cloud in front of the sun / moon, nudged down-right. */
const FRONT = "translate(3.6 3.2) scale(0.84)";
const FRONT_RAISED = "translate(3.6 -1.2) scale(0.84)";

export const WEATHER_GLYPHS: Record<WeatherGlyphKind, GlyphShape[]> = {
  sun: sun(),
  moon: moon(),
  "partly-cloudy-day": [...sun(PEEK), ...cloud(FRONT)],
  "partly-cloudy-night": [...moon(PEEK), ...cloud(FRONT)],
  cloudy: cloud(),
  fog: [
    ...cloud(RAISED),
    lines("M4.5 17.5h15M7 21h10", CLOUD_STROKE),
  ],
  drizzle: [
    ...cloud(RAISED),
    { tag: "circle", attrs: { cx: "8.5", cy: "18", r: "1.1", fill: RAIN_COLOR } },
    { tag: "circle", attrs: { cx: "12.5", cy: "20.5", r: "1.1", fill: RAIN_COLOR } },
    { tag: "circle", attrs: { cx: "16.5", cy: "18", r: "1.1", fill: RAIN_COLOR } },
  ],
  rain: [...cloud(RAISED), lines("M8.6 17l-1.3 3.6M12.6 17l-1.3 3.6M16.6 17l-1.3 3.6", RAIN_COLOR)],
  "showers-day": [
    ...sun(PEEK),
    ...cloud(FRONT_RAISED),
    lines("M12.2 16.8l-1.2 3.6M16.7 16.8l-1.2 3.6", RAIN_COLOR),
  ],
  "showers-night": [
    ...moon(PEEK),
    ...cloud(FRONT_RAISED),
    lines("M12.2 16.8l-1.2 3.6M16.7 16.8l-1.2 3.6", RAIN_COLOR),
  ],
  snow: [
    ...cloud(RAISED),
    lines(
      "M8.5 16.8v3.4M7 17.65l3 1.7M7 19.35l3-1.7M15.5 16.8v3.4M14 17.65l3 1.7M14 19.35l3-1.7",
      SNOW_COLOR,
      "1.4",
    ),
  ],
  thunder: [
    ...cloud(RAISED, DARK_CLOUD_FILL),
    {
      tag: "path",
      attrs: {
        d: "M13.2 12.6l-4.1 5.6h3.1l-1.4 4.9 4.9-6.6h-3.2z",
        fill: SUN_COLOR,
        stroke: "#b07a00",
        "stroke-width": "0.6",
        "stroke-linejoin": "round",
      },
    },
  ],
};

const SVG_NS = "http://www.w3.org/2000/svg";

/** Plain-DOM glyph for MapLibre markers (decorative: aria-hidden). */
export function createWeatherGlyphSvg(kind: WeatherGlyphKind, size: number): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.dataset.glyph = kind;
  for (const shape of WEATHER_GLYPHS[kind]) {
    const element = document.createElementNS(SVG_NS, shape.tag);
    for (const [name, value] of Object.entries(shape.attrs)) {
      element.setAttribute(name, value);
    }
    svg.append(element);
  }
  return svg;
}
