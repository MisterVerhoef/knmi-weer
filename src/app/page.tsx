import { Suspense } from "react";

import { WeatherApp } from "@/components/WeatherApp";

function WeatherAppFallback() {
  return (
    <div
      className="flex h-dvh w-full items-center justify-center bg-[var(--background)] text-sm text-[var(--muted)]"
      data-testid="weather-app-loading"
    >
      Laden…
    </div>
  );
}

export default function Home() {
  return (
    <main className="map-first-page">
      <a href="#map-focus-target" className="map-first-skip-link focus-ring">
        Ga naar kaart
      </a>
      <h1 className="sr-only">KNMI Weer</h1>
      <Suspense fallback={<WeatherAppFallback />}>
        <WeatherApp />
      </Suspense>
    </main>
  );
}