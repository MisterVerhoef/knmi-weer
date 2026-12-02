import { NextResponse } from "next/server";

import { LONG_RANGE_CACHE_SECONDS } from "@/lib/long-range/constants";
import {
  getLongRangeForecast,
  unavailableLongRangeResponse,
} from "@/lib/long-range/open-meteo";
import type { LongRangeResponse } from "@/lib/long-range/types";
import { parseWeatherQueryParams } from "@/lib/weather/validation";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse<LongRangeResponse>> {
  const { searchParams } = new URL(request.url);
  const parsed = parseWeatherQueryParams(
    searchParams.get("lat"),
    searchParams.get("lon"),
  );
  const retrievedAt = new Date().toISOString();

  if (!parsed.ok) {
    return NextResponse.json(unavailableLongRangeResponse(retrievedAt), {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=60",
      },
    });
  }

  try {
    const forecast = await getLongRangeForecast(parsed.lat, parsed.lon);
    const cacheSeconds =
      forecast.status === "ok" ? LONG_RANGE_CACHE_SECONDS / 2 : 60;
    return NextResponse.json(forecast, {
      status: 200,
      headers: {
        "Cache-Control": `public, s-maxage=${cacheSeconds}, stale-while-revalidate=600`,
      },
    });
  } catch {
    return NextResponse.json(unavailableLongRangeResponse(retrievedAt), {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=60",
      },
    });
  }
}
