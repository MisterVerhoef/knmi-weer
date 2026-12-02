/** Hatch pattern for a warning area: diagonal stripes with transparent gaps. */

export type WarningHatchSpec = {
  size: number;
  stripe: number;
  alpha: number;
};

/** Default (wide) pattern: still open so radar and labels stay readable. */
export const WARNING_HATCH_STANDARD: WarningHatchSpec = {
  size: 16,
  stripe: 3,
  alpha: 210,
};

/** Airier pattern on 375, so place names and chips are not swamped. */
export const WARNING_HATCH_AIRY: WarningHatchSpec = {
  size: 22,
  stripe: 2,
  alpha: 175,
};

export function warningHatchSpecForWidth(viewportWidth: number): WarningHatchSpec {
  return viewportWidth <= 1023 ? WARNING_HATCH_AIRY : WARNING_HATCH_STANDARD;
}

export function warningHatchKey(spec: WarningHatchSpec): string {
  return `${spec.size}x${spec.stripe}@${spec.alpha}`;
}

/** Fraction of the tile that is painted (lower is airier). */
export function warningHatchFillRatio(spec: WarningHatchSpec): number {
  return spec.stripe / spec.size;
}

export function buildWarningHatchImageData(
  hex: string,
  spec: WarningHatchSpec,
): { width: number; height: number; data: Uint8ClampedArray } {
  const { size, stripe, alpha } = spec;
  const value = Number.parseInt(hex.replace("#", ""), 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = (y * size + x) * 4;
      if ((x + y) % size < stripe) {
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
        data[i + 3] = alpha;
      }
    }
  }
  return { width: size, height: size, data };
}
