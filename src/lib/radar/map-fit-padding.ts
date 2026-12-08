export type MapFitPadding = {
  top: number;
  right: number;
  bottom: number;
  left: number;
  /**
   * Mobile: centre the framed area in the padded box (not only use the
   * padding for the zoom), so overlays never cover the framed centre.
   */
  centerInPadding?: boolean;
};

export const DEFAULT_MAP_FIT_PADDING: MapFitPadding = {
  top: 200,
  right: 16,
  bottom: 240,
  left: 16,
};

export function mapFitPaddingForLayout(options: {
  isDesktop: boolean;
  panelOpen: boolean;
  chromeBottomPx: number;
  viewportWidth: number;
  /**
   * Right edge (px from the left viewport edge) of the mobile weather plate.
   * When > 0 on mobile, the left padding keeps the location pin visible to
   * the right of the plate instead of underneath it.
   */
  plateRightPx?: number;
  /**
   * Measured height of the floating mobile radar card. When > 0 the bottom
   * padding reserves exactly that card (plus a margin) instead of a fixed guess,
   * so the pin never ends up underneath it.
   */
  radarChromePx?: number;
}): MapFitPadding {
  const { isDesktop, chromeBottomPx, plateRightPx = 0, radarChromePx = 0 } = options;

  if (isDesktop) {
    // The side panel already shrinks the map column; padding only reserves overlays.
    return {
      top: 168,
      right: 16,
      bottom: 220,
      left: 12,
    };
  }

  return {
    top: 72,
    right: 12,
    bottom: chromeBottomPx + (radarChromePx > 0 ? radarChromePx + 24 : 72),
    left: plateRightPx > 0 ? plateRightPx + 8 : 12,
    centerInPadding: true,
  };
}
/**
 * Shrink the padding (proportionally per axis) so at least `minInner` px of
 * canvas stays free; MapLibre warns "Map cannot fit within canvas" otherwise,
 * e.g. while the expanded weather sheet covers most of the map.
 * Returns null when the canvas has no size at all (skip fitting).
 */
export function clampFitPaddingToCanvas(
  padding: MapFitPadding,
  width: number,
  height: number,
  minInner = 32,
): MapFitPadding | null {
  if (!(width > 0) || !(height > 0)) {
    return null;
  }
  const scaleAxis = (a: number, b: number, size: number): [number, number] => {
    const room = Math.max(0, size - minInner);
    const total = a + b;
    if (total <= room) {
      return [a, b];
    }
    const factor = total > 0 ? room / total : 0;
    return [Math.floor(a * factor), Math.floor(b * factor)];
  };
  const [top, bottom] = scaleAxis(padding.top, padding.bottom, height);
  const [left, right] = scaleAxis(padding.left, padding.right, width);
  return { top, right, bottom, left, centerInPadding: padding.centerInPadding };
}
