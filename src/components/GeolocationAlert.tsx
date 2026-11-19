import { AppAlert } from "./AppAlert";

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
        <AppAlert message={message} testId="geolocation-alert" />
      ) : (
        <div className="h-0" />
      )}
    </div>
  );
}