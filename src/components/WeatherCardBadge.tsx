import type { ReactNode } from "react";

type WeatherCardBadgeProps = {
  children: ReactNode;
};

export function WeatherCardBadge({ children }: WeatherCardBadgeProps) {
  return (
    <span className="inline-flex items-center rounded-md border border-[var(--border)] bg-[var(--background)]/60 px-2 py-0.5 text-[0.6875rem] font-medium text-[var(--muted)]">
      {children}
    </span>
  );
}