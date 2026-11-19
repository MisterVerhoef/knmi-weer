import type { ReactNode } from "react";

import { IconAlert } from "./icons/WeatherIcons";

type AppAlertProps = {
  message: string;
  testId?: string;
  children?: ReactNode;
};

export function AppAlert({ message, testId, children }: AppAlertProps) {
  return (
    <div
      role="alert"
      className="flex gap-2 rounded-lg border border-[var(--error-border)] bg-[var(--error-bg)] px-3 py-2.5 text-sm text-[var(--error-fg)]"
      data-testid={testId}
    >
      <IconAlert className="mt-0.5 shrink-0 text-[var(--error-fg)]" />
      <div className="min-w-0 space-y-2">
        <p>{message}</p>
        {children}
      </div>
    </div>
  );
}