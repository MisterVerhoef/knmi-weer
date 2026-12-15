export type WeatherIconKind =
  | "clear"
  | "partly-cloudy"
  | "cloudy"
  | "fog"
  | "drizzle"
  | "rain"
  | "showers"
  | "snow"
  | "thunder";

export type WeatherDescription = {
  code: number;
  label: string;
  icon: WeatherIconKind;
};

const WMO_LABELS: Record<number, string> = {
  0: "Helder",
  1: "Overwegend helder",
  2: "Gedeeltelijk bewolkt",
  3: "Bewolkt",
  45: "Mist",
  48: "Aanvriezende mist",
  51: "Lichte motregen",
  53: "Motregen",
  55: "Dichte motregen",
  56: "Lichte aanvriezende motregen",
  57: "Aanvriezende motregen",
  61: "Lichte regen",
  63: "Regen",
  65: "Zware regen",
  66: "Lichte aanvriezende regen",
  67: "Aanvriezende regen",
  71: "Lichte sneeuw",
  73: "Sneeuw",
  75: "Zware sneeuw",
  77: "Sneeuwkorrels",
  80: "Lichte buien",
  81: "Buien",
  82: "Zware buien",
  85: "Lichte sneeuwbuien",
  86: "Sneeuwbuien",
  95: "Onweer",
  96: "Onweer met lichte hagel",
  99: "Onweer met zware hagel",
};

function codeToIcon(code: number): WeatherIconKind {
  if (code === 0 || code === 1) return "clear";
  if (code === 2) return "partly-cloudy";
  if (code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if (code >= 51 && code <= 57) return "drizzle";
  if (code >= 61 && code <= 67) return "rain";
  if (code >= 71 && code <= 77) return "snow";
  if (code >= 80 && code <= 82) return "showers";
  if (code >= 85 && code <= 86) return "snow";
  if (code >= 95) return "thunder";
  return "cloudy";
}

export function resolveWeatherCode(
  weatherCode: number | null | undefined,
  precipitation: number,
  cloudCover: number,
): number {
  if (
    weatherCode !== null &&
    weatherCode !== undefined &&
    Number.isFinite(weatherCode)
  ) {
    return weatherCode;
  }

  if (precipitation >= 2) {
    return 63;
  }
  if (precipitation >= 0.1) {
    return 61;
  }
  if (cloudCover >= 80) {
    return 3;
  }
  if (cloudCover >= 40) {
    return 2;
  }
  return 0;
}


/**
 * At or above this ensemble rain chance (percent), a dry-looking day icon
 * (clear / partly-cloudy) is upgraded to showers: a high rain chance must
 * not be paired with an unexplained sunny signal.
 */
export const DRY_ICON_MAX_RAIN_CHANCE_PCT = 50;

/**
 * Daily icon from weather_code, upgraded when a "dry" code is paired with
 * significant precipitation (a wet day must not look sunny). When the
 * ensemble rain chance is given and at least DRY_ICON_MAX_RAIN_CHANCE_PCT,
 * a clear or partly-cloudy icon is upgraded to showers (80).
 */
/**
 * When it is freezing and the code is liquid precipitation (rain, drizzle,
 * showers), use the matching snow code so the icon is snow, not the dotted
 * rain-shower glyph that can read as snow anyway.
 */
export function weatherCodeForFrost(
  code: number,
  temperatureC?: number | null,
): number {
  if (temperatureC === null || temperatureC === undefined || !Number.isFinite(temperatureC)) {
    return code;
  }
  if (temperatureC > 0) {
    return code;
  }
  const icon = codeToIcon(code);
  if (icon !== "drizzle" && icon !== "rain" && icon !== "showers") {
    return code;
  }
  if (code === 82) {
    return 86;
  }
  if (code === 80 || code === 81) {
    return 85;
  }
  if (code === 65 || code === 67) {
    return 75;
  }
  if (code === 63 || code === 66) {
    return 73;
  }
  return 71;
}

export function resolveDailyWeatherCode(
  weatherCode: number | null | undefined,
  precipitationSum: number,
  precipitationChance?: number,
  temperatureMax?: number | null,
): number {
  const code =
    weatherCode !== null &&
    weatherCode !== undefined &&
    Number.isFinite(weatherCode)
      ? weatherCode
      : resolveWeatherCode(null, precipitationSum, 0);
  const icon = codeToIcon(code);
  const dry =
    icon === "clear" ||
    icon === "partly-cloudy" ||
    icon === "cloudy" ||
    icon === "fog";
  let resolved = code;
  if (dry) {
    if (precipitationSum >= 2) {
      resolved = 63;
    } else if (precipitationSum >= 1) {
      resolved = 61;
    } else if (precipitationSum >= 0.5) {
      resolved = 51;
    } else if (
      precipitationChance !== undefined &&
      precipitationChance >= DRY_ICON_MAX_RAIN_CHANCE_PCT &&
      (icon === "clear" || icon === "partly-cloudy")
    ) {
      resolved = 80;
    }
  }
  return weatherCodeForFrost(resolved, temperatureMax);
}

export function describeWeather(code: number): WeatherDescription {
  const label = WMO_LABELS[code] ?? "Onbekend";
  return {
    code,
    label,
    icon: codeToIcon(code),
  };
}

/**
 * «Nu»-conditie op de pin: de radar is de waarheid. Als de radarpixel op de
 * pin een neerslagbucket is (een getal) en het model een «droog» icoon gaf
 * (clear / partly-cloudy / cloudy / fog), dan is het nu «Regen» met een
 * regenicoon. In alle andere gevallen blijft het model ongemoeid, zodat
 * rijkere labels als «Zware regen», «Buien», «Onweer» of «Sneeuw» blijven.
 */
export function describeWeatherWithPinRain(
  base: WeatherDescription,
  pinNow: number | null | "unknown" | undefined,
): WeatherDescription {
  if (typeof pinNow !== "number") {
    return base;
  }
  const dry =
    base.icon === "clear" ||
    base.icon === "partly-cloudy" ||
    base.icon === "cloudy" ||
    base.icon === "fog";
  if (!dry) {
    return base;
  }
  return { code: 63, label: "Regen", icon: "rain" };
}
/** Picture drawn for a condition; clear and broken skies differ by day/night. */
export type WeatherGlyphKind =
  | "sun"
  | "moon"
  | "partly-cloudy-day"
  | "partly-cloudy-night"
  | "cloudy"
  | "fog"
  | "drizzle"
  | "rain"
  | "showers-day"
  | "showers-night"
  | "snow"
  | "thunder";

/** Glyph for an icon kind; `isDay` false shows the moon (default: day). */
export function weatherGlyphFor(icon: WeatherIconKind, isDay = true): WeatherGlyphKind {
  switch (icon) {
    case "clear":
      return isDay ? "sun" : "moon";
    case "partly-cloudy":
      return isDay ? "partly-cloudy-day" : "partly-cloudy-night";
    case "showers":
      return isDay ? "showers-day" : "showers-night";
    default:
      return icon;
  }
}

/** Short Dutch condition text for screen readers, e.g. "helder (nacht)". */
export function weatherConditionText(code: number, isDay = true): string {
  const { label, icon } = describeWeather(code);
  const text = label.charAt(0).toLowerCase() + label.slice(1);
  return !isDay && (icon === "clear" || icon === "partly-cloudy") ? `${text} (nacht)` : text;
}
