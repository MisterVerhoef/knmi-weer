"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import {
  buildLocationSearchParams,
  parseLocationFromSearchParams,
  readSavedLocation,
  writeSavedLocation,
  type ChosenLocation,
} from "@/lib/location/persist";
import type { WeatherErrorBody, WeatherForecastResponse } from "@/lib/weather/types";

import { CurrentWeatherCard } from "./CurrentWeatherCard";
import { GeolocationButton } from "./GeolocationButton";
import { LocationSearch } from "./LocationSearch";
import { WeatherErrorBanner } from "./WeatherErrorBanner";
import { WeatherSkeleton } from "./WeatherSkeleton";

const ERROR_MESSAGES: Record<string, string> = {
  out_of_domain:
    "Deze plek valt buiten het Nederlandse KNMI-modelgebied. Kies een locatie in Nederland.",
  invalid_params: "Ongeldige coördinaten.",
  upstream_error:
    "Het weermodel is tijdelijk niet bereikbaar. Probeer het later opnieuw.",
  rate_limited: "Te veel verzoeken. Wacht even en probeer opnieuw.",
};

export function WeatherApp() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [location, setLocation] = useState<ChosenLocation | null>(null);
  const [forecast, setForecast] = useState<WeatherForecastResponse | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [geoHint, setGeoHint] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(false);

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
    setForecast(null);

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
          "error" in body ? body.error.code : "upstream_error";
        setError(
          ERROR_MESSAGES[code] ??
            ("error" in body
              ? body.error.message
              : "Onbekende fout bij het ophalen van het weer."),
        );
        return;
      }

      setForecast(body as WeatherForecastResponse);
    } catch {
      setError(ERROR_MESSAGES.upstream_error);
    } finally {
      setLoading(false);
    }
  }, []);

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
  }, [location, fetchWeather]);

  const handleSelect = (next: {
    name: string;
    latitude: number;
    longitude: number;
  }) => {
    setGeoHint(null);
    applyLocation({
      name: next.name,
      latitude: next.latitude,
      longitude: next.longitude,
    });
  };

  return (
    <div className="flex flex-col gap-6" data-testid="weather-app">
      <section aria-labelledby="location-heading" className="flex flex-col gap-3">
        <h2 id="location-heading" className="text-base font-semibold">
          Locatie
        </h2>
        <LocationSearch onSelect={handleSelect} disabled={loading} />
        <GeolocationButton
          disabled={loading}
          onStatusMessage={setGeoHint}
          onResult={(result) => {
            if (result.ok) {
              handleSelect(result);
            }
          }}
        />
        {geoHint ? (
          <p
            className="text-sm text-[var(--muted)]"
            role="status"
            data-testid="geolocation-status"
          >
            {geoHint}
          </p>
        ) : null}
      </section>

      {!location ? (
        <p className="text-sm text-[var(--muted)]" data-testid="weather-prompt">
          Zoek een plaats of gebruik je locatie om het actuele weer te zien.
        </p>
      ) : null}

      {location && loading ? <WeatherSkeleton /> : null}

      {location && error ? (
        <WeatherErrorBanner
          message={error}
          onRetry={() => void fetchWeather(location)}
        />
      ) : null}

      {location && forecast && !loading && !error ? (
        <CurrentWeatherCard placeName={location.name} forecast={forecast} />
      ) : null}
    </div>
  );
}