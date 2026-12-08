"use client";

import { useEffect, useId, useRef, useState } from "react";

import { ThemeToggle } from "./ThemeToggle";

/**
 * Mobile «Weergave» menu: a 44×44 round icon button in the top chrome that
 * opens a small dialog with the theme radiogroup (stack layout). Closes on
 * Escape (focus returns to the button), on outside pointerdown and when the
 * button is clicked again.
 */
export function ThemeMenu() {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (
        target &&
        (panelRef.current?.contains(target) || buttonRef.current?.contains(target))
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }
      // Keep the bottom sheet's own Escape handler from collapsing it too.
      event.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  // Move focus to the checked radio option once the popover is open (after
  // the toggle has read the stored preference).
  useEffect(() => {
    if (!open) {
      return;
    }
    const id = window.requestAnimationFrame(() => {
      const checked = panelRef.current?.querySelector<HTMLElement>(
        '[role="radio"][aria-checked="true"]',
      );
      checked?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        className="map-first-chrome-icon-button focus-ring rounded-full"
        aria-label="Weergave"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        data-testid="theme-menu-button"
        onClick={() => setOpen((value) => !value)}
      >
        <svg
          aria-hidden
          className="h-5 w-5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" stroke="none" />
        </svg>
      </button>
      {open ? (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label="Weergave"
          data-testid="theme-menu"
          className="absolute top-[calc(100%+8px)] right-0 z-30 w-[200px] rounded-2xl border border-[var(--border)] bg-[var(--card)] p-2 shadow-[var(--glass-shadow)]"
        >
          <p className="px-2 pt-1 pb-1.5 text-sm font-semibold text-[var(--foreground)]">
            Weergave
          </p>
          <ThemeToggle layout="stack" />
        </div>
      ) : null}
    </div>
  );
}
