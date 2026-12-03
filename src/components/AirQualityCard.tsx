"use client";

import { useEffect, useState } from "react";

import { pollutantBand } from "@/lib/air/eaqi";
import { formatMeasuredStationSubtitle } from "@/lib/air/subtitle";
import type { AirMeasured, AirModel, AirResponse, EaqiLevel } from "@/lib/air/types";
import {
  formatIntegerNl,
  formatOneDecimalNl,
} from "@/lib/weather/format";

import { WeatherCardBadge } from "./WeatherCardBadge";

type AirQualityCardProps = {
  latitude: number;
  longitude: number;
};

type AirState =
  | { kind: "loading" }
  | { kind: "ready"; data: AirResponse }
  | { kind: "failed" };

const LEVEL_DOT: Record<EaqiLevel, string> = {
  1: "#2e9e6b",
  2: "#79b53a",
  3: "#e0b000",
  4: "#e87722",
  5: "#c31f1f",
  6: "#7b1d6b",
};

export const AIR_UNAVAILABLE_TEXT =
  "Luchtkwaliteit is nu niet beschikbaar. Probeer het later opnieuw.";

export function AirQualityCard({ latitude, longitude }: AirQualityCardProps) {
  const [state, setState] = useState<AirState>({ kind: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    setState({ kind: "loading" });
    const params = new URLSearchParams({
      lat: latitude.toFixed(4),
      lon: longitude.toFixed(4),
    });
    fetch(`/api/air?${params}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("air_failed");
        const data = (await response.json()) as AirResponse;
        if (!data || typeof data !== "object" || !data.model || !data.measured) {
          throw new Error("air_failed");
        }
        setState({ kind: "ready", data });
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setState({ kind: "failed" });
      });
    return () => controller.abort();
  }, [latitude, longitude]);

  const modelOk = state.kind === "ready" && state.data.model.status === "ok";
  const measuredShown =
    state.kind === "ready" &&
    (state.data.measured.status === "ok" || state.data.measured.status === "stale");
  const nothing = state.kind === "failed" || (state.kind === "ready" && !modelOk && !measuredShown);

  return (
    <section
      aria-labelledby="air-quality-heading"
      className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm"
      data-testid="air-quality-card"
    >
      <h2
        id="air-quality-heading"
        className="text-lg font-semibold text-[var(--foreground)]"
      >
        Lucht
      </h2>

      {state.kind === "loading" ? (
        <p className="mt-2 text-sm text-[var(--muted)]" data-testid="air-loading" role="status">
          Luchtkwaliteit laden…
        </p>
      ) : null}

      {nothing ? (
        <p className="mt-2 text-sm text-[var(--muted)]" data-testid="air-unavailable" role="status">
          {AIR_UNAVAILABLE_TEXT}
        </p>
      ) : null}

      {state.kind === "ready" && state.data.model.status === "ok" ? (
        <ModelBlock model={state.data.model} />
      ) : null}
      {state.kind === "ready" && !modelOk && measuredShown ? (
        <p className="mt-2 text-sm text-[var(--muted)]" data-testid="air-model-unavailable">
          Modelverwachting is nu niet beschikbaar.
        </p>
      ) : null}
      {state.kind === "ready" && !nothing ? (
        <MeasuredBlock measured={state.data.measured} />
      ) : null}

      <p className="mt-4 text-xs text-[var(--muted)]" data-testid="air-attribution">
        Model: Open-Meteo · CAMS (±11 km). Metingen: RIVM/Luchtmeetnet.
      </p>
    </section>
  );
}

function ModelBlock({ model }: { model: Extract<AirModel, { status: "ok" }> }) {
  return (
    <div className="mt-2" data-testid="air-model">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold text-[var(--foreground)]">Verwachting nu</h3>
        <WeatherCardBadge>Model (CAMS), geen meting</WeatherCardBadge>
      </div>
      {model.eaqi !== null && model.eaqiLevel !== null && model.eaqiLabel ? (
        <p className="mt-3 flex items-center gap-2" data-testid="air-eaqi">
          <span
            aria-hidden="true"
            className="inline-block h-3 w-3 shrink-0 rounded-full"
            style={{ backgroundColor: LEVEL_DOT[model.eaqiLevel] }}
          />
          <span className="text-2xl font-bold tracking-tight">{model.eaqiLabel}</span>
          <span className="text-xs text-[var(--muted)]">
            Europese index {formatIntegerNl(model.eaqi)}
          </span>
        </p>
      ) : null}
      <Pollutants
        testId="air-model-values"
        values={{ pm25: model.pm25, pm10: model.pm10, no2: model.no2 }}
      />
      {model.pollen.length > 0 ? (
        <p className="mt-3 text-sm" data-testid="air-pollen">
          <span className="font-medium text-[var(--foreground)]">Pollen: </span>
          {model.pollen.map((p, i) => (
            <span key={p.key}>
              {i > 0 ? " · " : ""}
              {p.label} {p.level}
            </span>
          ))}
        </p>
      ) : null}
    </div>
  );
}

function MeasuredBlock({ measured }: { measured: AirMeasured }) {
  if (measured.status === "ok" || measured.status === "stale") {
    // Luchtmeetnet publishes hourly, so "1 uur geleden" is normal; only the
    // server's "stale" status (older than 3 h) is flagged.
    const stale = measured.status === "stale";
    return (
      <div className="mt-5 border-t border-[var(--border)] pt-4" data-testid="air-measured">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-[var(--foreground)]">
            Gemeten · {measured.station.name}
          </h3>
          <WeatherCardBadge>Meting Luchtmeetnet</WeatherCardBadge>
        </div>
        <p
          className={`mt-1 text-xs ${stale ? "text-[var(--stale-fg)]" : "text-[var(--muted)]"}`}
          data-testid="air-measured-subtitle"
        >
          {formatMeasuredStationSubtitle(measured.station.distanceKm, measured.time, stale)}
        </p>
        <Pollutants testId="air-measured-values" values={measured.values} stale={stale} />
      </div>
    );
  }
  return (
    <p className="mt-4 text-xs text-[var(--muted)]" data-testid="air-measured-missing">
      {measured.status === "no_station"
        ? "Geen meetstation van Luchtmeetnet in de buurt."
        : "Metingen van Luchtmeetnet zijn nu niet beschikbaar."}
    </p>
  );
}

function Pollutants({
  values,
  testId,
  stale = false,
}: {
  values: { pm25?: number | null; pm10?: number | null; no2?: number | null };
  testId: string;
  stale?: boolean;
}) {
  const items: [string, "pm25" | "pm10" | "no2", number | null | undefined][] = [
    ["PM2,5", "pm25", values.pm25],
    ["PM10", "pm10", values.pm10],
    ["NO₂", "no2", values.no2],
  ];
  const present = items.filter((entry): entry is [string, "pm25" | "pm10" | "no2", number] => typeof entry[2] === "number");
  if (present.length === 0) return null;
  const showBand = testId === "air-measured-values";
  return (
    <ul
      className={`mt-3 grid grid-cols-3 gap-2 ${stale ? "opacity-70" : ""}`}
      data-testid={testId}
    >
      {present.map(([label, kind, value]) => {
        const band = showBand ? pollutantBand(kind, value) : null;
        return (
          <li
            key={label}
            title={band ? `${label}: ${band.label}` : undefined}
            className="rounded-lg border border-[var(--border)] bg-[var(--background)]/50 px-2 py-2"
          >
            <p className="flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-[var(--muted)]">
              {band ? (
                <span
                  aria-hidden="true"
                  className="inline-block h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: LEVEL_DOT[band.level] }}
                  data-testid={`${testId}-${kind}-dot`}
                  title={band.label}
                />
              ) : null}
              {label}
            </p>
            <p className={`mt-0.5 text-sm font-medium tabular-nums ${stale ? "text-[var(--muted)]" : "text-[var(--foreground)]"}`}>
              {formatOneDecimalNl(value)}
              <span className="ml-1 text-xs font-normal text-[var(--muted)]">µg/m³</span>
              {band ? (
                <span className="sr-only" data-testid={`${testId}-${kind}-band`}>
                  {`, ${band.label}`}
                </span>
              ) : null}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
