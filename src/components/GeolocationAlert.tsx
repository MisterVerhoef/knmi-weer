import { AppAlert } from "./AppAlert";

type GeolocationAlertProps = {
  message: string | null;
};

export function GeolocationAlert({ message }: GeolocationAlertProps) {
  return (
    <div
      className={message ? "min-h-12" : "min-h-0"}
      data-testid="geolocation-alert-slot"
      aria-hidden={!message}
    >
      {message ? (
        <AppAlert message={message} testId="geolocation-alert" />
      ) : null}
    </div>
  );
}