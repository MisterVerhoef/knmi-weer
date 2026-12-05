import { NextResponse } from "next/server";

import { RADAR_FRAME_CACHE_SECONDS } from "@/lib/radar/constants";
import { RadarUpstreamError } from "@/lib/radar/errors";
import { observationFrameCache } from "@/lib/radar/frame-memory-cache";
import { parseRadarFrameQuery, radarFrameCacheKey } from "@/lib/radar/validation";
import { fetchRadarFramePng, isTimeInRecentRadarWindow } from "@/lib/radar/wms";

export const dynamic = "force-dynamic";

const FRAME_CACHE_CONTROL = `public, max-age=${RADAR_FRAME_CACHE_SECONDS}, s-maxage=${RADAR_FRAME_CACHE_SECONDS}, immutable`;

export async function GET(request: Request): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const parsed = parseRadarFrameQuery(searchParams);

  if (!parsed.ok) {
    return NextResponse.json(
      { error: { code: parsed.code, message: parsed.message } },
      { status: 400 },
    );
  }

  const { time, width, height, layer, style } = parsed.value;

  const allowed = await isTimeInRecentRadarWindow(time);
  if (!allowed) {
    return NextResponse.json(
      {
        error: {
          code: "invalid_params",
          message: "Requested time is outside the available radar window.",
        },
      },
      { status: 400 },
    );
  }

  const cacheKey = radarFrameCacheKey(time);

  // Positive in-process cache: the exact immutable frame is already in memory,
  // so KNMI is not called again.
  const memoryHit = observationFrameCache.read(cacheKey);
  if (memoryHit) {
    return new NextResponse(memoryHit.body, {
      status: 200,
      headers: {
        "Content-Type": memoryHit.contentType,
        "Cache-Control": FRAME_CACHE_CONTROL,
        "X-Radar-Time": time,
        "X-Radar-Cache-Key": cacheKey,
      },
    });
  }

  try {
    const { body, contentType } = await fetchRadarFramePng({
      time,
      width,
      height,
      layer,
      style,
    });
    observationFrameCache.store(cacheKey, body, contentType);

    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": FRAME_CACHE_CONTROL,
        "X-Radar-Time": time,
        "X-Radar-Cache-Key": cacheKey,
      },
    });
  } catch (error) {
    if (error instanceof RadarUpstreamError) {
      const stale = observationFrameCache.readLastGood(cacheKey);
      if (error.code === "rate_limited" && stale) {
        return new NextResponse(stale.body, {
          status: 200,
          headers: {
            "Content-Type": stale.contentType,
            "Cache-Control": `public, max-age=60`,
            "X-Radar-Time": time,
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
                : "Unable to retrieve radar frame from KNMI WMS.",
          },
        },
        { status: error.httpStatus },
      );
    }

    return NextResponse.json(
      {
        error: {
          code: "upstream_error",
          message: "Unable to retrieve radar frame from KNMI WMS.",
        },
      },
      { status: 503 },
    );
  }
}