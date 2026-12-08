import { NextResponse } from "next/server";

import { upstreamFetch } from "@/lib/http/upstream-fetch";
import { demTileUpstreamUrl, parseDemTileCoords } from "@/lib/radar/dem-tile";

export const runtime = "nodejs";

const DEM_CACHE_CONTROL = "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400";

export async function GET(
  _request: Request,
  context: { params: Promise<{ z: string; x: string; y: string }> },
): Promise<NextResponse> {
  const { z, x, y } = await context.params;
  const coords = parseDemTileCoords(z, x, y);
  if (!coords) {
    return NextResponse.json(
      { error: { code: "invalid_params", message: "Ongeldige hoogte-tegel." } },
      { status: 400 },
    );
  }

  try {
    const upstream = await upstreamFetch(demTileUpstreamUrl(coords.z, coords.x, coords.y));
    if (!upstream.ok) {
      return new NextResponse(null, { status: 502 });
    }
    const bytes = await upstream.arrayBuffer();
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": DEM_CACHE_CONTROL,
      },
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
