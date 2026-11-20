import { NextResponse } from "next/server";

import { RADAR_LEGEND_CACHE_SECONDS } from "@/lib/radar/constants";
import { buildRadarLegendSvg } from "@/lib/radar/legend-graphic";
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
        "X-Radar-Legend-Source": "knmi-wms",
      },
    });
  } catch {
    const { body, contentType } = buildRadarLegendSvg();
    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": `public, max-age=${RADAR_LEGEND_CACHE_SECONDS}, stale-while-revalidate=600`,
        "X-Radar-Legend-Source": "synthetic",
      },
    });
  }
}