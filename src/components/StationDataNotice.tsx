type StationDataNoticeProps = {
  message: string;
};

export function StationDataNotice({ message }: StationDataNoticeProps) {
  return (
    <p
      role="status"
      className="rounded-lg border border-[var(--border)] bg-[var(--background)]/80 px-3 py-2 text-sm text-[var(--muted)]"
      data-testid="station-data-notice"
    >
      {message}
    </p>
  );
}