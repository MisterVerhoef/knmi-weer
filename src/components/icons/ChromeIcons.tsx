type IconProps = { className?: string };

/** Chevron pointing up (rotate via CSS for "down"). */
export function IconChevronUp({ className }: IconProps) {
  return (
    <svg aria-hidden className={className ?? "h-5 w-5"} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 15l6-6 6 6" />
    </svg>
  );
}

export function IconSearch({ className }: IconProps) {
  return (
    <svg aria-hidden className={className ?? "h-5 w-5"} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5" />
    </svg>
  );
}
