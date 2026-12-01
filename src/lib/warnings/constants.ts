/** Dataset KNMI-public-weather-warnings 1.0 (public, not the professional set). */
export const WARNINGS_DATASET = "KNMI-public-weather-warnings";
export const WARNINGS_DATASET_VERSION = "1.0";
export const WARNINGS_DATASET_URL =
  "https://dataplatform.knmi.nl/dataset/knmi-public-weather-warnings-1-0";

export const OPEN_DATA_API_BASE = "https://api.dataplatform.knmi.nl/open-data/v1";

/**
 * Records published before this instant were testdata (KNMI docs).
 * Do not show them as actual warnings.
 */
export const WARNINGS_TEST_DATA_CUTOFF = "2026-11-02T00:00:00.000Z";

/** How often the server may ask KNMI for the latest snapshot (fair use). */
export const WARNINGS_CACHE_SECONDS = 900;

/**
 * Official KNMI code colours (geel / oranje / rood), used on the map and
 * in the panel, in light and dark mode.
 */
export const WARNING_COLORS = {
  yellow: "#F6C51B",
  orange: "#E87722",
  red: "#C31F1F",
} as const;

export const WARNING_COLOR_LABEL_NL = {
  yellow: "Code geel",
  orange: "Code oranje",
  red: "Code rood",
} as const;

export const WARNING_TYPE_LABEL_NL = {
  warning: "Waarschuwing",
  "potentially-dangerous-weather": "Mogelijk gevaarlijk weer",
} as const;

/** English phenomenon names as in the public dataset, with Dutch labels. */
export const PHENOMENON_LABEL_NL: Record<string, string> = {
  Fog: "Mist",
  "Road ice": "Gladheid",
  "High temperature": "Hitte",
  "Low temperature": "Kou",
  Rain: "Zware regen",
  Snow: "Sneeuw",
  Thunderstorm: "Onweersbuien",
  Waterspouts: "Waterhozen",
  Wind: "Windstoten",
};
