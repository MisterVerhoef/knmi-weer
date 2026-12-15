type WeatherErrorBannerProps = {
  message: string;
  onRetry?: () => void;
};

export function WeatherErrorBanner({
  message,
  onRetry,
}: WeatherErrorBannerProps) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-[var(--error-border)] bg-[var(--error-bg)] p-4 text-[var(--foreground)]"
      data-testid="weather-error"
    >
      <p className="font-medium">Weer niet beschikbaar</p>
      <p className="mt-1 text-sm text-[var(--muted)]">{message}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="focus-ring mt-4 rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--on-accent)]"
        >
          Opnieuw proberen
        </button>
      ) : null}
    </div>
  );
}