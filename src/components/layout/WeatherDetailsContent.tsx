import type { StationObservationResponse } from "@/lib/station/types";
import type { WeatherForecastResponse } from "@/lib/weather/types";

import { AppAlert } from "../AppAlert";
import { CurrentWeatherCard } from "../CurrentWeatherCard";
import { Forecast48h } from "../Forecast48h";
import { MeasuredWeatherCard } from "../MeasuredWeatherCard";
import { StationDataNotice } from "../StationDataNotice";
import { StaleDataNotice } from "../StaleDataNotice";
import { WeatherErrorBanner } from "../WeatherErrorBanner";
import { WeatherSkeleton } from "../WeatherSkeleton";
import { WeatherSourceCredits } from "./WeatherSourceCredits";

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
  showInitialLoadOverlay: boolean;
  onRetryWeather?: () => void;
  onDomainSearchFocus?: () => void;
  forecastLayout?: "default" | "panel";
};

export function WeatherDetailsContent({
  location,
  forecast,
  loading,
  error,
  stale,
  stationData,
  stationNotice,
  showInitialLoadOverlay,
  onRetryWeather,
  onDomainSearchFocus,
  forecastLayout = "default",
}: WeatherDetailsContentProps) {
  const showSkeleton = location && loading && !forecast;
  const showContent = location && forecast;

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
          <CurrentWeatherCard placeName={location.name} forecast={forecast} />
          {stationData ? (
            <MeasuredWeatherCard data={stationData} />
          ) : stationNotice ? (
            <StationDataNotice message={stationNotice} />
          ) : null}
          <Forecast48h forecast={forecast} layout={forecastLayout} />
        </div>
      ) : null}

      <WeatherSourceCredits compact />
    </div>
  );
}