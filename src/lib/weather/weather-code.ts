export type WeatherIconKind =
  | "clear"
  | "partly-cloudy"
  | "cloudy"
  | "fog"
  | "drizzle"
  | "rain"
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
  if (code >= 80 && code <= 82) return "rain";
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

export function describeWeather(code: number): WeatherDescription {
  const label = WMO_LABELS[code] ?? "Onbekend";
  return {
    code,
    label,
    icon: codeToIcon(code),
  };
}