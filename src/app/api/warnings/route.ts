import { NextResponse } from "next/server";

import { WARNINGS_CACHE_SECONDS } from "@/lib/warnings/constants";
import { getWarnings } from "@/lib/warnings/open-data";
import type { WarningsResponse } from "@/lib/warnings/types";

export const dynamic = "force-dynamic";

/**
 * Public KNMI weather warnings. Always 200: `status: "ok"` with zero or more
 * warnings, or `status: "unavailable"` when the server key is missing or the
 * upstream call failed. The API key never leaves the server.
 */
export async function GET(): Promise<NextResponse<WarningsResponse>> {
  const data = await getWarnings();
  const maxAge =
    data.status === "unavailable" ? 60 : Math.floor(WARNINGS_CACHE_SECONDS / 2);
  return NextResponse.json(data, {
    headers: {
      "Cache-Control": `public, max-age=${Math.min(maxAge, 300)}, s-maxage=${maxAge}, stale-while-revalidate=600`,
    },
  });
}
