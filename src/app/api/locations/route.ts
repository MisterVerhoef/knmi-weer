import { NextResponse } from "next/server";

import { LocationUpstreamError } from "@/lib/locations/errors";
import { getLocationSuggestions, lookupLocation } from "@/lib/locations/pdok";
import type { LocationErrorBody } from "@/lib/locations/types";
import { parseLocationQueryParams } from "@/lib/locations/validation";

export const dynamic = "force-dynamic";

const SUGGEST_CACHE_CONTROL = "public, s-maxage=300, stale-while-revalidate=60";
const LOOKUP_CACHE_CONTROL =
  "public, s-maxage=86400, stale-while-revalidate=3600";

function jsonError(
  code: LocationErrorBody["error"]["code"],
  message: string,
  status: number,
): NextResponse<LocationErrorBody> {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function GET(request: Request): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const parsed = parseLocationQueryParams(
    searchParams.get("q"),
    searchParams.get("id"),
  );

  if (parsed.mode === "error") {
    return jsonError(parsed.code, parsed.message, 400);
  }

  try {
    if (parsed.mode === "suggest") {
      const results = await getLocationSuggestions(parsed.q);
      return NextResponse.json(
        { results },
        { headers: { "Cache-Control": SUGGEST_CACHE_CONTROL } },
      );
    }

    const location = await lookupLocation(parsed.id);
    return NextResponse.json(
      { location },
      { headers: { "Cache-Control": LOOKUP_CACHE_CONTROL } },
    );
  } catch (error) {
    if (error instanceof LocationUpstreamError) {
      const message =
        error.code === "not_found"
          ? "Locatie niet gevonden."
          : "Kan PDOK Locatieserver niet bereiken.";
      return jsonError(error.code, message, error.httpStatus);
    }

    return jsonError(
      "upstream_error",
      "Kan PDOK Locatieserver niet bereiken.",
      503,
    );
  }
}