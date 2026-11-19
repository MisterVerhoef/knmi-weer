import { unstable_cache } from "next/cache";

import { LocationUpstreamError } from "./errors";
import {
  buildSuggestionFromWeergavenaam,
  formatPlaceLabel,
  rankSuggestions,
} from "./suggest";
import type {
  LocationSuggestion,
  PdokLookupDoc,
  PdokSuggestDoc,
  ResolvedLocation,
} from "./types";

const PDOK_BASE =
  "https://api.pdok.nl/bzk/locatieserver/search/v3_1" as const;

const SUGGEST_FQ = "type:(woonplaats OR gemeente OR adres)";

const FETCH_TIMEOUT_MS = 6000;

const SUGGEST_CACHE_SECONDS = 300;
const LOOKUP_CACHE_SECONDS = 86400;

async function fetchPdok(
  path: string,
  searchParams: Record<string, string>,
): Promise<unknown> {
  const url = new URL(`${PDOK_BASE}/${path}`);
  for (const [key, value] of Object.entries(searchParams)) {
    url.searchParams.set(key, value);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      next: { revalidate: SUGGEST_CACHE_SECONDS },
    });

    if (!response.ok) {
      throw new LocationUpstreamError(
        "upstream_error",
        502,
        `PDOK responded with ${response.status}`,
      );
    }

    return await response.json();
  } catch (error) {
    if (error instanceof LocationUpstreamError) {
      throw error;
    }
    throw new LocationUpstreamError("upstream_error", 503);
  } finally {
    clearTimeout(timeout);
  }
}

function mapSuggestDoc(doc: PdokSuggestDoc): LocationSuggestion | null {
  if (!doc.id || !doc.weergavenaam) {
    return null;
  }
  return buildSuggestionFromWeergavenaam(
    doc.id,
    doc.weergavenaam,
    doc.type ?? "unknown",
  );
}

function parseCentroideLl(centroide: string): { lat: number; lon: number } {
  const match = centroide.match(
    /POINT\s*\(\s*([-\d.]+)\s+([-\d.]+)\s*\)/i,
  );
  if (!match) {
    throw new LocationUpstreamError("upstream_error", 502, "Invalid centroide");
  }
  const lon = Number(match[1]);
  const lat = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new LocationUpstreamError("upstream_error", 502, "Invalid centroide");
  }
  return { lat, lon };
}

async function fetchSuggestUncached(q: string): Promise<LocationSuggestion[]> {
  const payload = (await fetchPdok("suggest", {
    q,
    fq: SUGGEST_FQ,
    rows: "8",
  })) as { response?: { docs?: PdokSuggestDoc[] } };

  const docs = payload.response?.docs ?? [];
  const mapped = docs
    .map(mapSuggestDoc)
    .filter((item): item is LocationSuggestion => item !== null);
  return rankSuggestions(mapped, q);
}

async function fetchLookupUncached(id: string): Promise<ResolvedLocation> {
  const payload = (await fetchPdok("lookup", { id })) as {
    response?: { docs?: PdokLookupDoc[] };
  };

  const doc = payload.response?.docs?.[0];
  if (!doc?.centroide_ll || !doc.weergavenaam || !doc.id) {
    throw new LocationUpstreamError("not_found", 404);
  }

  const { lat, lon } = parseCentroideLl(doc.centroide_ll);
  const type = doc.type ?? "unknown";
  const { name } = formatPlaceLabel(doc.weergavenaam, type);

  return {
    id: doc.id,
    name,
    label: doc.weergavenaam,
    latitude: lat,
    longitude: lon,
  };
}

export function getLocationSuggestions(
  q: string,
): Promise<LocationSuggestion[]> {
  const cacheKey = q.toLowerCase().trim();
  return unstable_cache(
    () => fetchSuggestUncached(q),
    ["pdok-suggest", cacheKey],
    { revalidate: SUGGEST_CACHE_SECONDS },
  )();
}

export function lookupLocation(id: string): Promise<ResolvedLocation> {
  return unstable_cache(
    () => fetchLookupUncached(id),
    ["pdok-lookup", id],
    { revalidate: LOOKUP_CACHE_SECONDS },
  )();
}