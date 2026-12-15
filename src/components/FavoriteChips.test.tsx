import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { FavoritePlace } from "@/lib/location/favorites";

import { FavoriteChips } from "./FavoriteChips";

const favorites: FavoritePlace[] = [
  { name: "Amsterdam", latitude: 52.37, longitude: 4.9 },
  { name: "Utrecht", latitude: 52.09, longitude: 5.12 },
  { name: "Groningen", latitude: 53.2194, longitude: 6.5665 },
];

describe("FavoriteChips", () => {
  afterEach(() => {
    cleanup();
  });

  it("rendert niets zonder favorieten", () => {
    const { container } = render(
      <FavoriteChips favorites={[]} currentLocation={null} onSelect={() => {}} />,
    );
    expect(container.firstChild).toBeNull();
    expect(screen.queryByTestId("favorite-chips")).toBeNull();
  });

  it("rendert één chip per favoriet in de bestaande volgorde", () => {
    render(
      <FavoriteChips
        favorites={favorites}
        currentLocation={null}
        onSelect={() => {}}
      />,
    );
    const chips = screen.getAllByTestId("favorite-chip");
    expect(chips.map((chip) => chip.textContent)).toEqual([
      "Amsterdam",
      "Utrecht",
      "Groningen",
    ]);
  });

  it("markeert de chip van de getoonde locatie als actief (zelfde lat/lon-test)", () => {
    render(
      <FavoriteChips
        favorites={favorites}
        currentLocation={{ latitude: 52.37, longitude: 4.9 }}
        onSelect={() => {}}
      />,
    );
    const chips = screen.getAllByTestId("favorite-chip");
    expect(chips[0].getAttribute("aria-current")).toBe("true");
    expect(chips[0].className).toContain("glass-chip--active");
    expect(chips[1].getAttribute("aria-current")).toBeNull();
    expect(chips[2].getAttribute("aria-current")).toBeNull();
  });

  it("callt de handler met de favoriet bij een klik", () => {
    const onSelect = vi.fn();
    render(
      <FavoriteChips
        favorites={favorites}
        currentLocation={null}
        onSelect={onSelect}
      />,
    );
    fireEvent.click(screen.getAllByTestId("favorite-chip")[1]);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(favorites[1]);
  });
});
