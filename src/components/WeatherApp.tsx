"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createPortal } from "react-dom";

import { mapFitPaddingForLayout } from "@/lib/radar/map-fit-padding";
import { useMediaQuery } from "@/lib/use-media-query";
import { usePersistentFlag } from "@/lib/use-persistent-flag";
import { TOP_PANEL_COLLAPSED_KEY } from "@/lib/ui-prefs";

import {
  buildLocationSearchParams,
  buildShareUrl,
  parseLocationFromSearchParams,
  parseSharedTimeFromSearchParams,
  readSavedLocation,
  writeSavedLocation,
  type ChosenLocation,
} from "@/lib/location/persist";
import {
  resolveWeatherErrorMessage,
  weatherErrorAllowsRetry,
} from "@/lib/weather/errors-client";
import type {
  MapStation,
  StationObservationResponse,
  StationsResponse,
} from "@/lib/station/types";
import {
  freshestMeasurement,
  nearestMeasuringStation,
  stationToResponse,
} from "@/lib/station/map-stations";
import { highestWarningColor } from "./WeatherWarningCard";
import type { WarningView, WarningsResponse, WarningsStatus } from "@/lib/warnings/types";
import type { WeatherErrorBody, WeatherForecastResponse } from "@/lib/weather/types";

import { IconChevronUp, IconClose, IconSearch } from "./icons/ChromeIcons";
import { GeolocationAlert } from "./GeolocationAlert";
import { ThemeMenu } from "./ThemeMenu";
import { Toast } from "./Toast";
import { GeolocationButton } from "./GeolocationButton";
import { LocationSearch } from "./LocationSearch";
import {
  FavoriteToggleButton,
  PlaceActions,
  ShareLinkButton,
} from "./PlaceActions";
import { useFavorites } from "@/lib/location/use-favorites";
import type { FavoritePlace } from "@/lib/location/favorites";
import type { PinRainState } from "@/lib/radar/pin-rain";
import { FavoriteChips } from "./FavoriteChips";
import { WeatherNowPlate } from "./WeatherNowPlate";
import {
  WeatherBottomSheet,
  type BottomSheetSnap,
} from "./layout/WeatherBottomSheet";
import { WeatherDetailsContent } from "./layout/WeatherDetailsContent";
import { WeatherPeekBar } from "./layout/WeatherPeekBar";
import { WeatherSidePanel } from "./layout/WeatherSidePanel";
import { RainRadarLazy } from "./radar/RainRadarLazy";

const NL_MAP_LAT = 52.2;
const NL_MAP_LON = 5.3;
const DEFAULT_CHROME_BOTTOM_PX = 112;

type WeatherFetchError = {
  code: import("@/lib/weather/types").WeatherErrorCode | "offline";
  message: string;
};

export function WeatherApp() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [location, setLocation] = useState<ChosenLocation | null>(null);
  // Radar time from a shared link («t»), applied once by the radar; afterwards
  // the radar reports the time it shows so the URL always matches the view.
  const [initialSharedTime] = useState(() =>
    parseSharedTimeFromSearchParams(searchParams),
  );
  const sharedTimeRef = useRef<string | null>(initialSharedTime);
  // The shared radar moment currently on screen (null = the "nu" frame): the
  // chip is shown and the detail panel must not claim «Nu» while set.
  const [sharedMoment, setSharedMoment] = useState<string | null>(null);
  // A shared time that is valid but no longer in the radar window: the radar
  // falls back to "now" and a short explanation is shown.
  const [sharedTimeExpired, setSharedTimeExpired] = useState(false);
  const locationRef = useRef<ChosenLocation | null>(null);
  // Fixed overlay toast (never inside the search stack, so the compact bar
  // height cannot change); hidden again after 3 s.
  const [shareStatus, setShareStatus] = useState<{
    message: string;
    withCheckmark: boolean;
  } | null>(null);
  const {
    favorites,
    toggle: toggleFavorite,
    remove: removeFavorite,
    touch: touchFavorite,
  } = useFavorites();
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
  const [warningsStatus, setWarningsStatus] = useState<WarningsStatus | null>(null);
  const [warnings, setWarnings] = useState<WarningView[]>([]);
  const [selectedStation, setSelectedStation] = useState<MapStation | null>(null);
  // Rain at the pin, sampled from the radar frame pixels; shown on the
  // mobile weather plate (same source as the radar pixel at the pin).
  const [pinRain, setPinRain] = useState<PinRainState | null>(null);
  // The map's /api/stations list (same source as the station markers).
  const [stationsList, setStationsList] = useState<StationsResponse | null>(null);
  const stationsRetrievedAt = stationsList?.source.retrievedAt ?? null;
  const [initialized, setInitialized] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [sheetSnap, setSheetSnap] = useState<BottomSheetSnap>("peek");
  const [layoutEpoch, setLayoutEpoch] = useState(0);
  const [chromeBottomPx, setChromeBottomPx] = useState(DEFAULT_CHROME_BOTTOM_PX);

  const forecastRef = useRef<WeatherForecastResponse | null>(null);
  const locationSearchRef = useRef<HTMLInputElement>(null);
  const searchStackRef = useRef<HTMLDivElement>(null);
  const plateAnchorRef = useRef<HTMLDivElement>(null);
  const [headerBottomPx, setHeaderBottomPx] = useState(88);
  // Right edge of the mobile weather plate, so the map fit keeps the pin
  // visible to the right of the plate (0 = plate not shown).
  const [plateRightPx, setPlateRightPx] = useState(0);
  const [radarChromePx, setRadarChromePx] = useState(0);

  const layoutReady = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const isDesktopLayout = useMediaQuery("(min-width: 1024px)");
  // Mobile: the search panel folds into a one-line bar (default) once a
  // place is chosen; the choice is remembered.
  const [topPanelCollapsedPref, setTopPanelCollapsedPref] = usePersistentFlag(
    TOP_PANEL_COLLAPSED_KEY,
    true,
  );

  const bumpLayout = useCallback(() => {
    setLayoutEpoch((value) => value + 1);
  }, []);

  const topPanelCollapsed = !isDesktopLayout && topPanelCollapsedPref;
  /** Opened via the search icon: fold back once a new place is chosen. */
  const reopenedForSearchRef = useRef(false);
  const expandTopPanel = useCallback(
    (focusSearch: boolean) => {
      reopenedForSearchRef.current = focusSearch;
      setTopPanelCollapsedPref(false);
      window.requestAnimationFrame(() => {
        bumpLayout();
        if (focusSearch) {
          locationSearchRef.current?.focus();
          locationSearchRef.current?.select();
        }
      });
    },
    [bumpLayout, setTopPanelCollapsedPref],
  );

  useEffect(() => {
    if (location && reopenedForSearchRef.current) {
      reopenedForSearchRef.current = false;
      setTopPanelCollapsedPref(true);
      window.requestAnimationFrame(() => bumpLayout());
    }
  }, [location, bumpLayout, setTopPanelCollapsedPref]);

  useEffect(() => {
    const measureHeaderBottom = () => {
      const stack = searchStackRef.current;
      if (!stack) {
        return;
      }
      const { bottom } = stack.getBoundingClientRect();
      setHeaderBottomPx(bottom);
    };
    measureHeaderBottom();
    const observer = new ResizeObserver(() => measureHeaderBottom());
    if (searchStackRef.current) {
      observer.observe(searchStackRef.current);
    }
    window.addEventListener("resize", measureHeaderBottom);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measureHeaderBottom);
    };
  }, [layoutEpoch, sheetSnap, panelOpen, geoError, isDesktopLayout, error]);

  // Mobile weather plate over the map, top-left under the search stack.
  // Hidden under the same condition as the radar chrome (expanded sheet).
  const showNowPlate =
    layoutReady &&
    !isDesktopLayout &&
    Boolean(location && forecast) &&
    sheetSnap !== "expanded";

  useEffect(() => {
    const anchor = plateAnchorRef.current;
    if (!showNowPlate || !anchor) {
      setPlateRightPx(0);
      return;
    }
    const measure = () => {
      setPlateRightPx(Math.round(anchor.getBoundingClientRect().right));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(anchor);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [showNowPlate, layoutEpoch, headerBottomPx]);

  const mapFitPadding = useMemo(() => {
    if (typeof window === "undefined") {
      return mapFitPaddingForLayout({
        isDesktop: true,
        panelOpen: true,
        chromeBottomPx,
        viewportWidth: 1280,
      });
    }
    return mapFitPaddingForLayout({
      isDesktop: isDesktopLayout,
      panelOpen,
      chromeBottomPx,
      viewportWidth: window.innerWidth,
      plateRightPx: isDesktopLayout ? 0 : plateRightPx,
      radarChromePx: isDesktopLayout ? 0 : radarChromePx,
    });
  }, [isDesktopLayout, panelOpen, chromeBottomPx, plateRightPx, radarChromePx]);

  useEffect(() => {
    if (!layoutReady) {
      return;
    }
    const id = window.requestAnimationFrame(() => bumpLayout());
    return () => window.cancelAnimationFrame(id);
    // Not on mapFitPadding itself: a radar-card height change alone must not
    // bump the layout (RainRadarMap decides whether that padding refits).
  }, [layoutReady, isDesktopLayout, panelOpen, chromeBottomPx, plateRightPx, bumpLayout]);

  // De hoogte van de radarkaart is pas bekend zodra de kaart-chrome mount.
  // Komt die hoogte te laat (na de eerste fit van de kaart), dan mag de layout
  // één keer bumpen zodat de kaart nogmaals fit met de echte kaart-hoogte;
  // latere hoogtewijzigingen (legenda open/dicht) bumpen niet.
  const radarChromeAnnouncedRef = useRef(false);
  useEffect(() => {
    if (isDesktopLayout || radarChromePx <= 0 || radarChromeAnnouncedRef.current) {
      return;
    }
    radarChromeAnnouncedRef.current = true;
    const id = window.requestAnimationFrame(() => bumpLayout());
    return () => window.cancelAnimationFrame(id);
  }, [isDesktopLayout, radarChromePx, bumpLayout]);

  useEffect(() => {
    forecastRef.current = forecast;
  }, [forecast]);

  const applyLocation = useCallback(
    (next: ChosenLocation) => {
      setLocation(next);
      locationRef.current = next;
      writeSavedLocation(next);
      const params = buildLocationSearchParams(next, sharedTimeRef.current);
      router.replace(`/?${params.toString()}`, { scroll: false });
    },
    [router],
  );

  const handleRadarTimeChange = useCallback((time: string | null) => {
    if (sharedTimeRef.current === time) {
      return;
    }
    sharedTimeRef.current = time;
    const current = locationRef.current;
    if (!current) {
      return;
    }
    const params = buildLocationSearchParams(current, time);
    window.history.replaceState(null, "", `/?${params.toString()}`);
  }, []);

  useEffect(() => {
    if (!shareStatus) {
      return;
    }
    const id = window.setTimeout(() => setShareStatus(null), 3000);
    return () => window.clearTimeout(id);
  }, [shareStatus]);

  const handleShare = useCallback(async () => {
    const current = locationRef.current;
    if (!current) {
      return;
    }
    const url = buildShareUrl(window.location.origin, current, sharedTimeRef.current);
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: `Weer in ${current.name}`, url });
        return;
      } catch (shareError) {
        if (shareError instanceof DOMException && shareError.name === "AbortError") {
          return;
        }
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setShareStatus({ message: "Link gekopieerd", withCheckmark: true });
    } catch {
      setShareStatus({
        message: "Kopiëren lukte niet. Kopieer de link uit de adresbalk.",
        withCheckmark: false,
      });
    }
  }, []);

  const handleToggleFavorite = useCallback(() => {
    const current = locationRef.current;
    if (!current) {
      return;
    }
    const result = toggleFavorite(current);
    setShareStatus({
      message:
        result === "added"
          ? `${current.name} bewaard als favoriet`
          : result === "removed"
            ? `${current.name} verwijderd uit favorieten`
            : "Je kunt maximaal 20 favorieten bewaren",
      withCheckmark: false,
    });
  }, [toggleFavorite]);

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

  const fetchWarnings = useCallback(async () => {
    try {
      const response = await fetch("/api/warnings");
      const body = (await response.json()) as WarningsResponse;
      if (!response.ok) {
        setWarningsStatus("unavailable");
        setWarnings([]);
        return;
      }
      setWarningsStatus(body.status);
      setWarnings(body.warnings);
    } catch {
      setWarningsStatus("unavailable");
      setWarnings([]);
    }
  }, []);

  useEffect(() => {
    void fetchWarnings();
    const id = window.setInterval(() => {
      void fetchWarnings();
    }, 15 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [fetchWarnings]);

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
    // A new location resets the manually chosen station.
    setSelectedStation(null);
    const sameCoords =
      location &&
      location.latitude === next.latitude &&
      location.longitude === next.longitude;
    if (!sameCoords) {
      setForecast(null);
      setStale(false);
      setStationData(null);
      setStationNotice(null);
      setPinRain(null);
    }
    applyLocation({
      name: next.name,
      latitude: next.latitude,
      longitude: next.longitude,
    });
  };

  const handleSelectFavorite = (place: FavoritePlace) => {
    // Most recently used favourite goes to the top of the list.
    touchFavorite(place);
    handleSelect({
      name: place.name,
      latitude: place.latitude,
      longitude: place.longitude,
    });
  };

  const handleGeoResult = (
    result:
      | { ok: true; name: string; latitude: number; longitude: number }
      | { ok: false },
  ) => {
    if (result.ok) {
      handleSelect(result);
    }
  };

  const showInitialLoadOverlay = Boolean(location && loading && forecast);

  const mapLatitude = location?.latitude ?? NL_MAP_LAT;
  const mapLongitude = location?.longitude ?? NL_MAP_LON;
  const mapPlaceName = location?.name ?? "";

  // When a station was picked on the map, the "Gemeten" card shows that
  // station instead of the nearest one.
  // Nearest measurement: the per-location route or the map's station list,
  // whichever is newer, so the panel agrees with the markers.
  const nearestStationData = useMemo(() => {
    const nearest =
      location && stationsList
        ? nearestMeasuringStation(stationsList.stations, location.latitude, location.longitude)
        : null;
    const fromStations =
      nearest && stationsList
        ? stationToResponse(nearest, location, stationsList.source.retrievedAt)
        : null;
    return freshestMeasurement(stationData, fromStations);
  }, [location, stationsList, stationData]);

  const displayedStationData = useMemo(() => {
    if (!selectedStation) {
      return nearestStationData;
    }
    return stationToResponse(
      selectedStation,
      location,
      stationsRetrievedAt ?? new Date().toISOString(),
    );
  }, [selectedStation, nearestStationData, location, stationsRetrievedAt]);

  const weatherDetailsProps = {
    location,
    forecast,
    loading,
    error,
    stale,
    stationData: displayedStationData,
    stationNotice: nearestStationData ? null : stationNotice,
    selectedStation,
    nearestStationId: nearestStationData?.station.id ?? null,
    onClearSelectedStation: () => setSelectedStation(null),
    showInitialLoadOverlay,
    onRetryWeather:
      location && error && weatherErrorAllowsRetry(error.code)
        ? () => void fetchWeather(location)
        : undefined,
    onDomainSearchFocus: () => locationSearchRef.current?.focus(),
    warningsStatus,
    warnings,
    sharedMoment,
  } as const;

  const placeActions = (
    <PlaceActions
      location={location}
      favorites={favorites}
      onToggleFavorite={handleToggleFavorite}
      onShare={() => void handleShare()}
    />
  );

  return (
    <div
      className={`map-first-app ${panelOpen ? "map-first-app--panel-open" : ""}`}
      style={
        {
          "--weather-chrome-bottom": `${chromeBottomPx}px`,
          "--map-header-bottom": `${headerBottomPx}px`,
        } as CSSProperties
      }
      data-sheet-snap={sheetSnap}
      data-testid="weather-app"
    >
      <div className="map-first-main" data-testid="map-first-main">
        <div className="map-first-chrome-layer map-first-chrome-layer--app" data-testid="map-first-chrome-layer">
          <div
            ref={searchStackRef}
            id="map-search-overlay"
            className={`map-first-search-stack ${topPanelCollapsed && location ? "map-first-search-stack--collapsed" : ""}`}
            data-testid="map-search-overlay"
          >
            {layoutReady && isDesktopLayout ? (
              <button
                type="button"
                className="map-first-panel-toggle map-first-panel-toggle--in-stack focus-ring hidden lg:inline-flex"
                onClick={() => {
                  setPanelOpen((open) => !open);
                  window.requestAnimationFrame(() => bumpLayout());
                }}
                aria-expanded={panelOpen}
                aria-controls="weather-side-panel"
                data-testid="weather-panel-toggle"
              >
                {panelOpen ? "Verberg weer" : "Toon weer"}
              </button>
            ) : null}
            <p className="map-first-brand hidden lg:flex">
              <span className="map-first-brand__mark" aria-hidden>
                K
              </span>
              <span>
                <span className="map-first-brand__title">KNMI Weer</span>
                <span className="map-first-brand__subtitle">
                  Persoonlijk weeroverzicht
                </span>
              </span>
            </p>
            {isDesktopLayout ? (
              <>
                <LocationSearch
                  onSelect={handleSelect}
                  disabled={loading}
                  selectedPlaceName={location?.name ?? null}
                  inputRef={locationSearchRef}
                  favorites={favorites}
                  onSelectFavorite={handleSelectFavorite}
                  onRemoveFavorite={removeFavorite}
                  onUndoRemoveFavorite={touchFavorite}
                />
                <div className="map-first-search-geo flex flex-col gap-2">
                  <GeolocationButton
                    disabled={loading}
                    onError={setGeoError}
                    onResult={handleGeoResult}
                  />
                  <GeolocationAlert message={geoError} />
                </div>
                {placeActions}
              </>
            ) : topPanelCollapsed && location ? (
              <>
                <div className="map-first-compact-bar" data-testid="top-panel-compact">
                  <p className="map-first-compact-bar__place" data-testid="top-panel-place">
                    {location.name}
                  </p>
                  <FavoriteToggleButton
                    location={location}
                    favorites={favorites}
                    onToggle={handleToggleFavorite}
                    variant="icon"
                  />
                  <ShareLinkButton
                    disabled={!location}
                    onShare={() => void handleShare()}
                    variant="icon"
                  />
                  <ThemeMenu />
                  <button
                    type="button"
                    className="map-first-chrome-icon-button focus-ring"
                    aria-label="Zoek een andere plaats"
                    data-testid="top-panel-search"
                    onClick={() => expandTopPanel(true)}
                  >
                    <IconSearch />
                  </button>
                  <button
                    type="button"
                    className="map-first-chrome-icon-button map-first-chrome-icon-button--expand focus-ring"
                    aria-label="Zoekpaneel uitklappen"
                    aria-expanded={false}
                    aria-controls="map-search-overlay"
                    data-testid="top-panel-toggle"
                    onClick={() => expandTopPanel(false)}
                  >
                    <IconChevronUp />
                  </button>
                </div>
                <GeolocationAlert message={geoError} />
              </>
            ) : (
              <>
                <div className="map-first-search-row">
                  <LocationSearch
                    onSelect={handleSelect}
                    disabled={loading}
                    selectedPlaceName={location?.name ?? null}
                    inputRef={locationSearchRef}
                    favorites={favorites}
                    onSelectFavorite={handleSelectFavorite}
                    onRemoveFavorite={removeFavorite}
                    onUndoRemoveFavorite={touchFavorite}
                  />
                  <GeolocationButton
                    disabled={loading}
                    onError={setGeoError}
                    onResult={handleGeoResult}
                    variant="icon"
                  />
                  <ThemeMenu />
                  {location ? (
                    <button
                      type="button"
                      className="map-first-chrome-icon-button focus-ring"
                      aria-label="Zoekpaneel inklappen"
                      aria-expanded
                      aria-controls="map-search-overlay"
                      data-testid="top-panel-toggle"
                      onClick={() => {
                        setTopPanelCollapsedPref(true);
                        window.requestAnimationFrame(() => bumpLayout());
                      }}
                    >
                      <IconChevronUp />
                    </button>
                  ) : null}
                </div>
                <GeolocationAlert message={geoError} />
                <FavoriteChips
                  favorites={favorites}
                  currentLocation={location}
                  onSelect={handleSelectFavorite}
                />
              </>
            )}
            {sharedTimeExpired ? (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--background)]/80 py-1 pl-3 pr-1 text-sm text-[var(--muted)]"
                data-testid="shared-time-expired"
              >
                <p className="min-w-0 flex-1">
                  Dit tijdstip valt niet meer in het radarvenster. Je ziet nu het
                  actuele beeld.
                </p>
                <button
                  type="button"
                  className="focus-ring inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md text-[var(--muted)]"
                  onClick={() => setSharedTimeExpired(false)}
                  aria-label="Melding sluiten"
                  data-testid="shared-time-expired-close"
                >
                  <IconClose />
                </button>
              </div>
            ) : null}
            <div
              id="map-first-notices-root"
              className="map-first-notices-root"
              data-testid="map-first-notices-root"
            />
          </div>
          {showNowPlate && location && forecast ? (
            <div ref={plateAnchorRef} className="weather-now-plate-anchor">
              <WeatherNowPlate
                placeName={location.name}
                forecast={forecast}
                pinRain={pinRain}
                sharedMoment={sharedMoment}
                warningColor={highestWarningColor(warnings)}
              />
            </div>
          ) : null}
        </div>

        <RainRadarLazy
          latitude={mapLatitude}
          longitude={mapLongitude}
          placeName={mapPlaceName}
          mapFirst
          layoutEpoch={layoutEpoch}
          fitPadding={mapFitPadding}
          hideMapChrome={!isDesktopLayout && sheetSnap === "expanded"}
          onStationSelect={setSelectedStation}
          selectedStationId={selectedStation?.id ?? null}
          onStationsLoaded={setStationsList}
          warnings={warnings}
          initialTime={initialSharedTime}
          onTimeChange={handleRadarTimeChange}
          onSharedTimeExpired={() => setSharedTimeExpired(true)}
          onSharedViewChange={setSharedMoment}
          onPinRainChange={setPinRain}
          onChromeHeightChange={setRadarChromePx}
        />
      </div>

      {layoutReady && isDesktopLayout ? (
        <WeatherSidePanel
          open={panelOpen}
          showToggle={false}
          onOpenChange={(open) => {
            setPanelOpen(open);
            window.requestAnimationFrame(() => bumpLayout());
          }}
          onLayoutSettled={bumpLayout}
        >
          <WeatherDetailsContent
            {...weatherDetailsProps}
            forecastLayout="panel"
          />
        </WeatherSidePanel>
      ) : null}

      {layoutReady && !isDesktopLayout ? (
        <WeatherBottomSheet
          snap={sheetSnap}
          onSnapChange={(next) => {
            setSheetSnap(next);
            window.requestAnimationFrame(() => bumpLayout());
          }}
          onLayoutSettled={bumpLayout}
          onVisibleHeightChange={setChromeBottomPx}
          peek={
            location && forecast ? (
              <WeatherPeekBar
                forecast={forecast}
                pinRainNow={pinRain?.now}
                onOpenDays={() => {
                  setSheetSnap("expanded");
                  window.requestAnimationFrame(() => bumpLayout());
                }}
              />
            ) : (
              <p
                className="weather-bottom-sheet__prompt px-4 py-3 text-sm text-[var(--muted)]"
                data-testid="weather-prompt"
              >
                Zoek een plaats of gebruik je locatie om het actuele weer te zien.
              </p>
            )
          }
        >
          <WeatherDetailsContent {...weatherDetailsProps} />
        </WeatherBottomSheet>
      ) : null}

      {shareStatus
        ? createPortal(
            <Toast
              message={shareStatus.message}
              withCheckmark={shareStatus.withCheckmark}
              testId="share-status"
            />,
            document.body,
          )
        : null}
    </div>
  );
}