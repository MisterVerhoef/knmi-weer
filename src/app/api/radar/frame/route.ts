import { unstable_cache } from "next/cache";
import { NextResponse } from "next/server";

import { RADAR_FRAME_CACHE_SECONDS } from "@/lib/radar/constants";
import { RadarUpstreamError } from "@/lib/radar/errors";
import { parseRadarFrameQuery, radarFrameCacheKey } from "@/lib/radar/validation";
import { fetchRadarFramePng, isTimeInRecentRadarWindow } from "@/lib/radar/wms";

export const dynamic = "force-dynamic";

const FRAME_SERVER_REVALIDATE_SECONDS = 300;

const memoryFrameCache = new Map<
  string,
  { body: ArrayBuffer; contentType: string; storedAt: number }
>();

function readMemoryFrame(cacheKey: string): { body: ArrayBuffer; contentType: string } | null {
  const entry = memoryFrameCache.get(cacheKey);
  if (!entry) {
    return null;
  }
  if (Date.now() - entry.storedAt > 86_400_000) {
    memoryFrameCache.delete(cacheKey);
    return null;
  }
  return { body: entry.body, contentType: entry.contentType };
}

function storeMemoryFrame(
  cacheKey: string,
  body: ArrayBuffer,
  contentType: string,
): void {
  memoryFrameCache.set(cacheKey, { body, contentType, storedAt: Date.now() });
}

async function fetchFrameWithCache(
  cacheKey: string,
  params: Parameters<typeof fetchRadarFramePng>[0],
): Promise<{ body: ArrayBuffer; contentType: string }> {
  return unstable_cache(
    () => fetchRadarFramePng(params),
    ["radar-frame", cacheKey],
    { revalidate: FRAME_SERVER_REVALIDATE_SECONDS },
  )();
}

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

  try {
    const { body, contentType } = await fetchFrameWithCache(cacheKey, {
      time,
      width,
      height,
      layer,
      style,
    });
    storeMemoryFrame(cacheKey, body, contentType);

    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": `public, max-age=${RADAR_FRAME_CACHE_SECONDS}, immutable`,
        "X-Radar-Time": time,
        "X-Radar-Cache-Key": cacheKey,
      },
    });
  } catch (error) {
    if (error instanceof RadarUpstreamError) {
      const stale = readMemoryFrame(cacheKey);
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