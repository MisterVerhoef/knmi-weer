/**
 * Collision-free placement of station markers on the map (pure, client-safe).
 *
 * Every marker has a preferred spot (centred above its station, matching the
 * MapLibre `anchor: "bottom"` marker) and a few nearby alternatives. Markers
 * are placed in priority order; a marker whose spots all overlap an obstacle
 * (the location marker and its label) or an already placed marker is hidden.
 * The selected marker is always shown.
 */

export type Box = { left: number; top: number; right: number; bottom: number };

export type MarkerLayoutItem = {
  id: string;
  /** Station point in container pixels (map.project). */
  x: number;
  y: number;
  /** Rendered marker size in pixels. */
  width: number;
  height: number;
  /** Higher is placed first. */
  priority: number;
  /** Always shown (falls back to the preferred spot when nothing fits). */
  pinned?: boolean;
};

export type MarkerPlacement = {
  visible: boolean;
  /** Offset from the preferred spot, for MapLibre `marker.setOffset`. */
  offsetX: number;
  offsetY: number;
  box: Box;
};

export type MarkerLayoutOptions = {
  /** Extra space kept around every marker (focus ring, readability). */
  padding?: number;
  /** Gap between the station point and a sideways/below spot. */
  gap?: number;
  /** Only try the preferred spot (no sideways moves), e.g. for a regular grid. */
  preferredSpotOnly?: boolean;
  /**
   * Avoided when a free offset exists (e.g. basemap place names), but never
   * a reason to hide a station. Hard `obstacles` still hide unpinned markers.
   */
  softObstacles?: Box[];
};

export function boxesOverlap(a: Box, b: Box): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

function inflate(box: Box, by: number): Box {
  return {
    left: box.left - by,
    top: box.top - by,
    right: box.right + by,
    bottom: box.bottom + by,
  };
}

/** Candidate offsets relative to the preferred spot (centred above the point). */
function candidateOffsets(item: MarkerLayoutItem, gap: number): [number, number][] {
  const { width: w, height: h } = item;
  const sideY = h / 2; // vertically centred on the point
  const sideX = w / 2 + gap;
  const farX = w + gap;
  const farY = h + gap;
  return [
    [0, 0], // above
    [-sideX, sideY], // left
    [sideX, sideY], // right
    [0, farY], // below
    [-sideX, 0], // upper left
    [sideX, 0], // upper right
    [-sideX, farY], // lower left
    [sideX, farY], // lower right
    // Second ring: sit fully beside a nearby chip (e.g. Wijdenes next to
    // Berkhout at the default NL overview zoom).
    [-farX, sideY],
    [farX, sideY],
    [-farX, 0],
    [farX, 0],
    [0, 2 * farY],
    [-farX, farY],
    [farX, farY],
  ];
}

function boxAt(item: MarkerLayoutItem, offsetX: number, offsetY: number): Box {
  const left = item.x - item.width / 2 + offsetX;
  const top = item.y - item.height + offsetY;
  return { left, top, right: left + item.width, bottom: top + item.height };
}

export function layoutStationMarkers(
  items: MarkerLayoutItem[],
  obstacles: Box[],
  options: MarkerLayoutOptions = {},
): Map<string, MarkerPlacement> {
  const padding = options.padding ?? 3;
  const gap = options.gap ?? 4;
  // Keep a wider berth around basemap names than between two chips, so a
  // "9°" marker does not sit on "Purmerend".
  const softPadding = padding + 6;
  const placed: Box[] = [];
  const result = new Map<string, MarkerPlacement>();
  const blocked = obstacles.map((box) => inflate(box, padding));
  const softBlocked = (options.softObstacles ?? []).map((box) => inflate(box, softPadding));

  const ordered = [...items].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) {
      return a.pinned ? -1 : 1;
    }
    if (b.priority !== a.priority) {
      return b.priority - a.priority;
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  for (const item of ordered) {
    let chosen: MarkerPlacement | null = null;
    const offsets: [number, number][] = options.preferredSpotOnly
      ? [[0, 0]]
      : candidateOffsets(item, gap);
    const tryOffsets = (avoidSoft: boolean): MarkerPlacement | null => {
      for (const [offsetX, offsetY] of offsets) {
        const box = boxAt(item, offsetX, offsetY);
        const padded = inflate(box, padding);
        const hitsHard =
          blocked.some((other) => boxesOverlap(padded, other)) ||
          placed.some((other) => boxesOverlap(padded, other));
        if (hitsHard) {
          continue;
        }
        if (avoidSoft && softBlocked.some((other) => boxesOverlap(padded, other))) {
          continue;
        }
        return { visible: true, offsetX, offsetY, box };
      }
      return null;
    };
    chosen = tryOffsets(true);
    if (!chosen) {
      // Prefer the hard-free offset that overlaps names the least (never hide).
      let best: MarkerPlacement | null = null;
      let bestOverlap = Number.POSITIVE_INFINITY;
      for (const [offsetX, offsetY] of offsets) {
        const box = boxAt(item, offsetX, offsetY);
        const padded = inflate(box, padding);
        const hitsHard =
          blocked.some((other) => boxesOverlap(padded, other)) ||
          placed.some((other) => boxesOverlap(padded, other));
        if (hitsHard) {
          continue;
        }
        let overlap = 0;
        for (const soft of softBlocked) {
          const dx = Math.min(padded.right, soft.right) - Math.max(padded.left, soft.left);
          const dy = Math.min(padded.bottom, soft.bottom) - Math.max(padded.top, soft.top);
          if (dx > 0 && dy > 0) {
            overlap += dx * dy;
          }
        }
        if (overlap < bestOverlap) {
          bestOverlap = overlap;
          best = { visible: true, offsetX, offsetY, box };
        }
      }
      chosen = best;
    }
    if (!chosen && item.pinned) {
      chosen = { visible: true, offsetX: 0, offsetY: 0, box: boxAt(item, 0, 0) };
    }
    if (chosen) {
      placed.push(inflate(chosen.box, padding));
      result.set(item.id, chosen);
    } else {
      result.set(item.id, {
        visible: false,
        offsetX: 0,
        offsetY: 0,
        box: boxAt(item, 0, 0),
      });
    }
  }

  return result;
}
