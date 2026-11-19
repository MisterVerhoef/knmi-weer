import { describe, expect, it } from "vitest";

import {
  buildSuggestionFromWeergavenaam,
  formatGemeenteProvincie,
  formatPlaceLabel,
  rankSuggestions,
} from "./suggest";
import type { LocationSuggestion } from "./types";

describe("formatPlaceLabel", () => {
  it("collapses Utrecht, Utrecht, Utrecht", () => {
    expect(
      formatPlaceLabel("Utrecht, Utrecht, Utrecht", "woonplaats"),
    ).toEqual({ name: "Utrecht", subtitle: "Utrecht" });
  });

  it("shows gemeente and provincie without duplicate plaats", () => {
    expect(
      formatPlaceLabel("Amsterdam, Amsterdam, Noord-Holland", "woonplaats"),
    ).toEqual({ name: "Amsterdam", subtitle: "Amsterdam, Noord-Holland" });
  });

  it("parses gemeente prefix", () => {
    expect(formatPlaceLabel("Gemeente Utrecht", "gemeente")).toEqual({
      name: "Utrecht",
      subtitle: "Gemeente",
    });
  });
});

describe("formatGemeenteProvincie", () => {
  it("dedupes identical parts", () => {
    expect(formatGemeenteProvincie("Utrecht", "Utrecht", "Utrecht")).toBe(
      "Utrecht",
    );
  });
});

describe("rankSuggestions", () => {
  const items: LocationSuggestion[] = [
    buildSuggestionFromWeergavenaam(
      "1",
      "Nieuw-Amsterdam, Emmen, Drenthe",
      "woonplaats",
    ),
    buildSuggestionFromWeergavenaam("2", "Gemeente Utrecht", "gemeente"),
    buildSuggestionFromWeergavenaam(
      "3",
      "Utrecht, Utrecht, Utrecht",
      "woonplaats",
    ),
    buildSuggestionFromWeergavenaam(
      "4",
      "Utrechtse Heuvelrug, Utrecht, Utrecht",
      "gemeente",
    ),
  ];

  it("orders woonplaats prefix match before gemeente prefix match", () => {
    const ranked = rankSuggestions(items, "Utrecht");
    expect(ranked[0]?.name).toBe("Utrecht");
    expect(ranked[0]?.type).toBe("woonplaats");
    expect(ranked[1]?.name).toBe("Utrecht");
    expect(ranked[1]?.type).toBe("gemeente");
  });
});