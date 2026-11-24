import type { IControl } from "maplibre-gl";

/**
 * "3D" toggle as a MapLibre control, in the same top-right stack as the zoom
 * buttons. State lives in React; the control only renders and reports clicks.
 */
export class Map3dControl implements IControl {
  private container: HTMLDivElement | null = null;
  private button: HTMLButtonElement | null = null;

  constructor(private readonly onToggle: () => void) {}

  onAdd(): HTMLElement {
    const container = document.createElement("div");
    container.className = "maplibregl-ctrl maplibregl-ctrl-group map-3d-control";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "map-3d-control__button";
    button.dataset.testid = "map-3d-toggle";
    button.textContent = "3D";
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.onToggle();
    });
    container.append(button);
    this.container = container;
    this.button = button;
    this.setOn(false);
    return container;
  }

  onRemove(): void {
    this.container?.remove();
    this.container = null;
    this.button = null;
  }

  setOn(on: boolean): void {
    if (!this.button) {
      return;
    }
    this.button.setAttribute("aria-pressed", on ? "true" : "false");
    this.button.setAttribute("aria-label", on ? "3D-weergave uit" : "3D-weergave aan");
    this.button.title = on
      ? "3D uit (terug naar platte kaart). Kantelen: rechts-slepen, Ctrl+slepen of twee vingers"
      : "3D-weergave: gekantelde kaart";
    this.button.classList.toggle("map-3d-control__button--on", on);
  }
}
