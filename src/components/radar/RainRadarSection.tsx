"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { resolveRadarErrorMessage } from "@/lib/radar/errors-client";
import type { RadarErrorCode } from "@/lib/radar/errors";
import type { RadarTimesPayload } from "@/lib/radar/wms";

import { AppAlert } from "../AppAlert";
import { RainRadarControls } from "./RainRadarControls";
import { RainRadarMap } from "./RainRadarMap";

type RainRadarSectionProps = {
  latitude: number;
  longitude: number;
};

type RadarLoadState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; data: RadarTimesPayload }
  | { status: "error"; code: RadarErrorCode; message: string };

const FRAME_PLAY_MS = 600;

function buildFrameUrl(time: string): string {
  const params = new URLSearchParams({ time });
  return `/api/radar/frame?${params.toString()}`;
}

export function RainRadarSection({ latitude, longitude }: RainRadarSectionProps) {
  const [loadState, setLoadState] = useState<RadarLoadState>({ status: "idle" });
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [frameUrl, setFrameUrl] = useState<string | null>(null);
  const [frameLoadError, setFrameLoadError] = useState<string | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const times = loadState.status === "ready" ? loadState.data.times : [];

  const currentTime = times[index] ?? null;

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setPrefersReducedMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const fetchTimes = useCallback(async () => {
    setLoadState({ status: "loading" });
    setFrameLoadError(null);

    try {
      const response = await fetch("/api/radar/times");
      const body: unknown = await response.json();

      if (!response.ok) {
        const code =
          typeof body === "object" &&
          body !== null &&
          "error" in body &&
          typeof (body as { error?: { code?: RadarErrorCode } }).error?.code ===
            "string"
            ? ((body as { error: { code: RadarErrorCode } }).error.code ??
              "upstream_error")
            : "upstream_error";
        setLoadState({
          status: "error",
          code,
          message: resolveRadarErrorMessage(code),
        });
        return;
      }

      const data = body as RadarTimesPayload;
      setLoadState({ status: "ready", data });
      setIndex(Math.max(0, data.times.length - 1));
      setPlaying(false);
    } catch {
      setLoadState({
        status: "error",
        code: "upstream_error",
        message: resolveRadarErrorMessage("upstream_error"),
      });
    }
  }, []);

  useEffect(() => {
    void fetchTimes();
  }, [fetchTimes, latitude, longitude]);

  useEffect(() => {
    if (!currentTime) {
      setFrameUrl(null);
      return;
    }

    let cancelled = false;
    const url = buildFrameUrl(currentTime);

    async function loadFrame() {
      setFrameLoadError(null);
      try {
        const response = await fetch(url);
        if (!response.ok) {
          const body = (await response.json().catch(() => ({}))) as {
            error?: { code?: RadarErrorCode };
          };
          const code = body.error?.code ?? "upstream_error";
          if (!cancelled) {
            setFrameLoadError(resolveRadarErrorMessage(code));
            setFrameUrl(null);
          }
          return;
        }
        const blob = await response.blob();
        if (cancelled) {
          return;
        }
        const objectUrl = URL.createObjectURL(blob);
        setFrameUrl((previous) => {
          if (previous?.startsWith("blob:")) {
            URL.revokeObjectURL(previous);
          }
          return objectUrl;
        });
      } catch {
        if (!cancelled) {
          setFrameLoadError(resolveRadarErrorMessage("upstream_error"));
          setFrameUrl(null);
        }
      }
    }

    void loadFrame();

    return () => {
      cancelled = true;
    };
  }, [currentTime]);

  useEffect(() => {
    return () => {
      if (frameUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(frameUrl);
      }
    };
  }, [frameUrl]);

  useEffect(() => {
    if (!playing || times.length < 2) {
      return;
    }

    const id = window.setInterval(() => {
      setIndex((prev) => {
        if (prev >= times.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, FRAME_PLAY_MS);

    return () => window.clearInterval(id);
  }, [playing, times.length]);

  const legendUrl = useMemo(() => "/api/radar/legend", []);

  const handleTogglePlay = () => {
    if (prefersReducedMotion) {
      return;
    }
    setPlaying((value) => !value);
  };

  return (
    <section
      aria-labelledby="radar-heading"
      className="flex flex-col gap-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm"
      data-testid="rain-radar-section"
    >
      {prefersReducedMotion ? (
        <p className="text-xs text-[var(--muted)]" data-testid="rain-radar-reduced-motion">
          Animatie staat uit vanwege voorkeur voor minder beweging.
        </p>
      ) : null}
      <header className="flex flex-col gap-1">
        <h2 id="radar-heading" className="text-base font-semibold">
          Regenradar
        </h2>
        <p className="text-sm text-[var(--muted)]">
          5-minuten neerslag over Nederland, laatste circa twee uur.
        </p>
      </header>

      {loadState.status === "loading" ? (
        <p className="text-sm text-[var(--muted)]" data-testid="rain-radar-loading">
          Regenradar laden…
        </p>
      ) : null}

      {loadState.status === "error" ? (
        <AppAlert message={loadState.message} testId="rain-radar-error">
          <button
            type="button"
            className="focus-ring font-medium underline underline-offset-2"
            onClick={() => void fetchTimes()}
          >
            Opnieuw proberen
          </button>
        </AppAlert>
      ) : null}

      {frameLoadError ? (
        <AppAlert message={frameLoadError} testId="rain-radar-frame-error" />
      ) : null}

      {loadState.status === "ready" ? (
        <>
          <RainRadarMap
            latitude={latitude}
            longitude={longitude}
            frameUrl={frameUrl}
            frameTime={currentTime}
          />
          <RainRadarControls
            times={times}
            index={index}
            playing={playing}
            onIndexChange={(next) => {
              setPlaying(false);
              setIndex(next);
            }}
            onTogglePlay={handleTogglePlay}
            onStepBack={() => {
              setPlaying(false);
              setIndex((value) => Math.max(0, value - 1));
            }}
            onStepForward={() => {
              setPlaying(false);
              setIndex((value) => Math.min(times.length - 1, value + 1));
            }}
            disabled={Boolean(frameLoadError)}
            playDisabled={prefersReducedMotion}
          />

          <figure className="flex flex-col gap-2">
            <figcaption className="text-xs font-medium text-[var(--muted)]">
              Neerslagintensiteit (mm/u)
            </figcaption>
            {/* eslint-disable-next-line @next/next/no-img-element -- proxied KNMI legend */}
            <img
              src={legendUrl}
              alt="Legenda neerslagintensiteit in millimeter per uur"
              className="max-h-48 w-auto max-w-full self-start rounded border border-[var(--border)] bg-white"
              loading="lazy"
              decoding="async"
              data-testid="rain-radar-legend"
            />
          </figure>

          {!loadState.data.usingApiKey ? (
            <p className="text-xs text-[var(--muted)]" data-testid="rain-radar-anon-hint">
              Radargegevens via anonieme KNMI WMS-toegang (beperkt quotum per IP).
            </p>
          ) : null}
        </>
      ) : null}
    </section>
  );
}