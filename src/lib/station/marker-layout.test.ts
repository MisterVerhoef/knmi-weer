import { describe, expect, it } from "vitest";

import { boxesOverlap, layoutStationMarkers, type MarkerLayoutItem } from "./marker-layout";

function item(id: string, x: number, y: number, priority = 1, pinned = false): MarkerLayoutItem {
  return { id, x, y, width: 34, height: 22, priority, pinned };
}

function visibleBoxes(result: ReturnType<typeof layoutStationMarkers>) {
  return [...result.values()].filter((p) => p.visible).map((p) => p.box);
}

describe("layoutStationMarkers", () => {
  it("keeps far-apart markers at their preferred spot", () => {
    const result = layoutStationMarkers([item("a", 50, 50), item("b", 200, 200)], []);
    expect(result.get("a")).toMatchObject({ visible: true, offsetX: 0, offsetY: 0 });
    expect(result.get("b")).toMatchObject({ visible: true, offsetX: 0, offsetY: 0 });
  });

  it("moves a marker out of the way of an obstacle instead of hiding it", () => {
    // Obstacle (place label) right above the station point.
    const obstacle = { left: 30, top: 20, right: 110, bottom: 50 };
    const result = layoutStationMarkers([item("schiphol", 70, 52)], [obstacle]);
    const placement = result.get("schiphol")!;
    expect(placement.visible).toBe(true);
    expect(boxesOverlap(placement.box, obstacle)).toBe(false);
  });

  it("never returns overlapping visible markers and prefers higher priority", () => {
    const items = Array.from({ length: 30 }, (_, i) =>
      item(`s${i}`, 100 + (i % 6) * 6, 100 + Math.floor(i / 6) * 5, i === 7 ? 5 : 1),
    );
    const result = layoutStationMarkers(items, []);
    const boxes = visibleBoxes(result);
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        expect(boxesOverlap(boxes[i]!, boxes[j]!)).toBe(false);
      }
    }
    expect(result.get("s7")?.visible).toBe(true);
    expect(boxes.length).toBeLessThan(items.length);
  });

  it("always shows a pinned (selected) marker", () => {
    const obstacle = { left: 0, top: 0, right: 400, bottom: 400 };
    const result = layoutStationMarkers(
      [item("sel", 100, 100, 1, true), item("other", 150, 150)],
      [obstacle],
    );
    expect(result.get("sel")?.visible).toBe(true);
    expect(result.get("other")?.visible).toBe(false);
  });
});

describe("layoutStationMarkers preferredSpotOnly", () => {
  it("never moves an item sideways; it hides it instead", () => {
    const obstacle = { left: 90, top: 70, right: 110, bottom: 100 };
    const placements = layoutStationMarkers(
      [
        { id: "free", x: 300, y: 100, width: 24, height: 16, priority: 1 },
        { id: "blocked", x: 100, y: 100, width: 24, height: 16, priority: 1 },
      ],
      [obstacle],
      { preferredSpotOnly: true },
    );
    expect(placements.get("free")).toMatchObject({ visible: true, offsetX: 0, offsetY: 0 });
    expect(placements.get("blocked")?.visible).toBe(false);
  });
});
