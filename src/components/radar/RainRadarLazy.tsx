"use client";

import dynamic from "next/dynamic";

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

type RainRadarLazyProps = {
  latitude: number;
  longitude: number;
  placeName: string;
  mapFirst?: boolean;
  layoutEpoch?: number;
};

export function RainRadarLazy({
  latitude,
  longitude,
  placeName,
  mapFirst,
  layoutEpoch,
}: RainRadarLazyProps) {
  return (
    <RainRadarSection
      latitude={latitude}
      longitude={longitude}
      placeName={placeName}
      mapFirst={mapFirst}
      layoutEpoch={layoutEpoch}
    />
  );
}