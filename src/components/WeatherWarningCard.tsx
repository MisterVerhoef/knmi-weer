import { WARNINGS_DATASET_URL } from "@/lib/warnings/constants";
import {
  formatWarningIssuedNl,
  formatWarningPeriodNl,
  warningColorLabelNl,
  warningTypeLabelNl,
} from "@/lib/warnings/format";
import { geometryContains } from "@/lib/warnings/geometry";
import type { WarningView, WarningsStatus } from "@/lib/warnings/types";

type WeatherWarningsProps = {
  status: WarningsStatus | null;
  warnings: WarningView[];
  location?: { name: string; latitude: number; longitude: number } | null;
};

function warningCoversLocation(
  warning: WarningView,
  location: { latitude: number; longitude: number },
): boolean {
  return warning.parts.some((part) =>
    geometryContains(part.geometry, location.longitude, location.latitude),
  );
}

export function WeatherWarnings({ status, warnings, location }: WeatherWarningsProps) {
  if (status === "unavailable") {
    return (
      <p
        className="text-sm text-[var(--muted)]"
        data-testid="weather-warnings-unavailable"
      >
        Waarschuwingen tijdelijk niet beschikbaar
      </p>
    );
  }

  if (!status || warnings.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-3" data-testid="weather-warnings">
      {warnings.map((warning) => {
        const color = warning.parts[0]?.color ?? "yellow";
        const covers =
          location != null && warningCoversLocation(warning, location);
        const areas = unique(warning.parts.map((part) => part.areaDescription).filter(Boolean));
        const issued = warning.issuedAt ? formatWarningIssuedNl(warning.issuedAt) : null;
        return (
          <section
            key={warning.id}
            aria-labelledby={`warning-heading-${warning.id}`}
            className="weather-warning-card rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm"
            data-testid="weather-warning-card"
            data-warning-color={color}
            style={{ borderLeftColor: `var(--warning-${color})`, borderLeftWidth: "6px" }}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`weather-warning-badge weather-warning-badge--${color} inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold`}
              >
                {warningColorLabelNl(color)}
              </span>
              <span className="text-xs font-medium text-[var(--muted)]">
                {warningTypeLabelNl(warning.type)}
              </span>
              {covers && location ? (
                <span
                  className="text-xs font-medium text-[var(--foreground)]"
                  data-testid="weather-warning-covers-location"
                >
                  Geldt voor {location.name}
                </span>
              ) : null}
            </div>
            <h2
              id={`warning-heading-${warning.id}`}
              className="mt-2 text-lg font-semibold text-[var(--foreground)]"
            >
              {warning.headline}
            </h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              {warning.phenomenonNl}
              {areas.length > 0 ? ` · ${areas.join(", ")}` : ""}
            </p>
            <p className="mt-1 text-sm text-[var(--foreground)]">
              {formatWarningPeriodNl(warning.onset, warning.expires)}
            </p>
            {issued ? (
              <p
                className="mt-0.5 text-sm text-[var(--muted)]"
                data-testid="weather-warning-issued"
              >
                {issued}
              </p>
            ) : null}
            {warning.description ? (
              <p className="mt-3 text-sm leading-relaxed text-[var(--foreground)]">
                {warning.description}
              </p>
            ) : null}
            {warning.detailedDescription ? (
              <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
                {warning.detailedDescription}
              </p>
            ) : null}
            {warning.impact ? (
              <p className="mt-2 text-sm leading-relaxed text-[var(--foreground)]">
                {warning.impact}
              </p>
            ) : null}
            {warning.instruction ? (
              <p className="mt-2 text-sm font-medium leading-relaxed text-[var(--foreground)]">
                {warning.instruction}
              </p>
            ) : null}
            <p className="mt-3 text-xs text-[var(--muted)]">
              Bron:{" "}
              <a
                href={WARNINGS_DATASET_URL}
                className="text-[var(--accent)] underline-offset-2 hover:underline"
                rel="noopener noreferrer"
                target="_blank"
              >
                KNMI
              </a>
            </p>
          </section>
        );
      })}
    </div>
  );
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

/** Highest-severity color among current warnings, if any. */
export function highestWarningColor(warnings: WarningView[]): WarningView["parts"][number]["color"] | null {
  const rank = { red: 3, orange: 2, yellow: 1 };
  let best: WarningView["parts"][number]["color"] | null = null;
  for (const warning of warnings) {
    for (const part of warning.parts) {
      if (!best || rank[part.color] > rank[best]) {
        best = part.color;
      }
    }
  }
  return best;
}
