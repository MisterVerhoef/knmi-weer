import type { MapStation, StationObservationResponse } from "@/lib/station/types";
import { formatDistanceKmNl } from "@/lib/weather/format";
import type { WarningView, WarningsStatus } from "@/lib/warnings/types";
import type { RadarPinIntensity } from "@/lib/radar/radar-pin-intensity";
import type { WeatherForecastResponse } from "@/lib/weather/types";

import { AirQualityCard } from "../AirQualityCard";
import { AppAlert } from "../AppAlert";
import { CurrentWeatherCard } from "../CurrentWeatherCard";
import { Forecast48h } from "../Forecast48h";
import { MeasuredWeatherCard } from "../MeasuredWeatherCard";
import { StationDataNotice } from "../StationDataNotice";
import { StaleDataNotice } from "../StaleDataNotice";
import { WeatherErrorBanner } from "../WeatherErrorBanner";
import { WeatherSkeleton } from "../WeatherSkeleton";
import { WeatherSourceCredits } from "./WeatherSourceCredits";
import { WeatherWarnings } from "../WeatherWarningCard";

type WeatherFetchError = {
  code: import("@/lib/weather/types").WeatherErrorCode | "offline";
  message: string;
};

type WeatherDetailsContentProps = {
  location: { name: string; latitude: number; longitude: number } | null;
  forecast: WeatherForecastResponse | null;
  loading: boolean;
  error: WeatherFetchError | null;
  stale: boolean;
  stationData: StationObservationResponse | null;
  stationNotice: string | null;
  /** Station picked on the map (shown instead of the nearest one). */
  selectedStation?: MapStation | null;
  /** Id of the nearest station, to detect a non-nearest selection. */
  nearestStationId?: string | null;
  onClearSelectedStation?: () => void;
  showInitialLoadOverlay: boolean;
  onRetryWeather?: () => void;
  onDomainSearchFocus?: () => void;
  forecastLayout?: "default" | "panel";
  warningsStatus?: WarningsStatus | null;
  warnings?: WarningView[];
  /** Shared radar moment («t») on screen; the card is not «Nu» then. */
  sharedMoment?: string | null;
  pinIntensity?: RadarPinIntensity | null;
};

export function WeatherDetailsContent({
  location,
  forecast,
  loading,
  error,
  stale,
  stationData,
  stationNotice,
  selectedStation,
  nearestStationId,
  onClearSelectedStation,
  showInitialLoadOverlay,
  onRetryWeather,
  onDomainSearchFocus,
  forecastLayout = "default",
  warningsStatus = null,
  warnings = [],
  sharedMoment = null,
  pinIntensity = null,
}: WeatherDetailsContentProps) {
  const showSkeleton = location && loading && !forecast;
  const showContent = location && forecast;
  const showSelectedStationNote = Boolean(
    selectedStation &&
      location &&
      selectedStation.id !== nearestStationId,
  );

  return (
    <div
      className="flex flex-col gap-5"
      data-testid="weather-details-content"
    >
      {!location ? (
        <p className="text-sm text-[var(--muted)]" data-testid="weather-prompt">
          Zoek een plaats of gebruik je locatie om het actuele weer te zien.
        </p>
      ) : null}

      {showSkeleton ? <WeatherSkeleton /> : null}

      {error?.code === "out_of_domain" ? (
        <AppAlert message={error.message} testId="weather-domain-alert">
          <button
            type="button"
            className="focus-ring text-left font-medium underline decoration-[var(--error-fg)] underline-offset-2"
            onClick={onDomainSearchFocus}
          >
            Zoek een plaats in Nederland
          </button>
        </AppAlert>
      ) : null}

      {error && error.code !== "out_of_domain" ? (
        <WeatherErrorBanner
          message={error.message}
          onRetry={onRetryWeather}
        />
      ) : null}

      <StaleDataNotice visible={Boolean(showContent && stale)} />

      {showContent ? (
        <div
          className={`flex flex-col gap-5 ${showInitialLoadOverlay ? "opacity-60" : ""}`}
          aria-busy={showInitialLoadOverlay || undefined}
        >
          <WeatherWarnings
            status={warningsStatus}
            warnings={warnings}
            location={location}
          />
          <CurrentWeatherCard
            placeName={location.name}
            forecast={forecast}
            sharedMoment={sharedMoment}
            pinIntensity={pinIntensity}
          />
          {showSelectedStationNote && selectedStation && location ? (
            <div
              className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-[var(--border)] bg-[var(--background)]/80 px-3 py-2 text-sm"
              data-testid="station-selected-note"
            >
              <p className="text-[var(--muted)]">
                Gekozen op kaart:{" "}
                <span className="font-semibold text-[var(--foreground)]">
                  {selectedStation.name}
                </span>{" "}
                ·{" "}
                {formatDistanceKmNl(stationData?.station.distanceKm ?? 0)} van{" "}
                {location.name}
              </p>
              <button
                type="button"
                className="focus-ring rounded-md border border-[var(--border)] bg-[var(--card)] px-2 py-1 text-xs font-medium"
                data-testid="station-reset"
                onClick={onClearSelectedStation}
              >
                Terug naar dichtstbijzijnde
              </button>
            </div>
          ) : null}
          {stationData ? (
            <MeasuredWeatherCard data={stationData} />
          ) : stationNotice ? (
            <StationDataNotice message={stationNotice} />
          ) : null}
          <Forecast48h forecast={forecast} layout={forecastLayout} />
          <AirQualityCard
            latitude={location.latitude}
            longitude={location.longitude}
          />
        </div>
      ) : null}

      <WeatherSourceCredits compact />
    </div>
  );
}