import { NextResponse } from "next/server";

import { ATMOSPHERE_CACHE_SECONDS } from "@/lib/atmosphere/constants";
import { AtmosphereUpstreamError, getAtmosphere } from "@/lib/atmosphere/open-meteo";
import type { AtmosphereErrorBody, AtmosphereResponse } from "@/lib/atmosphere/types";

export const dynamic = "force-dynamic";

/**
 * Wind and temperature at 50–300 m (NL 2 km) and at Europe 5.5 km pressure
 * levels. One pair of batched, server-cached Open-Meteo requests; no query params.
 */
export async function GET(): Promise<NextResponse<AtmosphereResponse | AtmosphereErrorBody>> {
  try {
    const data = await getAtmosphere();
    return NextResponse.json(data, {
      headers: {
        "Cache-Control": `public, max-age=300, s-maxage=${ATMOSPHERE_CACHE_SECONDS / 2}, stale-while-revalidate=600`,
      },
    });
  } catch (error) {
    const code = error instanceof AtmosphereUpstreamError ? error.code : "upstream_error";
    const status = error instanceof AtmosphereUpstreamError ? error.httpStatus : 503;
    const message =
      code === "rate_limited"
        ? "Open-Meteo rate limit exceeded."
        : "Unable to retrieve atmosphere layers from Open-Meteo.";
    return NextResponse.json({ error: { code, message } }, { status });
  }
}
