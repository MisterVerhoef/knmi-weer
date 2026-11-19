export type MapFitPadding = {
  top: number;
  right: number;
  bottom: number;
  left: number;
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
}): MapFitPadding {
  const { isDesktop, chromeBottomPx } = options;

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
    top: 168,
    right: 12,
    bottom: chromeBottomPx + 220,
    left: 12,
  };
}