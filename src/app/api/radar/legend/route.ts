import { NextResponse } from "next/server";

import { RADAR_LEGEND_CACHE_SECONDS } from "@/lib/radar/constants";
import { RadarUpstreamError } from "@/lib/radar/errors";
import { fetchRadarLegendPng } from "@/lib/radar/wms";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  try {
    const { body, contentType } = await fetchRadarLegendPng();

    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": `public, max-age=${RADAR_LEGEND_CACHE_SECONDS}, stale-while-revalidate=600`,
      },
    });
  } catch (error) {
    if (error instanceof RadarUpstreamError) {
      return NextResponse.json(
        {
          error: {
            code: error.code,
            message: "Unable to retrieve radar legend from KNMI WMS.",
          },
        },
        { status: error.httpStatus },
      );
    }

    return NextResponse.json(
      {
        error: {
          code: "upstream_error",
          message: "Unable to retrieve radar legend from KNMI WMS.",
        },
      },
      { status: 503 },
    );
  }
}