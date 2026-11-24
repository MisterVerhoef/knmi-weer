import { NextResponse } from "next/server";

import { getAllStationObservations } from "@/lib/station/knmi-edr";
import { StationUpstreamError } from "@/lib/station/errors";
import { STATIONS_AREA_CACHE_SECONDS } from "@/lib/station/constants";
import type { StationErrorBody, StationsResponse } from "@/lib/station/types";

export const dynamic = "force-dynamic";

function jsonError(
  code: StationErrorBody["error"]["code"],
  message: string,
  status: number,
): NextResponse<StationErrorBody> {
  return NextResponse.json({ error: { code, message } }, { status });
}

/**
 * Latest observation of all Dutch KNMI stations (single EDR /area request).
 * Query params are ignored.
 */
export async function GET(): Promise<NextResponse<StationsResponse | StationErrorBody>> {
  try {
    const data = await getAllStationObservations();

    return NextResponse.json(data, {
      headers: {
        "Cache-Control": `public, max-age=60, s-maxage=${STATIONS_AREA_CACHE_SECONDS}, stale-while-revalidate=300`,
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
