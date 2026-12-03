"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  type ReactNode,
  type TransitionEvent as ReactTransitionEvent,
} from "react";

import { ThemeToggle } from "@/components/ThemeToggle";

type WeatherSidePanelProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLayoutSettled: () => void;
  showToggle?: boolean;
  children: ReactNode;
};

const panelId = "weather-side-panel";

export function WeatherSidePanel({
  open,
  onOpenChange,
  onLayoutSettled,
  showToggle = true,
  children,
}: WeatherSidePanelProps) {
  const headingId = useId();
  const panelRef = useRef<HTMLElement>(null);

  const handleTransitionEnd = useCallback(
    (event: ReactTransitionEvent<HTMLElement>) => {
      if (event.propertyName === "width" || event.propertyName === "transform") {
        onLayoutSettled();
      }
    },
    [onLayoutSettled],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && open) {
        event.preventDefault();
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  return (
  <>
      {showToggle ? (
        <button
          type="button"
          className="map-first-panel-toggle focus-ring hidden lg:inline-flex"
          onClick={() => onOpenChange(!open)}
          aria-expanded={open}
          aria-controls={panelId}
          data-testid="weather-panel-toggle"
        >
          {open ? "Verberg weer" : "Toon weer"}
        </button>
      ) : null}

      <aside
        ref={panelRef}
        id={panelId}
        className={`weather-side-panel hidden lg:flex ${open ? "weather-side-panel--open" : ""}`}
        aria-labelledby={headingId}
        onTransitionEnd={handleTransitionEnd}
        data-testid="weather-side-panel"
      >
        <div className="weather-side-panel__inner">
          <header className="weather-side-panel__header">
            <h2 id={headingId} className="text-lg font-semibold">
              Weerdetails
            </h2>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <button
                type="button"
                className="focus-ring rounded-md border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-sm font-medium"
                onClick={() => onOpenChange(false)}
                aria-label="Sluiten weerpaneel"
                data-testid="weather-panel-close"
              >
                Sluiten
              </button>
            </div>
          </header>
          <div className="weather-side-panel__scroll">{children}</div>
        </div>
      </aside>
    </>
  );
}