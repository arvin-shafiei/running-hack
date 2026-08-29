import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export type LiveDotVariant =
  | "brand"
  | "success"
  | "pot"
  | "danger"
  | "info"
  | "neutral";
export type LiveDotSize = "sm" | "md";

export interface LiveDotProps
  extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  /** Pulse while true; a still dot when false (e.g. a paused feed). */
  active?: boolean;
  variant?: LiveDotVariant;
  size?: LiveDotSize;
  /** Text beside the dot. Pass `label="LIVE"` for the classic treatment. */
  label?: ReactNode;
  /**
   * Screen-reader description of the state. Defaults to "Live" / "Not live".
   * The dot itself is decorative; this is what assistive tech announces.
   */
  srLabel?: string;
}

// `bg-current` + a text hue keeps the halo and core exactly in sync.
const variants: Record<LiveDotVariant, string> = {
  brand: "text-brand-text",
  success: "text-success-text",
  pot: "text-pot-text",
  danger: "text-danger-text",
  info: "text-info-text",
  neutral: "text-ink-muted",
};

const dotSizes: Record<LiveDotSize, string> = {
  sm: "h-1.5 w-1.5",
  md: "h-2 w-2",
};

const labelSizes: Record<LiveDotSize, string> = {
  sm: "text-[0.625rem]",
  md: "text-[0.6875rem]",
};

/**
 * LiveDot — a pulsing "this is live" indicator. The halo uses `animate-ping`,
 * which globals.css neutralizes under `prefers-reduced-motion: reduce`; the
 * solid core stays visible so the state reads without any motion at all.
 */
export function LiveDot({
  active = true,
  variant = "danger",
  size = "md",
  label,
  srLabel,
  className,
  ...props
}: LiveDotProps) {
  const announced = srLabel ?? (active ? "Live" : "Not live");

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 align-middle",
        variants[variant],
        className,
      )}
      {...props}
    >
      <span
        className={cn("relative inline-flex shrink-0", dotSizes[size])}
        aria-hidden
      >
        {active && (
          <span
            className={cn(
              "absolute inset-0 rounded-full bg-current opacity-70 motion-safe:animate-ping",
            )}
          />
        )}
        <span
          className={cn(
            "relative inline-flex rounded-full bg-current",
            dotSizes[size],
            !active && "opacity-40",
          )}
        />
      </span>
      {label != null && (
        <span
          className={cn(
            "font-mono font-semibold uppercase tracking-[0.14em]",
            labelSizes[size],
          )}
        >
          {label}
        </span>
      )}
      <span className="sr-only">{announced}</span>
    </span>
  );
}
