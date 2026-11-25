import type { IControl } from "maplibre-gl";

/**
 * "Terug naar locatie" in the zoom stack. React owns the click; this control
 * only renders the button and can be shown or hidden.
 */
export class MapRecenterControl implements IControl {
  private container: HTMLDivElement | null = null;
  private button: HTMLButtonElement | null = null;

  constructor(private readonly onRecenter: () => void) {}

  onAdd(): HTMLElement {
    const container = document.createElement("div");
    container.className = "maplibregl-ctrl maplibregl-ctrl-group map-recenter-control";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "map-recenter-control__button";
    button.dataset.testid = "map-recenter";
    button.setAttribute("aria-label", "Terug naar locatie");
    button.title = "Terug naar locatie";
    button.innerHTML =
      '<span class="map-recenter-control__icon" aria-hidden="true"></span>';
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.onRecenter();
    });
    container.append(button);
    this.container = container;
    this.button = button;
    this.setVisible(false);
    return container;
  }

  onRemove(): void {
    this.container?.remove();
    this.container = null;
    this.button = null;
  }

  setVisible(visible: boolean): void {
    if (!this.container) {
      return;
    }
    this.container.hidden = !visible;
    if (this.button) {
      this.button.tabIndex = visible ? 0 : -1;
    }
  }
}
