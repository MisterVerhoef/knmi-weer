import { NextResponse } from "next/server";

import { getEnsembleSpreadSafe } from "@/lib/ensemble/open-meteo";
import { CACHE_REVALIDATE_SECONDS } from "@/lib/weather/constants";
import { WeatherUpstreamError } from "@/lib/weather/errors";
import { getWeatherForecast } from "@/lib/weather/open-meteo";
import type { WeatherErrorBody } from "@/lib/weather/types";
import { parseWeatherQueryParams } from "@/lib/weather/validation";

export const dynamic = "force-dynamic";

function jsonError(
  code: WeatherErrorBody["error"]["code"],
  message: string,
  status: number,
): NextResponse<WeatherErrorBody> {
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
    const [forecast, ensemble] = await Promise.all([
      getWeatherForecast(parsed.lat, parsed.lon),
      getEnsembleSpreadSafe(parsed.lat, parsed.lon),
    ]);

    return NextResponse.json(
      { ...forecast, ensemble },
      {
        headers: {
          "Cache-Control": `public, s-maxage=${CACHE_REVALIDATE_SECONDS}, stale-while-revalidate=600`,
        },
      },
    );
  } catch (error) {
    if (error instanceof WeatherUpstreamError) {
      const message =
        error.code === "rate_limited"
          ? "Open-Meteo rate limit exceeded."
          : "Unable to retrieve weather forecast from Open-Meteo.";
      return jsonError(error.code, message, error.httpStatus);
    }

    return jsonError(
      "upstream_error",
      "Unable to retrieve weather forecast from Open-Meteo.",
      503,
    );
  }
}