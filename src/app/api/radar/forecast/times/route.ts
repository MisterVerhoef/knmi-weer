import { NextResponse } from "next/server";

import { FORECAST_TIMES_CACHE_SECONDS } from "@/lib/radar/constants";
import { RadarUpstreamError } from "@/lib/radar/errors";
import { getForecastTimes } from "@/lib/radar/wms";

export const dynamic = "force-dynamic";

type ForecastTimesErrorBody = {
  error: {
    code: import("@/lib/radar/errors").RadarErrorCode;
    message: string;
  };
};

function jsonError(
  code: ForecastTimesErrorBody["error"]["code"],
  message: string,
  status: number,
): NextResponse<ForecastTimesErrorBody> {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function GET(): Promise<NextResponse> {
  try {
    const payload = await getForecastTimes();

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": `public, max-age=30, s-maxage=${FORECAST_TIMES_CACHE_SECONDS}, must-revalidate`,
      },
    });
  } catch (error) {
    if (error instanceof RadarUpstreamError) {
      const message =
        error.code === "rate_limited"
          ? "KNMI WMS rate limit exceeded."
          : error.code === "missing_key"
            ? "KNMI WMS requires an API key for this request."
            : "Unable to retrieve radar forecast timestamps from KNMI WMS.";
      return jsonError(error.code, message, error.httpStatus);
    }

    return jsonError(
      "upstream_error",
      "Unable to retrieve radar forecast timestamps from KNMI WMS.",
      503,
    );
  }
}
