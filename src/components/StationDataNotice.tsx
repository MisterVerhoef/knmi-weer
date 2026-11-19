type StationDataNoticeProps = {
  message: string;
  testId?: string;
};

export function StationDataNotice({ message, testId }: StationDataNoticeProps) {
  return (
    <p
      role="status"
      className="rounded-lg border border-[var(--border)] bg-[var(--background)]/80 px-3 py-2 text-sm text-[var(--muted)]"
      data-testid={testId ?? "station-data-notice"}
    >
      {message}
    </p>
  );
}