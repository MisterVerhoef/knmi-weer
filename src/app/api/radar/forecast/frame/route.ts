import { NextResponse } from "next/server";

import {
  FORECAST_LAYER,
  RADAR_FRAME_CACHE_SECONDS,
  RADAR_FRAME_HEIGHT,
  RADAR_FRAME_WIDTH,
  RADAR_MAX_HEIGHT,
  RADAR_MAX_WIDTH,
  RADAR_STYLE,
} from "@/lib/radar/constants";
import { RadarUpstreamError } from "@/lib/radar/errors";
import { forecastCacheKey, isValidForecastRequest } from "@/lib/radar/forecast";
import { forecastFrameCache } from "@/lib/radar/frame-memory-cache";
import type { RadarValidationResult } from "@/lib/radar/validation";
import { fetchForecastFramePng } from "@/lib/radar/wms";

export const dynamic = "force-dynamic";

const FRAME_CACHE_CONTROL = `public, max-age=${RADAR_FRAME_CACHE_SECONDS}, s-maxage=${RADAR_FRAME_CACHE_SECONDS}, immutable`;

function parseForecastFrameQuery(
  searchParams: URLSearchParams,
): RadarValidationResult<{
  reference: string;
  time: string;
  width: number;
  height: number;
}> {
  const reference = searchParams.get("reference")?.trim() ?? "";
  const time = searchParams.get("time")?.trim() ?? "";

  if (!isValidForecastRequest(reference, time)) {
    return {
      ok: false,
      code: "invalid_params",
      message:
        "Parameters reference and time must be valid 5-minute ISO8601 instants (UTC) with time within +0 to +120 minutes of reference.",
    };
  }

  const widthRaw = searchParams.get("width");
  const heightRaw = searchParams.get("height");
  const width = widthRaw === null ? RADAR_FRAME_WIDTH : Number(widthRaw);
  const height = heightRaw === null ? RADAR_FRAME_HEIGHT : Number(heightRaw);

  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 64 ||
    height < 64 ||
    width > RADAR_MAX_WIDTH ||
    height > RADAR_MAX_HEIGHT
  ) {
    return {
      ok: false,
      code: "invalid_params",
      message: "Image width and height must be between 64 and 1024.",
    };
  }

  return {
    ok: true,
    value: { reference, time, width, height },
  };
}

export async function GET(request: Request): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const parsed = parseForecastFrameQuery(searchParams);

  if (!parsed.ok) {
    return NextResponse.json(
      { error: { code: parsed.code, message: parsed.message } },
      { status: 400 },
    );
  }

  const { reference, time, width, height } = parsed.value;
  const cacheKey = forecastCacheKey(reference, time);

  // Positive in-process cache: the exact immutable frame is already in memory,
  // so KNMI is not called again.
  const memoryHit = forecastFrameCache.read(cacheKey);
  if (memoryHit) {
    return new NextResponse(memoryHit.body, {
      status: 200,
      headers: {
        "Content-Type": memoryHit.contentType,
        "Cache-Control": FRAME_CACHE_CONTROL,
        "X-Radar-Time": time,
        "X-Radar-Reference": reference,
        "X-Radar-Cache-Key": cacheKey,
      },
    });
  }

  try {
    const { body, contentType } = await fetchForecastFramePng({
      reference,
      time,
      width,
      height,
      layer: FORECAST_LAYER,
      style: RADAR_STYLE,
    });
    forecastFrameCache.store(cacheKey, body, contentType);

    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": FRAME_CACHE_CONTROL,
        "X-Radar-Time": time,
        "X-Radar-Reference": reference,
        "X-Radar-Cache-Key": cacheKey,
      },
    });
  } catch (error) {
    if (error instanceof RadarUpstreamError) {
      const stale = forecastFrameCache.readLastGood(cacheKey);
      if (error.code === "rate_limited" && stale) {
        return new NextResponse(stale.body, {
          status: 200,
          headers: {
            "Content-Type": stale.contentType,
            "Cache-Control": `public, max-age=60`,
            "X-Radar-Time": time,
            "X-Radar-Reference": reference,
            "X-Radar-Cache-Key": cacheKey,
            "X-Radar-Stale": "rate_limited",
          },
        });
      }
      return NextResponse.json(
        {
          error: {
            code: error.code,
            message:
              error.code === "rate_limited"
                ? "KNMI WMS rate limit exceeded."
                : "Unable to retrieve radar forecast frame from KNMI WMS.",
          },
        },
        { status: error.httpStatus },
      );
    }

    return NextResponse.json(
      {
        error: {
          code: "upstream_error",
          message: "Unable to retrieve radar forecast frame from KNMI WMS.",
        },
      },
      { status: 503 },
    );
  }
}
