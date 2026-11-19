import { NextResponse } from "next/server";

import { RADAR_FRAME_CACHE_SECONDS } from "@/lib/radar/constants";
import { RadarUpstreamError } from "@/lib/radar/errors";
import { parseRadarFrameQuery, radarFrameCacheKey } from "@/lib/radar/validation";
import { fetchRadarFramePng, isTimeInRecentRadarWindow } from "@/lib/radar/wms";

export const dynamic = "force-dynamic";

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

  try {
    const { body, contentType } = await fetchRadarFramePng({
      time,
      width,
      height,
      layer,
      style,
    });

    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": `public, max-age=${RADAR_FRAME_CACHE_SECONDS}, immutable`,
        "X-Radar-Time": time,
        "X-Radar-Cache-Key": radarFrameCacheKey(time),
      },
    });
  } catch (error) {
    if (error instanceof RadarUpstreamError) {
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