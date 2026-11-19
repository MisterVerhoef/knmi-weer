import type { RadarErrorCode } from "./errors";

const MESSAGES: Record<RadarErrorCode, string> = {
  invalid_params: "Ongeldige regenradar-aanvraag.",
  radar_unavailable:
    "Regenradar is momenteel niet beschikbaar. Probeer het later opnieuw.",
  rate_limited:
    "Regenradar: te veel verzoeken. Wacht even en probeer het opnieuw.",
  missing_key:
    "Regenradar is niet geconfigureerd (geen KNMI API-sleutel). Stel KNMI_API_KEY of KNMI_WMS_API_KEY in op de server.",
  upstream_error:
    "Regenradar kon niet worden geladen door een fout bij de bron.",
};

export function resolveRadarErrorMessage(code: RadarErrorCode): string {
  return MESSAGES[code] ?? MESSAGES.upstream_error;
}