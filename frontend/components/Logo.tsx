import Link from "next/link";
import { cn } from "@/lib/utils";

export interface LogoProps {
  href?: string;
  showText?: boolean;
  className?: string;
}

/** The Stakes product mark — a lime tally/finish glyph + the wordmark. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center rounded-[9px] bg-brand text-brand-fg",
        className,
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="h-[62%] w-[62%]" fill="none">
        {/* Three ascending tally marks — the pot stacking up. */}
        <rect x="4" y="14" width="3.4" height="6" rx="1.2" fill="currentColor" />
        <rect x="10.3" y="9" width="3.4" height="11" rx="1.2" fill="currentColor" />
        <rect x="16.6" y="4" width="3.4" height="16" rx="1.2" fill="currentColor" />
      </svg>
    </span>
  );
}

/**
 * Logo — the clickable brand lockup for the nav. Links home by default.
 */
export function Logo({ href = "/", showText = true, className }: LogoProps) {
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
        className,
      )}
      aria-label="Stakes — home"
    >
      <LogoMark className="h-8 w-8 transition-transform duration-200 ease-out group-hover:-rotate-3" />
      {showText && (
        <span className="font-display text-lg font-extrabold uppercase tracking-[0.14em] text-ink-strong">
          Stakes
        </span>
      )}
    </Link>
  );
}
