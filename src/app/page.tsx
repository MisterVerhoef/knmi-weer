import { Suspense } from "react";

import { SiteFooter } from "@/components/SiteFooter";
import { WeatherApp } from "@/components/WeatherApp";
import { WeatherSkeleton } from "@/components/WeatherSkeleton";

function WeatherAppFallback() {
  return (
    <div className="flex flex-col gap-6" data-testid="weather-app-loading">
      <div className="h-11 w-full animate-pulse rounded-lg bg-[var(--border)]" />
      <WeatherSkeleton />
    </div>
  );
}

export default function Home() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-[var(--border)] bg-[var(--card)] px-4 py-5 shadow-sm">
        <div className="mx-auto flex w-full max-w-4xl items-center gap-3">
          <div
            aria-hidden
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-lg font-bold text-white"
          >
            K
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              KNMI Weer
            </h1>
            <p className="text-sm text-[var(--muted)]">
              Persoonlijk weeroverzicht voor Nederland
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
        <Suspense fallback={<WeatherAppFallback />}>
          <WeatherApp />
        </Suspense>
      </main>

      <SiteFooter />
    </div>
  );
}