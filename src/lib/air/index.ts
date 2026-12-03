import { getAirModel } from "./cams";
import { getAirMeasured } from "./luchtmeetnet";
import type { AirResponse } from "./types";

/** Both halves are independent and never throw. */
export async function getAir(lat: number, lon: number): Promise<AirResponse> {
  const now = new Date();
  const [model, measured] = await Promise.all([
    getAirModel(lat, lon, now),
    getAirMeasured(lat, lon, now),
  ]);
  return { model, measured, retrievedAt: now.toISOString() };
}
