import { NextResponse } from "next/server";

import { MODEL_GRID_CACHE_SECONDS } from "@/lib/model-grid/constants";
import { getModelGrid, ModelGridUpstreamError } from "@/lib/model-grid/open-meteo";
import type { ModelGridErrorBody, ModelGridResponse } from "@/lib/model-grid/types";

export const dynamic = "force-dynamic";

/**
 * Coarse HARMONIE temperature grid over the Netherlands ("Verwachting
 * (model)"). One batched, server-cached Open-Meteo request; no query params.
 */
export async function GET(): Promise<NextResponse<ModelGridResponse | ModelGridErrorBody>> {
  try {
    const grid = await getModelGrid();
    return NextResponse.json(grid, {
      headers: {
        "Cache-Control": `public, max-age=300, s-maxage=${MODEL_GRID_CACHE_SECONDS / 2}, stale-while-revalidate=600`,
      },
    });
  } catch (error) {
    const code = error instanceof ModelGridUpstreamError ? error.code : "upstream_error";
    const status = error instanceof ModelGridUpstreamError ? error.httpStatus : 503;
    const message =
      code === "rate_limited"
        ? "Open-Meteo rate limit exceeded."
        : "Unable to retrieve the model grid from Open-Meteo.";
    return NextResponse.json({ error: { code, message } }, { status });
  }
}
