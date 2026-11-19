export function WeatherSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Weer laden"
      className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm"
      data-testid="weather-skeleton"
    >
      <div className="h-6 w-40 animate-pulse rounded bg-[var(--border)]" />
      <div className="mt-6 h-16 w-28 animate-pulse rounded bg-[var(--border)]" />
      <ul className="mt-8 grid gap-4 sm:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <li
            key={i}
            className="h-14 animate-pulse rounded-lg bg-[var(--border)]"
          />
        ))}
      </ul>
    </section>
  );
}