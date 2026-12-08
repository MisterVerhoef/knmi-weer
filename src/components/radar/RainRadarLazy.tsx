"use client";

import dynamic from "next/dynamic";

import type { StationsResponse } from "@/lib/station/types";

const RainRadarSection = dynamic(
  () =>
    import("./RainRadarSection").then((mod) => ({
      default: mod.RainRadarSection,
    })),
  {
    ssr: false,
    loading: () => (
      <section
        className="flex h-full w-full items-center justify-center bg-[var(--background)] p-4 text-sm text-[var(--muted)]"
        data-testid="rain-radar-lazy-placeholder"
      >
        Regenradar laden…
      </section>
    ),
  },
);

import type { MapFitPadding } from "@/lib/radar/map-fit-padding";
import type { PinRainState } from "@/lib/radar/pin-rain";
import type { WarningView } from "@/lib/warnings/types";
import type { MapStation } from "@/lib/station/types";

type RainRadarLazyProps = {
  latitude: number;
  longitude: number;
  placeName: string;
  mapFirst?: boolean;
  layoutEpoch?: number;
  fitPadding?: MapFitPadding;
  hideMapChrome?: boolean;
  onStationSelect?: (station: MapStation | null) => void;
  selectedStationId?: string | null;
  onStationsLoaded?: (data: StationsResponse) => void;
  warnings?: WarningView[];
  initialTime?: string | null;
  onTimeChange?: (time: string | null) => void;
  onSharedTimeExpired?: () => void;
  onSharedViewChange?: (time: string | null) => void;
  onPinRainChange?: (state: PinRainState) => void;
  onChromeHeightChange?: (px: number) => void;
};

export function RainRadarLazy({
  latitude,
  longitude,
  placeName,
  mapFirst,
  layoutEpoch,
  fitPadding,
  hideMapChrome,
  onStationSelect,
  selectedStationId,
  onStationsLoaded,
  warnings = [],
  initialTime,
  onTimeChange,
  onSharedTimeExpired,
  onSharedViewChange,
  onPinRainChange,
  onChromeHeightChange,
}: RainRadarLazyProps) {
  return (
    <RainRadarSection
      latitude={latitude}
      longitude={longitude}
      placeName={placeName}
      mapFirst={mapFirst}
      layoutEpoch={layoutEpoch}
      fitPadding={fitPadding}
      hideMapChrome={hideMapChrome}
      onStationSelect={onStationSelect}
      selectedStationId={selectedStationId}
      onStationsLoaded={onStationsLoaded}
      warnings={warnings}
      initialTime={initialTime}
      onTimeChange={onTimeChange}
      onSharedTimeExpired={onSharedTimeExpired}
      onSharedViewChange={onSharedViewChange}
      onPinRainChange={onPinRainChange}
      onChromeHeightChange={onChromeHeightChange}
    />
  );
}
