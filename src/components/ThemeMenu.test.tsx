import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ThemeMenu } from "./ThemeMenu";

describe("ThemeMenu", () => {
  afterEach(() => {
    cleanup();
    delete document.documentElement.dataset.theme;
    window.localStorage.clear();
  });

  it("opent bij klik op de knop en toont het Weergave-menu", () => {
    render(<ThemeMenu />);
    const button = screen.getByTestId("theme-menu-button");
    expect(button.getAttribute("aria-label")).toBe("Weergave");
    expect(button.getAttribute("aria-haspopup")).toBe("dialog");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByTestId("theme-menu")).toBeNull();

    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    const menu = screen.getByTestId("theme-menu");
    expect(menu.getAttribute("role")).toBe("dialog");
    expect(menu.getAttribute("aria-label")).toBe("Weergave");
    expect(screen.getByTestId("theme-toggle")).toBeTruthy();
  });

  it("sluit op Escape en zet de focus terug op de knop", () => {
    render(<ThemeMenu />);
    const button = screen.getByTestId("theme-menu-button");
    fireEvent.click(button);
    expect(screen.getByTestId("theme-menu")).toBeTruthy();

    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByTestId("theme-menu")).toBeNull();
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(button);
  });

  it("sluit bij een klik buiten het menu", () => {
    render(
      <div>
        <ThemeMenu />
        <button type="button" data-testid="outside">
          buiten
        </button>
      </div>,
    );
    const button = screen.getByTestId("theme-menu-button");
    fireEvent.click(button);
    expect(screen.getByTestId("theme-menu")).toBeTruthy();

    fireEvent.pointerDown(screen.getByTestId("outside"));
    expect(screen.queryByTestId("theme-menu")).toBeNull();
  });

  it("selecteren van «Donker» zet data-theme op dark", () => {
    render(<ThemeMenu />);
    fireEvent.click(screen.getByTestId("theme-menu-button"));
    fireEvent.click(screen.getByTestId("theme-option-dark"));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(window.localStorage.getItem("knmi-weer:theme")).toBe("dark");
  });
});
