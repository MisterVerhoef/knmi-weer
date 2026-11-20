"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { FRAME_HOLD_LAST_MS, FRAME_PLAY_MS } from "@/lib/radar/constants";
import { resolveRadarErrorMessage } from "@/lib/radar/errors-client";
import type { RadarErrorCode } from "@/lib/radar/errors";
import { radarBlobHasPrecipitation } from "@/lib/radar/frame-precipitation";
import type { MapFitPadding } from "@/lib/radar/map-fit-padding";
import type { RadarTimesPayload } from "@/lib/radar/wms";

import { AppAlert } from "../AppAlert";
import { StationDataNotice } from "../StationDataNotice";
import { RainRadarControls } from "./RainRadarControls";
import { RainRadarLegend } from "./RainRadarLegend";
import { RainRadarMap } from "./RainRadarMap";

type RainRadarSectionProps = {
  latitude: number;
  longitude: number;
  placeName: string;
  mapFirst?: boolean;
  layoutEpoch?: number;
  fitPadding?: MapFitPadding;
  hideMapChrome?: boolean;
};

type RadarLoadState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; data: RadarTimesPayload }
  | { status: "error"; code: RadarErrorCode; message: string };

type PrecipitationWindowState = "unknown" | "empty" | "has_precip";

function buildFrameUrl(time: string): string {
  const params = new URLSearchParams({ time });
  return `/api/radar/frame?${params.toString()}`;
}

export function RainRadarSection({
  latitude,
  longitude,
  placeName,
  mapFirst = false,
  layoutEpoch,
  fitPadding,
  hideMapChrome,
}: RainRadarSectionProps) {
  const [loadState, setLoadState] = useState<RadarLoadState>({ status: "idle" });
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [frameUrl, setFrameUrl] = useState<string | null>(null);
  const [frameLoadError, setFrameLoadError] = useState<string | null>(null);
  const [frameLoadErrorCode, setFrameLoadErrorCode] =
    useState<RadarErrorCode | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [precipState, setPrecipState] = useState<PrecipitationWindowState>("unknown");
  const [noticesHost, setNoticesHost] = useState<HTMLElement | null>(null);

  const indexRef = useRef(0);
  const playingRef = useRef(false);

  const times = loadState.status === "ready" ? loadState.data.times : [];
  const currentTime = times[index] ?? null;

  useEffect(() => {
    indexRef.current = index;
  }, [index]);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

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
    setPrecipState("unknown");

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
      if (data.times.length === 0) {
        setLoadState({ status: "ready", data });
        setPrecipState("empty");
        return;
      }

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
    if (!mapFirst) {
      return;
    }
    setNoticesHost(document.getElementById("map-first-notices-root"));
  }, [mapFirst]);

  useEffect(() => {
    if (loadState.status !== "ready") {
      return;
    }
    const refreshIfStale = () => {
      const latest = loadState.data.defaultTime;
      const ageMs = Date.now() - new Date(latest).getTime();
      if (ageMs > 4 * 60 * 1000) {
        void fetchTimes();
      }
    };
    refreshIfStale();
    const id = window.setInterval(refreshIfStale, 60_000);
    return () => window.clearInterval(id);
  }, [loadState, fetchTimes]);

  useEffect(() => {
    if (!currentTime) {
      setFrameUrl(null);
      return;
    }

    let cancelled = false;
    const url = buildFrameUrl(currentTime);

    async function loadFrame() {
      setFrameLoadError(null);
      setFrameLoadErrorCode(null);
      try {
        const response = await fetch(url);
        if (!response.ok) {
          const body = (await response.json().catch(() => ({}))) as {
            error?: { code?: RadarErrorCode };
          };
          const code = body.error?.code ?? "upstream_error";
          if (!cancelled) {
            setFrameLoadError(resolveRadarErrorMessage(code));
            setFrameLoadErrorCode(code);
            if (code !== "rate_limited") {
              setFrameUrl(null);
            }
          }
          return;
        }
        const blob = await response.blob();
        if (cancelled) {
          return;
        }

        if (indexRef.current === times.length - 1 && precipState === "unknown") {
          const hasPrecip = await radarBlobHasPrecipitation(blob);
          if (!cancelled) {
            setPrecipState(hasPrecip ? "has_precip" : "empty");
          }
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
          setFrameLoadErrorCode("upstream_error");
          setFrameUrl(null);
        }
      }
    }

    void loadFrame();

    return () => {
      cancelled = true;
    };
  }, [currentTime, times.length, precipState]);

  useEffect(() => {
    return () => {
      if (frameUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(frameUrl);
      }
    };
  }, [frameUrl]);

  useEffect(() => {
    if (!playing || times.length < 2 || prefersReducedMotion) {
      return;
    }

    let cancelled = false;
    let timeoutId = 0;

    const schedule = () => {
      const currentIndex = indexRef.current;
      const delay =
        currentIndex >= times.length - 1 ? FRAME_HOLD_LAST_MS : FRAME_PLAY_MS;

      timeoutId = window.setTimeout(() => {
        if (cancelled || !playingRef.current) {
          return;
        }
        const next =
          currentIndex >= times.length - 1 ? 0 : currentIndex + 1;
        setIndex(next);
        indexRef.current = next;
        schedule();
      }, delay);
    };

    schedule();

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [playing, times.length, prefersReducedMotion]);

  const handleTogglePlay = () => {
    if (prefersReducedMotion) {
      return;
    }
    setPlaying((value) => !value);
  };

  const showEmptyWindow =
    loadState.status === "ready" &&
    (times.length === 0 || precipState === "empty");

  const showAnonFootnote =
    loadState.status === "ready" && !loadState.data.usingApiKey;
  const frameLagNotice =
    currentTime &&
    Date.now() - new Date(currentTime).getTime() > 20 * 60 * 1000
      ? "Radar loopt achter"
      : null;

  const controlsProps = {
    times,
    index,
    playing,
    onIndexChange: (next: number) => {
      setPlaying(false);
      setIndex(next);
    },
    onTogglePlay: handleTogglePlay,
    onStepBack: () => {
      setPlaying(false);
      setIndex((value) => Math.max(0, value - 1));
    },
    onStepForward: () => {
      setPlaying(false);
      setIndex((value) => Math.min(times.length - 1, value + 1));
    },
    disabled:
      frameLoadErrorCode !== null && frameLoadErrorCode !== "rate_limited",
    playDisabled: prefersReducedMotion,
    lagNotice: frameLagNotice,
    anonFootnote: showAnonFootnote
      ? "Radargegevens via anonieme KNMI WMS-toegang (beperkt quotum per IP)."
      : null,
  } as const;

  const controls =
    loadState.status === "ready" && times.length > 0 ? (
      <RainRadarControls {...controlsProps} mapFirst={mapFirst} />
    ) : null;

  const hasStatusNotices =
    prefersReducedMotion ||
    loadState.status === "loading" ||
    loadState.status === "error" ||
    Boolean(frameLoadError) ||
    showEmptyWindow;

  const statusBlocks = (
    <>
      {prefersReducedMotion ? (
        <p className="text-xs text-[var(--muted)]" data-testid="rain-radar-reduced-motion">
          Animatie staat uit vanwege voorkeur voor minder beweging.
        </p>
      ) : null}

      {loadState.status === "loading" ? (
        <StationDataNotice
          message="Regenradar laden…"
          testId="rain-radar-loading"
        />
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

      {showEmptyWindow ? (
        <StationDataNotice
          message="Geen neerslag in de afgelopen 2 uur."
          testId="rain-radar-empty"
        />
      ) : null}

      {loadState.status === "ready" && !loadState.data.usingApiKey && !mapFirst ? (
        <p className="text-xs text-[var(--muted)]" data-testid="rain-radar-anon-hint">
          Radargegevens via anonieme KNMI WMS-toegang (beperkt quotum per IP).
        </p>
      ) : null}
    </>
  );

  const mapNode =
    loadState.status === "ready" && times.length > 0 ? (
      <RainRadarMap
        latitude={latitude}
        longitude={longitude}
        placeName={placeName}
        frameUrl={frameUrl}
        frameTime={currentTime}
        layoutEpoch={layoutEpoch}
        fitPadding={fitPadding}
        preferNlFill={mapFirst}
        onFrameOverlayError={() =>
          setFrameLoadError(resolveRadarErrorMessage("upstream_error"))
        }
        className={
          mapFirst
            ? "rain-radar-map--fullscreen h-full w-full overflow-hidden rounded-none border-0"
            : undefined
        }
      />
    ) : mapFirst ? (
      <RainRadarMap
        latitude={latitude}
        longitude={longitude}
        placeName={placeName}
        frameUrl={null}
        frameTime={null}
        layoutEpoch={layoutEpoch}
        fitPadding={fitPadding}
        preferNlFill
        className="rain-radar-map--fullscreen h-full w-full overflow-hidden rounded-none border-0"
      />
    ) : null;

  if (mapFirst) {
    return (
      <section
        aria-labelledby="radar-heading"
        className="rain-radar-section--map-first"
        data-testid="rain-radar-section"
      >
        <h2 id="radar-heading" className="sr-only">
          Regenradar
        </h2>
        <div className="map-first-map-surface">{mapNode}</div>
        {mapFirst && noticesHost && hasStatusNotices
          ? createPortal(
              <div className="map-first-notices" data-testid="rain-radar-status">
                {statusBlocks}
              </div>,
              noticesHost,
            )
          : null}
        <div className="map-first-chrome-layer" data-testid="rain-radar-ui-layer">
          {loadState.status === "ready" && times.length > 0 && !hideMapChrome ? (
            <div
              className="rain-radar-chrome-overlay rain-radar-chrome-overlay--map-first"
              data-testid="rain-radar-chrome"
            >
              {controls}
              <RainRadarLegend mapFirst />
            </div>
          ) : null}
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="radar-heading"
      className="flex flex-col gap-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm"
      data-testid="rain-radar-section"
    >
      <header className="flex flex-col gap-1">
        <h2 id="radar-heading" className="text-base font-semibold">
          Regenradar
        </h2>
        <p className="text-sm text-[var(--muted)]">
          5-minuten neerslag over Nederland, laatste circa twee uur.
        </p>
      </header>
      {statusBlocks}
      {loadState.status === "ready" && times.length > 0 ? (
        <>
          {mapNode}
          {controls}
          <RainRadarLegend />
        </>
      ) : null}
    </section>
  );
}