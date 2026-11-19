const EARTH_RADIUS_KM = 6371;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export function findNearestStation<
  T extends { latitude: number; longitude: number },
>(lat: number, lon: number, stations: T[]): { station: T; distanceKm: number } {
  if (stations.length === 0) {
    throw new Error("Station list is empty");
  }

  let nearest = stations[0];
  let minDistance = haversineDistanceKm(lat, lon, nearest.latitude, nearest.longitude);

  for (let i = 1; i < stations.length; i++) {
    const candidate = stations[i];
    const distance = haversineDistanceKm(
      lat,
      lon,
      candidate.latitude,
      candidate.longitude,
    );
    if (distance < minDistance) {
      minDistance = distance;
      nearest = candidate;
    }
  }

  return {
    station: nearest,
    distanceKm: minDistance,
  };
}