import { describe, expect, it } from "vitest";

import {
  MAX_FAVORITES,
  addFavorite,
  isFavorite,
  parseFavorites,
  removeFavorite,
} from "./favorites";

const amsterdam = { latitude: 52.37, longitude: 4.9, name: "Amsterdam" };
const utrecht = { latitude: 52.09, longitude: 5.12, name: "Utrecht" };

describe("favorites", () => {
  it("adds, detects and removes by coordinates", () => {
    let list = addFavorite([], amsterdam);
    list = addFavorite(list, utrecht);
    expect(list.map((item) => item.name)).toEqual(["Amsterdam", "Utrecht"]);
    expect(isFavorite(list, { latitude: 52.37001, longitude: 4.9 })).toBe(true);
    list = removeFavorite(list, amsterdam);
    expect(list).toEqual([utrecht]);
    expect(isFavorite(list, amsterdam)).toBe(false);
  });

  it("does not store the same place twice", () => {
    const list = addFavorite(addFavorite([], amsterdam), { ...amsterdam, name: "A'dam" });
    expect(list).toHaveLength(1);
  });

  it("caps the list", () => {
    let list = [] as ReturnType<typeof addFavorite>;
    for (let i = 0; i < MAX_FAVORITES + 5; i += 1) {
      list = addFavorite(list, { latitude: 50 + i * 0.1, longitude: 5, name: `Plek ${i}` });
    }
    expect(list).toHaveLength(MAX_FAVORITES);
  });

  it("reads stored JSON tolerantly", () => {
    expect(parseFavorites(null)).toEqual([]);
    expect(parseFavorites("{kapot")).toEqual([]);
    expect(parseFavorites('{"a":1}')).toEqual([]);
    const raw = JSON.stringify([
      amsterdam,
      amsterdam,
      { latitude: "x", longitude: 5, name: "Fout" },
      { latitude: 40, longitude: -3, name: "Madrid" },
      { latitude: 52, longitude: 5, name: "" },
      null,
      utrecht,
    ]);
    expect(parseFavorites(raw)).toEqual([amsterdam, utrecht]);
  });
});
