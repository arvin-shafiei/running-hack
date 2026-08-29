import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export type BadgeVariant =
  | "neutral"
  | "brand"
  | "success"
  | "pot"
  | "danger"
  | "info";
export type BadgeSize = "sm" | "md";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: BadgeSize;
  /** Leading status dot in the accent hue. */
  dot?: boolean;
  /** Use a monospace, uppercase treatment (good for statuses/codes). */
  mono?: boolean;
}

const variants: Record<BadgeVariant, string> = {
  neutral: "bg-surface-3 text-ink-muted ring-line",
  brand: "bg-brand-soft text-brand-text ring-current/20",
  success: "bg-success-soft text-success-text ring-current/20",
  pot: "bg-pot-soft text-pot-text ring-current/20",
  danger: "bg-danger-soft text-danger-text ring-current/20",
  info: "bg-info-soft text-info-text ring-current/20",
};

const sizes: Record<BadgeSize, string> = {
  sm: "h-5 gap-1 px-2 text-[0.6875rem]",
  md: "h-6 gap-1.5 px-2.5 text-xs",
};

/**
 * Badge — a compact status pill. Map domain statuses to a `variant` at the call
 * site (see frontend/DESIGN.md for the lobby/stake/verification status map).
 */
export function Badge({
  variant = "neutral",
  size = "md",
  dot = false,
  mono = false,
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full font-medium ring-1 ring-inset",
        mono && "font-mono uppercase tracking-wide",
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    >
      {dot && (
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full bg-current"
          aria-hidden
        />
      )}
      {children}
    </span>
  );
}
