"use client";

import { isInModelDomain } from "@/lib/location/persist";

import { IconLocate } from "./icons/WeatherIcons";

export type GeolocationResult =
  | { ok: true; latitude: number; longitude: number; name: string }
  | { ok: false; message: string };

type GeolocationButtonProps = {
  disabled?: boolean;
  onResult: (result: GeolocationResult) => void;
  onStatusMessage?: (message: string | null) => void;
};

export function GeolocationButton({
  disabled,
  onResult,
  onStatusMessage,
}: GeolocationButtonProps) {
  const handleClick = () => {
    if (!navigator.geolocation) {
      const message =
        "Je locatie is niet beschikbaar in deze browser. Zoek een plaats.";
      onStatusMessage?.(message);
      onResult({ ok: false, message });
      return;
    }

    onStatusMessage?.("Locatie ophalen…");

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        if (!isInModelDomain(latitude, longitude)) {
          const message =
            "Je locatie valt buiten het Nederlandse KNMI-modelgebied. Kies een plek in Nederland.";
          onStatusMessage?.(message);
          onResult({ ok: false, message });
          return;
        }
        onStatusMessage?.(null);
        onResult({
          ok: true,
          latitude,
          longitude,
          name: "Mijn locatie",
        });
      },
      (error) => {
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
        onStatusMessage?.(message);
        onResult({ ok: false, message });
      },
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 300_000 },
    );
  };

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={handleClick}
      className="focus-ring inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-4 py-2.5 text-sm font-medium text-[var(--foreground)] hover:bg-[var(--background)] disabled:opacity-50 sm:w-auto"
      data-testid="geolocation-button"
    >
      <IconLocate className="text-[var(--accent)]" />
      Gebruik mijn locatie
    </button>
  );
}