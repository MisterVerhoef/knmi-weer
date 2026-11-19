type StaleDataNoticeProps = {
  visible: boolean;
};

export function StaleDataNotice({ visible }: StaleDataNoticeProps) {
  if (!visible) {
    return null;
  }

  return (
    <p
      role="status"
      className="rounded-lg border border-[var(--border)] bg-[var(--background)]/80 px-3 py-2 text-sm text-[var(--muted)]"
      data-testid="stale-data-notice"
    >
      Verouderd — laatste bekende weergegevens worden getoond tot een nieuwe
      meting lukt.
    </p>
  );
}