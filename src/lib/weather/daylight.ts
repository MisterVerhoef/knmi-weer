const RAD = Math.PI / 180;

/** Sun elevation at sunrise/sunset incl. refraction (WMO/Open-Meteo convention). */
const SUNRISE_ELEVATION_RAD = -0.833 * RAD;

/**
 * Day of year (1–366) of a UTC calendar date.
 */
function utcDayOfYear(date: Date): number {
  const start = Date.UTC(date.getUTCFullYear(), 0, 1);
  return Math.floor((date.getTime() - start) / 86_400_000) + 1;
}

/**
 * Simple sun-elevation check (Cooper declination + hour angle): is the sun
 * above the horizon at `latitude`/`longitude` at `date`?
 *
 * Safety net for model data without `is_day`: never assume day when the model
 * does not say. Accurate to a few minutes around sunrise/sunset, which is all
 * a weather pictogram needs.
 */
export function isDaylight(latitude: number, longitude: number, date: Date): boolean {
  const lat = latitude * RAD;
  // Solar declination (Cooper's equation).
  const decl =
    23.44 *
    RAD *
    Math.sin((2 * Math.PI * (284 + utcDayOfYear(date))) / 365);
  // Local solar time from UTC + longitude.
  const utcHours =
    date.getUTCHours() +
    date.getUTCMinutes() / 60 +
    date.getUTCSeconds() / 3600 +
    date.getUTCMilliseconds() / 3_600_000;
  const hourAngle = 15 * RAD * (utcHours + longitude / 15 - 12);
  const elevation = Math.asin(
    Math.sin(lat) * Math.sin(decl) +
      Math.cos(lat) * Math.cos(decl) * Math.cos(hourAngle),
  );
  return elevation > SUNRISE_ELEVATION_RAD;
}
