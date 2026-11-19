const KNMI_DATASET_URL =
  "https://dataplatform.knmi.nl/dataset/harmonie-arome-cy43-p1-1-0";
const OPEN_METEO_KNMI_URL = "https://open-meteo.com/en/docs/knmi-api";

export function SiteFooter() {
  return (
    <footer
      className="mt-auto w-full border-t border-[var(--border)] px-4 py-6 text-sm text-[var(--muted)]"
      data-testid="site-footer"
    >
      <p className="mx-auto max-w-2xl leading-relaxed">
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
        className="mx-auto mt-3 max-w-2xl font-medium text-[var(--foreground)]"
        data-testid="disclaimer"
      >
        Geen officieel KNMI-product. KNMI onderschrijft deze app niet.
      </p>
    </footer>
  );
}

export const footerSourceText =
  "Bron: KNMI (HARMONIE-AROME, via Open-Meteo)";
export const disclaimerText = "Geen officieel KNMI-product";