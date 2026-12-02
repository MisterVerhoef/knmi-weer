const KNMI_DATASET_URL =
  "https://dataplatform.knmi.nl/dataset/harmonie-arome-cy43-p1-1-0";
const KNMI_STATION_DATASET_URL =
  "https://dataplatform.knmi.nl/dataset/10-minute-in-situ-meteorological-observations-1-0";
const OPEN_METEO_KNMI_URL = "https://open-meteo.com/en/docs/knmi-api";
const KNMI_EDR_DOCS_URL = "https://developer.dataplatform.knmi.nl/edr-api";
const KNMI_RADAR_DATASET_URL =
  "https://dataplatform.knmi.nl/dataset/nl-rdr-data-rtcor-5m-1-0";
const KNMI_WARNINGS_DATASET_URL =
  "https://dataplatform.knmi.nl/dataset/knmi-public-weather-warnings-1-0";
const OPEN_METEO_ECMWF_URL = "https://open-meteo.com/en/docs/ecmwf-api";
const ECMWF_HOME_URL = "https://www.ecmwf.int";

type SiteFooterProps = {
  className?: string;
  embedded?: boolean;
};

export function SiteFooter({ className, embedded }: SiteFooterProps = {}) {
  return (
    <footer
      className={`${embedded ? "" : "mt-auto border-t border-[var(--border)]"} w-full px-0 py-0 text-sm text-[var(--muted)] ${className ?? ""}`.trim()}
      data-testid="site-footer"
    >
      <p className={`${embedded ? "" : "mx-auto max-w-2xl"} leading-relaxed`.trim()}>
        Bron:{" "}
        <a
          href={KNMI_DATASET_URL}
          className="text-[var(--accent)] underline-offset-2 hover:underline"
          rel="noopener noreferrer"
          target="_blank"
        >
          KNMI (HARMONIE-AROME, via Open-Meteo)
        </a>
        {" · "}
        <a
          href={OPEN_METEO_KNMI_URL}
          className="text-[var(--accent)] underline-offset-2 hover:underline"
          rel="noopener noreferrer"
          target="_blank"
        >
          Open-Meteo KNMI API
        </a>
      </p>
      <p
        className={`${embedded ? "mt-2" : "mx-auto mt-2 max-w-2xl"} leading-relaxed`}
        data-testid="measurements-credit"
      >
        Metingen:{" "}
        <a
          href={KNMI_STATION_DATASET_URL}
          className="text-[var(--accent)] underline-offset-2 hover:underline"
          rel="noopener noreferrer"
          target="_blank"
        >
          KNMI-stations
        </a>
        {" "}
        (
        <a
          href={KNMI_EDR_DOCS_URL}
          className="text-[var(--accent)] underline-offset-2 hover:underline"
          rel="noopener noreferrer"
          target="_blank"
        >
          KNMI Data Platform
        </a>
        )
      </p>
      <p
        className={`${embedded ? "mt-2" : "mx-auto mt-2 max-w-2xl"} leading-relaxed`}
        data-testid="radar-credit"
      >
        Radar:{" "}
        <a
          href={KNMI_RADAR_DATASET_URL}
          className="text-[var(--accent)] underline-offset-2 hover:underline"
          rel="noopener noreferrer"
          target="_blank"
        >
          KNMI
        </a>
      </p>
      <p
        className={`${embedded ? "mt-2" : "mx-auto mt-2 max-w-2xl"} leading-relaxed`}
        data-testid="warnings-credit"
      >
        Waarschuwingen:{" "}
        <a
          href={KNMI_WARNINGS_DATASET_URL}
          className="text-[var(--accent)] underline-offset-2 hover:underline"
          rel="noopener noreferrer"
          target="_blank"
        >
          KNMI
        </a>
      </p>
      <p
        className={`${embedded ? "mt-2" : "mx-auto mt-2 max-w-2xl"} leading-relaxed`}
        data-testid="long-range-credit"
      >
        Langere termijn:{" "}
        <a
          href={OPEN_METEO_ECMWF_URL}
          className="text-[var(--accent)] underline-offset-2 hover:underline"
          rel="noopener noreferrer"
          target="_blank"
        >
          Open-Meteo
        </a>
        {" · "}
        <a
          href={ECMWF_HOME_URL}
          className="text-[var(--accent)] underline-offset-2 hover:underline"
          rel="noopener noreferrer"
          target="_blank"
        >
          ECMWF IFS (9 km)
        </a>
      </p>
      <p
        className={`${embedded ? "mt-3" : "mx-auto mt-3 max-w-2xl"} font-medium text-[var(--foreground)]`}
        data-testid="disclaimer"
      >
        Geen officieel KNMI-product. KNMI onderschrijft deze app niet.
      </p>
    </footer>
  );
}

export const footerSourceText =
  "Bron: KNMI (HARMONIE-AROME, via Open-Meteo)";
export const footerMeasurementsText =
  "Metingen: KNMI-stations (KNMI Data Platform)";
export const footerRadarText = "Radar: KNMI";
export const footerWarningsText = "Waarschuwingen: KNMI";
export const footerLongRangeText =
  "Langere termijn: Open-Meteo · ECMWF IFS (9 km)";
export const disclaimerText = "Geen officieel KNMI-product";