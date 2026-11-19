"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import {
  buildLocationSearchParams,
  parseLocationFromSearchParams,
  readSavedLocation,
  writeSavedLocation,
  type ChosenLocation,
} from "@/lib/location/persist";
import {
  resolveWeatherErrorMessage,
  weatherErrorAllowsRetry,
} from "@/lib/weather/errors-client";
import type { StationObservationResponse } from "@/lib/station/types";
import type { WeatherErrorBody, WeatherForecastResponse } from "@/lib/weather/types";

import { AppAlert } from "./AppAlert";
import { CurrentWeatherCard } from "./CurrentWeatherCard";
import { MeasuredWeatherCard } from "./MeasuredWeatherCard";
import { StationDataNotice } from "./StationDataNotice";
import { Forecast48h } from "./Forecast48h";
import { GeolocationAlert } from "./GeolocationAlert";
import { GeolocationButton } from "./GeolocationButton";
import { LocationSearch } from "./LocationSearch";
import { StaleDataNotice } from "./StaleDataNotice";
import { WeatherErrorBanner } from "./WeatherErrorBanner";
import { WeatherSkeleton } from "./WeatherSkeleton";
import { RainRadarLazy } from "./radar/RainRadarLazy";

type WeatherFetchError = {
  code: import("@/lib/weather/types").WeatherErrorCode | "offline";
  message: string;
};

export function WeatherApp() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [location, setLocation] = useState<ChosenLocation | null>(null);
  const [forecast, setForecast] = useState<WeatherForecastResponse | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<WeatherFetchError | null>(null);
  const [stale, setStale] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [stationData, setStationData] =
    useState<StationObservationResponse | null>(null);
  const [stationNotice, setStationNotice] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(false);
  const forecastRef = useRef<WeatherForecastResponse | null>(null);
  const locationSearchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    forecastRef.current = forecast;
  }, [forecast]);

  const applyLocation = useCallback(
    (next: ChosenLocation) => {
      setLocation(next);
      writeSavedLocation(next);
      const params = buildLocationSearchParams(next);
      router.replace(`/?${params.toString()}`, { scroll: false });
    },
    [router],
  );

  const fetchWeather = useCallback(async (loc: ChosenLocation) => {
    setLoading(true);
    setError(null);

    const hadData = forecastRef.current !== null;

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setError({
        code: "offline",
        message: resolveWeatherErrorMessage("offline"),
      });
      if (hadData) {
        setStale(true);
      }
      setLoading(false);
      return;
    }

    try {
      const params = new URLSearchParams({
        lat: String(loc.latitude),
        lon: String(loc.longitude),
      });
      const response = await fetch(`/api/weather?${params}`);
      const body = (await response.json()) as
        | WeatherForecastResponse
        | WeatherErrorBody;

      if (!response.ok) {
        const code =
          "error" in body ? body.error.code : ("upstream_error" as const);
        setError({
          code,
          message: resolveWeatherErrorMessage(code),
        });
        if (hadData) {
          setStale(true);
        }
        setLoading(false);
        return;
      }

      setForecast(body as WeatherForecastResponse);
      setStale(false);
    } catch {
      setError({
        code: "upstream_error",
        message: resolveWeatherErrorMessage("upstream_error"),
      });
      if (hadData) {
        setStale(true);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchStation = useCallback(async (loc: ChosenLocation) => {
    setStationNotice(null);

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setStationData(null);
      setStationNotice(
        "Meetgegevens van het dichtstbijzijnde KNMI-station zijn nu niet beschikbaar.",
      );
      return;
    }

    try {
      const params = new URLSearchParams({
        lat: String(loc.latitude),
        lon: String(loc.longitude),
      });
      const response = await fetch(`/api/station?${params}`);
      const body = (await response.json()) as
        | StationObservationResponse
        | { error?: { code?: string } };

      if (!response.ok) {
        setStationData(null);
        setStationNotice(
          "Meetgegevens van het dichtstbijzijnde KNMI-station zijn nu niet beschikbaar.",
        );
        return;
      }

      setStationData(body as StationObservationResponse);
      setStationNotice(null);
    } catch {
      setStationData(null);
      setStationNotice(
        "Meetgegevens van het dichtstbijzijnde KNMI-station konden niet worden geladen.",
      );
    }
  }, []);

  useEffect(() => {
    const onOnline = () => {
      if (location && error?.code === "offline") {
        void fetchWeather(location);
      }
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [location, error?.code, fetchWeather]);

  useEffect(() => {
    if (initialized) {
      return;
    }
    const fromUrl = parseLocationFromSearchParams(searchParams);
    const fromStorage = readSavedLocation();
    const initial = fromUrl ?? fromStorage;
    if (initial) {
      applyLocation(initial);
    }
    setInitialized(true);
  }, [initialized, searchParams, applyLocation]);

  useEffect(() => {
    if (!location) {
      return;
    }
    void fetchWeather(location);
    void fetchStation(location);
  }, [location, fetchWeather, fetchStation]);

  const handleSelect = (next: {
    name: string;
    latitude: number;
    longitude: number;
  }) => {
    setGeoError(null);
    const sameCoords =
      location &&
      location.latitude === next.latitude &&
      location.longitude === next.longitude;
    if (!sameCoords) {
      setForecast(null);
      setStale(false);
      setStationData(null);
      setStationNotice(null);
    }
    applyLocation({
      name: next.name,
      latitude: next.latitude,
      longitude: next.longitude,
    });
  };

  const showSkeleton = location && loading && !forecast;
  const showContent = location && forecast;
  const showInitialLoadOverlay = location && loading && forecast !== null;

  return (
    <div className="flex flex-col gap-6" data-testid="weather-app">
      <section aria-labelledby="location-heading" className="flex flex-col gap-3">
        <h2 id="location-heading" className="text-base font-semibold">
          Locatie
        </h2>
        <LocationSearch
          onSelect={handleSelect}
          disabled={loading}
          selectedPlaceName={location?.name ?? null}
          inputRef={locationSearchRef}
        />
        <GeolocationButton
          disabled={loading}
          onError={setGeoError}
          onResult={(result) => {
            if (result.ok) {
              handleSelect(result);
            }
          }}
        />
        <GeolocationAlert message={geoError} />
      </section>

      {!location ? (
        <p className="text-sm text-[var(--muted)]" data-testid="weather-prompt">
          Zoek een plaats of gebruik je locatie om het actuele weer te zien.
        </p>
      ) : null}

      {showSkeleton ? <WeatherSkeleton /> : null}

      {error?.code === "out_of_domain" ? (
        <AppAlert
          message={error.message}
          testId="weather-domain-alert"
        >
          <button
            type="button"
            className="focus-ring text-left font-medium underline decoration-[var(--error-fg)] underline-offset-2"
            onClick={() => locationSearchRef.current?.focus()}
          >
            Zoek een plaats in Nederland
          </button>
        </AppAlert>
      ) : null}

      {error && error.code !== "out_of_domain" ? (
        <WeatherErrorBanner
          message={error.message}
          onRetry={
            location && weatherErrorAllowsRetry(error.code)
              ? () => void fetchWeather(location)
              : undefined
          }
        />
      ) : null}

      <StaleDataNotice visible={Boolean(showContent && stale)} />

      {showContent ? (
        <div
          className={`flex flex-col gap-6 ${showInitialLoadOverlay ? "opacity-60" : ""}`}
          aria-busy={showInitialLoadOverlay || undefined}
        >
          <CurrentWeatherCard placeName={location.name} forecast={forecast} />
          {stationData ? (
            <MeasuredWeatherCard data={stationData} />
          ) : stationNotice ? (
            <StationDataNotice message={stationNotice} />
          ) : null}
          <Forecast48h forecast={forecast} />
          <RainRadarLazy
            latitude={location.latitude}
            longitude={location.longitude}
            placeName={location.name}
          />
        </div>
      ) : null}
    </div>
  );
}