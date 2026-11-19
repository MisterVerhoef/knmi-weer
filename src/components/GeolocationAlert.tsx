import { IconAlert } from "./icons/WeatherIcons";

type GeolocationAlertProps = {
  message: string | null;
};

export function GeolocationAlert({ message }: GeolocationAlertProps) {
  return (
    <div
      className="min-h-12"
      data-testid="geolocation-alert-slot"
      aria-hidden={!message}
    >
      {message ? (
        <div
          role="alert"
          className="flex gap-2 rounded-lg border border-[var(--error-border)] bg-[var(--error-bg)] px-3 py-2.5 text-sm text-[var(--error-fg)]"
          data-testid="geolocation-alert"
        >
          <IconAlert className="mt-0.5 shrink-0 text-[var(--error-fg)]" />
          <p>{message}</p>
        </div>
      ) : (
        <div className="h-0" />
      )}
    </div>
  );
}