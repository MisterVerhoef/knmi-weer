import { unstable_cache } from "next/cache";

import { upstreamFetch } from "@/lib/http/upstream-fetch";

import {
  OPEN_DATA_API_BASE,
  WARNINGS_CACHE_SECONDS,
  WARNINGS_DATASET,
  WARNINGS_DATASET_VERSION,
} from "./constants";
import { parseWarningSnapshot, snapshotGeneratedAt } from "./parse";
import type { WarningsResponse } from "./types";

function envKey(): string | null {
  const key = process.env.KNMI_OPENDATA_API_KEY?.trim();
  return key ? key : null;
}

function unavailable(generatedAt: string | null = null): WarningsResponse {
  return {
    status: "unavailable",
    warnings: [],
    source: {
      provider: "knmi-public-weather-warnings",
      retrievedAt: new Date().toISOString(),
      generatedAt,
    },
  };
}

function ok(warnings: WarningsResponse["warnings"], generatedAt: string | null): WarningsResponse {
  return {
    status: "ok",
    warnings,
    source: {
      provider: "knmi-public-weather-warnings",
      retrievedAt: new Date().toISOString(),
      generatedAt,
    },
  };
}

function filesUrl(): string {
  const params = new URLSearchParams({
    maxKeys: "1",
    orderBy: "created",
    sorting: "desc",
  });
  return `${OPEN_DATA_API_BASE}/datasets/${WARNINGS_DATASET}/versions/${WARNINGS_DATASET_VERSION}/files?${params}`;
}

function fileUrlEndpoint(filename: string): string {
  return `${OPEN_DATA_API_BASE}/datasets/${WARNINGS_DATASET}/versions/${WARNINGS_DATASET_VERSION}/files/${encodeURIComponent(filename)}/url`;
}

async function fetchJson(url: string, headers?: HeadersInit): Promise<unknown> {
  const response = await upstreamFetch(url, { headers });
  if (!response.ok) {
    throw new Error(`Open Data request failed (${response.status})`);
  }
  return response.json();
}

function listFilename(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const files = (payload as { files?: unknown }).files;
  if (!Array.isArray(files) || files.length === 0) {
    return null;
  }
  const first = files[0];
  if (!first || typeof first !== "object") {
    return null;
  }
  const name = (first as { filename?: unknown }).filename;
  return typeof name === "string" && name.length > 0 ? name : null;
}

function temporaryUrl(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const url = (payload as { temporaryDownloadUrl?: unknown }).temporaryDownloadUrl;
  return typeof url === "string" && url.length > 0 ? url : null;
}

async function fetchLatestSnapshot(apiKey: string): Promise<unknown> {
  const list = await fetchJson(filesUrl(), { Authorization: apiKey });
  const filename = listFilename(list);
  if (!filename) {
    return { metadata: {}, warnings: [] };
  }
  const urlPayload = await fetchJson(fileUrlEndpoint(filename), { Authorization: apiKey });
  const downloadUrl = temporaryUrl(urlPayload);
  if (!downloadUrl) {
    throw new Error("Open Data download URL missing");
  }
  return fetchJson(downloadUrl);
}

async function fetchWarningsUncached(): Promise<WarningsResponse> {
  const apiKey = envKey();
  if (!apiKey) {
    return unavailable();
  }
  try {
    const snapshot = await fetchLatestSnapshot(apiKey);
    return ok(parseWarningSnapshot(snapshot), snapshotGeneratedAt(snapshot));
  } catch {
    return unavailable();
  }
}

const cachedWarnings = unstable_cache(fetchWarningsUncached, ["knmi-public-warnings", "v1"], {
  revalidate: WARNINGS_CACHE_SECONDS,
});

/**
 * Latest public warning snapshot, server-side only.
 * Without `KNMI_OPENDATA_API_KEY` this returns a calm unavailable state and
 * does not call KNMI. The key is never logged or returned.
 */
export async function getWarnings(): Promise<WarningsResponse> {
  if (!envKey()) {
    return unavailable();
  }
  return cachedWarnings();
}

/** Exposed for unit tests (bypasses the Next.js data cache). */
export const getWarningsUncached = fetchWarningsUncached;
