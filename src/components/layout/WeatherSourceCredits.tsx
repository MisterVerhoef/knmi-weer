import { ThemeToggle } from "@/components/ThemeToggle";
import { SiteFooter } from "@/components/SiteFooter";

type WeatherSourceCreditsProps = {
  /** Compact layout for narrow panel / sheet */
  compact?: boolean;
};

export function WeatherSourceCredits({ compact }: WeatherSourceCreditsProps) {
  const className = compact
    ? "weather-credits border-t border-[var(--border)] pt-4 text-xs text-[var(--muted)]"
    : "weather-credits";

  return (
    <div className={className} data-testid="weather-source-credits">
      {compact ? (
        <div className="mb-3 lg:hidden" data-testid="theme-toggle-mobile">
          <ThemeToggle />
        </div>
      ) : null}
      <SiteFooter embedded />
    </div>
  );
}
