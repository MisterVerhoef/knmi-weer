import { describe, expect, it, vi } from "vitest";

import { applyMap3dMode, map3dTargetCamera, MAP_3D_MAX_PITCH, MAP_3D_PITCH } from "./map-3d";

function fakeMap(pitch = 0, bearing = 0) {
  const handler = () => ({ enable: vi.fn(), disable: vi.fn() });
  return {
    pitch,
    bearing,
    getPitch() {
      return this.pitch;
    },
    getBearing() {
      return this.bearing;
    },
    setMaxPitch: vi.fn(),
    dragRotate: handler(),
    touchPitch: handler(),
    touchZoomRotate: { enableRotation: vi.fn(), disableRotation: vi.fn() },
    keyboard: { enableRotation: vi.fn(), disableRotation: vi.fn() },
    easeTo: vi.fn(),
    jumpTo: vi.fn(),
    once: vi.fn(),
  };
}

describe("map3dTargetCamera", () => {
  it("tilts when 3D goes on, flattens north-up when it goes off", () => {
    expect(map3dTargetCamera(true, false)).toEqual({ pitch: MAP_3D_PITCH, bearing: 0 });
    expect(map3dTargetCamera(false, false)).toEqual({ pitch: 0, bearing: 0 });
  });

  it("never tilts by itself under prefers-reduced-motion", () => {
    expect(map3dTargetCamera(true, true)).toBeNull();
    expect(map3dTargetCamera(false, true)).toEqual({ pitch: 0, bearing: 0 });
  });
});

describe("applyMap3dMode", () => {
  it("on: enables gestures, raises the pitch limit and eases to the tilt", () => {
    const map = fakeMap();
    applyMap3dMode(map as never, true, { reducedMotion: false, animate: true });
    expect(map.setMaxPitch).toHaveBeenCalledWith(MAP_3D_MAX_PITCH);
    expect(map.dragRotate.enable).toHaveBeenCalled();
    expect(map.touchPitch.enable).toHaveBeenCalled();
    expect(map.easeTo).toHaveBeenCalledWith(expect.objectContaining({ pitch: MAP_3D_PITCH }));
  });

  it("on with reduced motion: gestures only, no camera move", () => {
    const map = fakeMap();
    applyMap3dMode(map as never, true, { reducedMotion: true, animate: true });
    expect(map.dragRotate.enable).toHaveBeenCalled();
    expect(map.easeTo).not.toHaveBeenCalled();
    expect(map.jumpTo).not.toHaveBeenCalled();
  });

  it("off: jumps flat without animation and disables every rotate/pitch gesture", () => {
    const map = fakeMap(45, 30);
    applyMap3dMode(map as never, false, { reducedMotion: true, animate: true });
    expect(map.jumpTo).toHaveBeenCalledWith({ pitch: 0, bearing: 0 });
    expect(map.setMaxPitch).toHaveBeenCalledWith(0);
    expect(map.dragRotate.disable).toHaveBeenCalled();
    expect(map.touchZoomRotate.disableRotation).toHaveBeenCalled();
    expect(map.keyboard.disableRotation).toHaveBeenCalled();
  });

  it("off on a flat map (2D default) changes nothing about the camera", () => {
    const map = fakeMap(0, 0);
    applyMap3dMode(map as never, false, { reducedMotion: false, animate: false });
    expect(map.easeTo).not.toHaveBeenCalled();
    expect(map.jumpTo).not.toHaveBeenCalled();
    expect(map.setMaxPitch).toHaveBeenCalledWith(0);
  });
});
