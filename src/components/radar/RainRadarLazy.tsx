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
        className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 text-sm text-[var(--muted)]"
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
};

export function RainRadarLazy({
  latitude,
  longitude,
  placeName,
}: RainRadarLazyProps) {
  return (
    <RainRadarSection
      latitude={latitude}
      longitude={longitude}
      placeName={placeName}
    />
  );
}