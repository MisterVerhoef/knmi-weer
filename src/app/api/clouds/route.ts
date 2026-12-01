import { NextResponse } from "next/server";

import { CLOUDS_CACHE_SECONDS } from "@/lib/clouds/constants";
import { CloudsUpstreamError, getClouds } from "@/lib/clouds/open-meteo";
import type { CloudsErrorBody } from "@/lib/clouds/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CACHE_CONTROL = `public, max-age=300, s-maxage=${CLOUDS_CACHE_SECONDS / 2}, stale-while-revalidate=600`;

export async function GET() {
  try {
    const data = await getClouds();
    return NextResponse.json(data, {
      headers: { "Cache-Control": CACHE_CONTROL },
    });
  } catch (error) {
    const code =
      error instanceof CloudsUpstreamError ? error.code : "upstream_error";
    const status =
      error instanceof CloudsUpstreamError
        ? error.httpStatus === 429
          ? 429
          : error.httpStatus >= 500
            ? 503
            : 502
        : 503;
    const body: CloudsErrorBody = {
      error: {
        code,
        message:
          code === "rate_limited"
            ? "Het wolkenmodel is tijdelijk beperkt."
            : "Bewolking is tijdelijk niet beschikbaar.",
      },
    };
    return NextResponse.json(body, { status });
  }
}
