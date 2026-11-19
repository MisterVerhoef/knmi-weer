export function WeatherPlaceholder() {
  return (
    <section
      aria-labelledby="weer-gebied-kop"
      className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm"
      data-testid="weather-placeholder"
    >
      <h2 id="weer-gebied-kop" className="text-lg font-semibold">
        Locatie &amp; weer
      </h2>
      <p className="mt-3 text-[var(--muted)] leading-relaxed">
        Kies straks een plaats in Nederland. Het actuele weer en de verwachting
        verschijnen hier zodra locatie en server-route beschikbaar zijn (PR 2
        en 3).
      </p>
      <div className="mt-5 flex min-h-[7rem] items-center justify-center rounded-lg border border-dashed border-[var(--border)] bg-[var(--background)]/50 px-4 text-center text-sm text-[var(--muted)]">
        Weergegevens volgen in een volgende release
      </div>
    </section>
  );
}