import { describe, expect, it } from "vitest";

import {
  MAX_FAVORITES,
  addFavorite,
  isFavorite,
  parseFavorites,
  removeFavorite,
  touchFavorite,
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

  it("touchFavorite keeps one fixed order with the last used place on top", () => {
    let list = addFavorite(addFavorite([], amsterdam), utrecht);
    expect(list.map((item) => item.name)).toEqual(["Amsterdam", "Utrecht"]);

    // Using a place moves it to the front without duplicating it.
    list = touchFavorite(list, utrecht);
    expect(list.map((item) => item.name)).toEqual(["Utrecht", "Amsterdam"]);
    list = touchFavorite(list, utrecht);
    expect(list).toHaveLength(2);

    // A new place is added on top.
    const denHaag = { latitude: 52.08, longitude: 4.3, name: "Den Haag" };
    list = touchFavorite(list, denHaag);
    expect(list.map((item) => item.name)).toEqual(["Den Haag", "Utrecht", "Amsterdam"]);

    // Undo of a removal restores the same coordinates and name.
    list = removeFavorite(list, denHaag);
    list = touchFavorite(list, denHaag);
    expect(list[0]).toEqual(denHaag);
  });

  it("touchFavorite never exceeds the cap", () => {
    let list = [] as ReturnType<typeof addFavorite>;
    for (let i = 0; i < MAX_FAVORITES; i += 1) {
      list = addFavorite(list, { latitude: 50 + i * 0.1, longitude: 5, name: `Plek ${i}` });
    }
    list = touchFavorite(list, amsterdam);
    expect(list).toHaveLength(MAX_FAVORITES);
    expect(list[0]).toEqual(amsterdam);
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
