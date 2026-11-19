"use client";

import { useState } from "react";

import { isInModelDomain } from "@/lib/location/persist";

import { IconLocate } from "./icons/WeatherIcons";

export type GeolocationResult =
  | { ok: true; latitude: number; longitude: number; name: string }
  | { ok: false; message: string };

type GeolocationButtonProps = {
  disabled?: boolean;
  onResult: (result: GeolocationResult) => void;
  onError?: (message: string | null) => void;
  /** Icon-only control for compact map header */
  variant?: "default" | "icon";
};

export function GeolocationButton({
  disabled,
  onResult,
  onError,
  variant = "default",
}: GeolocationButtonProps) {
  const [busy, setBusy] = useState(false);

  const handleClick = () => {
    if (busy) {
      return;
    }

    if (!navigator.geolocation) {
      const message =
        "Je locatie is niet beschikbaar in deze browser. Zoek een plaats.";
      onError?.(message);
      onResult({ ok: false, message });
      return;
    }

    setBusy(true);
    onError?.(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        setBusy(false);
        if (!isInModelDomain(latitude, longitude)) {
          const message =
            "Je locatie valt buiten het Nederlandse KNMI-modelgebied. Kies een plek in Nederland.";
          onError?.(message);
          onResult({ ok: false, message });
          return;
        }
        onError?.(null);
        onResult({
          ok: true,
          latitude,
          longitude,
          name: "Mijn locatie",
        });
      },
      (error) => {
        setBusy(false);
        let message: string;
        switch (error.code) {
          case error.PERMISSION_DENIED:
            message =
              "Toegang tot je locatie is geweigerd. Zoek een plaats of geef toestemming in je browser.";
            break;
          case error.POSITION_UNAVAILABLE:
            message =
              "Je locatie is niet beschikbaar. Probeer het later opnieuw of zoek een plaats.";
            break;
          default:
            message =
              "Locatie ophalen is mislukt. Probeer het opnieuw of zoek een plaats.";
        }
        onError?.(message);
        onResult({ ok: false, message });
      },
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 300_000 },
    );
  };

  const isDisabled = disabled || busy;

  const isIcon = variant === "icon";

  return (
    <button
      type="button"
      disabled={isDisabled}
      onClick={handleClick}
      aria-busy={busy}
      aria-label={isIcon ? (busy ? "Locatie ophalen" : "Gebruik mijn locatie") : undefined}
      className={
        isIcon
          ? "focus-ring geolocation-button--icon inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] hover:bg-[var(--background)] disabled:opacity-60"
          : "focus-ring inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-4 py-2.5 text-sm font-medium text-[var(--foreground)] hover:bg-[var(--background)] disabled:opacity-60 sm:w-auto"
      }
      data-testid="geolocation-button"
    >
      <IconLocate
        className={`text-[var(--accent)] ${busy ? "animate-pulse" : ""}`}
      />
      {isIcon ? (
        <span className="sr-only">
          {busy ? "Locatie ophalen…" : "Gebruik mijn locatie"}
        </span>
      ) : busy ? (
        "Locatie ophalen…"
      ) : (
        "Gebruik mijn locatie"
      )}
    </button>
  );
}