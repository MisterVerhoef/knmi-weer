"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import {
  applyTheme,
  readStoredTheme,
  storeTheme,
  type ThemePreference,
} from "@/lib/theme/theme";

type ThemeOption = {
  id: ThemePreference;
  label: string;
  icon: ReactNode;
};

const iconProps = {
  "aria-hidden": true,
  className: "h-4 w-4 shrink-0",
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const OPTIONS: ThemeOption[] = [
  {
    id: "system",
    label: "Systeem",
    icon: (
      <svg {...iconProps}>
        <rect x="2" y="3" width="20" height="14" rx="2" />
        <path d="M8 21h8M12 17v4" />
      </svg>
    ),
  },
  {
    id: "light",
    label: "Licht",
    icon: (
      <svg {...iconProps}>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    ),
  },
  {
    id: "dark",
    label: "Donker",
    icon: (
      <svg {...iconProps}>
        <path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" />
      </svg>
    ),
  },
];

/**
 * Three-way appearance control: Systeem (follow the OS) / Licht / Donker.
 * Each option shows its own icon and label, so icon and text always name the
 * same state. Implemented as a radiogroup with roving tabindex: Tab reaches
 * the selected option, arrow keys move and select, Enter/Space activates.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const [preference, setPreference] = useState<ThemePreference>("system");
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    setPreference(readStoredTheme() ?? "system");
  }, []);

  const select = (next: ThemePreference) => {
    storeTheme(next);
    applyTheme(next);
    setPreference(next);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (index + 1) % OPTIONS.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (index - 1 + OPTIONS.length) % OPTIONS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = OPTIONS.length - 1;
    }
    if (nextIndex === null) {
      return;
    }
    event.preventDefault();
    select(OPTIONS[nextIndex].id);
    optionRefs.current[nextIndex]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label="Weergave"
      data-testid="theme-toggle"
      data-theme-state={preference}
      className={`inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--card)] p-1 ${className ?? ""}`}
    >
      {OPTIONS.map((option, index) => {
        const checked = preference === option.id;
        return (
          <button
            key={option.id}
            ref={(el) => {
              optionRefs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={`Weergave: ${option.label}`}
            tabIndex={checked ? 0 : -1}
            data-testid={`theme-option-${option.id}`}
            onClick={() => select(option.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className="focus-ring inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium whitespace-nowrap text-[var(--muted)] hover:bg-[var(--background)] aria-checked:bg-[var(--background)] aria-checked:text-[var(--foreground)] aria-checked:shadow-inner"
          >
            {option.icon}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
