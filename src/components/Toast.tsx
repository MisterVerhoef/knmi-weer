"use client";

type ToastProps = {
  message: string;
  /** Renders a checkmark before the message (success feedback). */
  withCheckmark?: boolean;
  actionLabel?: string;
  onAction?: () => void;
  testId?: string;
  actionTestId?: string;
};

/**
 * Short overlay message with an optional action. Rendered fixed at the
 * bottom, so it never shifts the compact top bar or adds a layout row.
 * role="status" + aria-live announces the message to screen readers.
 */
export function Toast({ message, withCheckmark, actionLabel, onAction, testId, actionTestId }: ToastProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-6 left-1/2 z-[60] flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-4 py-2.5 text-sm shadow-lg"
      data-testid={testId}
    >
      {withCheckmark ? (
        <span aria-hidden className="shrink-0 text-[var(--accent)]">
          ✓
        </span>
      ) : null}
      <span className="flex-1 text-[var(--foreground)]">{message}</span>
      {actionLabel ? (
        <>
          <span aria-hidden className="text-[var(--muted)]">
            {" · "}
          </span>
          <button
            type="button"
            className="focus-ring min-h-11 shrink-0 rounded px-2 font-semibold text-[var(--accent)] underline-offset-2 hover:underline"
            onClick={onAction}
            data-testid={actionTestId}
          >
            {actionLabel}
          </button>
        </>
      ) : null}
    </div>
  );
}
