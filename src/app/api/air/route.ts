import { NextResponse } from "next/server";

import { getAir } from "@/lib/air";
import type { AirErrorBody, AirResponse } from "@/lib/air/types";
import { parseWeatherQueryParams } from "@/lib/weather/validation";

export const dynamic = "force-dynamic";

/**
 * Air quality for a location: CAMS model (Open-Meteo) plus the nearest
 * Luchtmeetnet station. Server-side only, cached in-process; either half can
 * be "unavailable" without failing the request.
 */
export async function GET(
  request: Request,
): Promise<NextResponse<AirResponse | AirErrorBody>> {
  const { searchParams } = new URL(request.url);
  const parsed = parseWeatherQueryParams(
    searchParams.get("lat"),
    searchParams.get("lon"),
  );
  if (!parsed.ok) {
    return NextResponse.json(
      { error: { code: parsed.code as "invalid_params" | "out_of_domain", message: parsed.message } },
      { status: parsed.code === "invalid_params" ? 400 : 422 },
    );
  }
  const data = await getAir(parsed.lat, parsed.lon);
  const allDown =
    data.model.status === "unavailable" && data.measured.status === "unavailable";
  return NextResponse.json(data, {
    headers: {
      "Cache-Control": allDown
        ? "no-store"
        : "public, max-age=300, s-maxage=600, stale-while-revalidate=1800",
    },
  });
}
