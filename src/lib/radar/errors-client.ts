import type { RadarErrorCode } from "./errors";

const MESSAGES: Record<RadarErrorCode, string> = {
  invalid_params: "Ongeldige regenradar-aanvraag.",
  radar_unavailable:
    "Regenradar is momenteel niet beschikbaar. Probeer het later opnieuw.",
  rate_limited:
    "KNMI-radar tijdelijk druk, laatste beeld wordt getoond",
  missing_key:
    "Regenradar is niet geconfigureerd (geen KNMI WMS-sleutel). Stel KNMI_WMS_API_KEY in op de server.",
  upstream_error:
    "Regenradar kon niet worden geladen door een fout bij de bron.",
};

export function resolveRadarErrorMessage(code: RadarErrorCode): string {
  return MESSAGES[code] ?? MESSAGES.upstream_error;
}
