import { NextResponse } from "next/server";

import { getStationObservation } from "@/lib/station/knmi-edr";
import { StationUpstreamError } from "@/lib/station/errors";
import type { StationErrorBody } from "@/lib/station/types";
import { STATION_OBSERVATION_CACHE_SECONDS } from "@/lib/station/constants";
import { parseWeatherQueryParams } from "@/lib/weather/validation";

export const dynamic = "force-dynamic";

function jsonError(
  code: StationErrorBody["error"]["code"],
  message: string,
  status: number,
): NextResponse<StationErrorBody> {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function GET(request: Request): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const parsed = parseWeatherQueryParams(
    searchParams.get("lat"),
    searchParams.get("lon"),
  );

  if (!parsed.ok) {
    return jsonError(parsed.code, parsed.message, 400);
  }

  try {
    const data = await getStationObservation(parsed.lat, parsed.lon);

    return NextResponse.json(data, {
      headers: {
        "Cache-Control": `public, s-maxage=${STATION_OBSERVATION_CACHE_SECONDS}, stale-while-revalidate=300`,
      },
    });
  } catch (error) {
    if (error instanceof StationUpstreamError) {
      const message =
        error.code === "station_unavailable"
          ? "KNMI station measurements are not configured."
          : error.code === "rate_limited"
            ? "KNMI Data Platform rate limit exceeded."
            : "Unable to retrieve KNMI station observations.";
      return jsonError(error.code, message, error.httpStatus);
    }

    return jsonError(
      "upstream_error",
      "Unable to retrieve KNMI station observations.",
      503,
    );
  }
}