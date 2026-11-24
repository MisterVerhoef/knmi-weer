/**
 * B1 "3D-stand": a tilted, rotatable map as an opt-in mode. 2D (no pitch,
 * no rotation) stays the default and behaves exactly as before.
 */
import type { Map as MaplibreMap } from "maplibre-gl";

/** localStorage key ("1" = 3D on). */
export const MAP_3D_KEY = "knmi-weer:map-3d";

/** Tilt applied when 3D is switched on (degrees). */
export const MAP_3D_PITCH = 50;

/**
 * Highest tilt users can reach. Above ~60° the radar image (a flat overlay)
 * gets too foreshortened to read and the horizon shows empty sky.
 */
export const MAP_3D_MAX_PITCH = 60;

/** Duration of the tilt animation (ms); 0 under prefers-reduced-motion. */
export const MAP_3D_EASE_MS = 600;

export type Map3dCamera = { pitch: number; bearing: number };

/**
 * Camera to move to when the mode changes. Switching 3D on tilts to
 * MAP_3D_PITCH, except under reduced motion: then nothing tilts by itself
 * (null) and the user tilts by hand. Switching 3D off always returns to a
 * flat, north-up map.
 */
export function map3dTargetCamera(on: boolean, reducedMotion: boolean): Map3dCamera | null {
  if (!on) {
    return { pitch: 0, bearing: 0 };
  }
  return reducedMotion ? null : { pitch: MAP_3D_PITCH, bearing: 0 };
}

/** Enable or disable every pitch/rotate gesture (mouse, touch, keyboard). */
export function setMap3dInteractions(map: MaplibreMap, on: boolean): void {
  map.setMaxPitch(on ? MAP_3D_MAX_PITCH : 0);
  if (on) {
    map.dragRotate.enable();
    map.touchPitch.enable();
    map.touchZoomRotate.enableRotation();
    map.keyboard.enableRotation();
  } else {
    map.dragRotate.disable();
    map.touchPitch.disable();
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
  }
}

/** Apply the mode: gestures plus (maybe) a camera move. */
export function applyMap3dMode(
  map: MaplibreMap,
  on: boolean,
  options: { reducedMotion: boolean; animate: boolean },
): void {
  // Raise the pitch limit before tilting, lower it only after flattening.
  if (on) {
    setMap3dInteractions(map, true);
  }
  const target = map3dTargetCamera(on, options.reducedMotion);
  if (target) {
    const unchanged =
      Math.abs(map.getPitch() - target.pitch) < 0.5 &&
      Math.abs(map.getBearing() - target.bearing) < 0.5;
    if (!unchanged) {
      if (options.animate && !options.reducedMotion) {
        map.easeTo({ ...target, duration: MAP_3D_EASE_MS });
      } else {
        map.jumpTo(target);
      }
    }
  }
  if (!on) {
    if (map.getPitch() > 0 && options.animate && !options.reducedMotion) {
      map.once("moveend", () => setMap3dInteractions(map, false));
    } else {
      setMap3dInteractions(map, false);
    }
  }
}
