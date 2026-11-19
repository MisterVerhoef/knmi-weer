import type { WeatherErrorCode } from "./types";

export const WEATHER_ERROR_MESSAGES: Record<WeatherErrorCode, string> = {
  invalid_params: "Ongeldige coördinaten.",
  out_of_domain:
    "Deze locatie valt buiten het KNMI-modelgebied (Nederland en directe omgeving).",
  upstream_error:
    "Het weermodel is even niet bereikbaar. Probeer het zo opnieuw.",
  rate_limited: "Te veel verzoeken, probeer het over een minuut opnieuw.",
};

export const OFFLINE_ERROR_MESSAGE =
  "Geen internetverbinding. Controleer je netwerk en probeer het opnieuw.";

export function weatherErrorAllowsRetry(code: WeatherErrorCode | "offline"): boolean {
  return code === "upstream_error" || code === "offline";
}

export function resolveWeatherErrorMessage(
  code: WeatherErrorCode | "offline",
): string {
  if (code === "offline") {
    return OFFLINE_ERROR_MESSAGE;
  }
  return WEATHER_ERROR_MESSAGES[code];
}