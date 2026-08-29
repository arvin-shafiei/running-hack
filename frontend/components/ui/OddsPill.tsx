"use client";

import { useEffect, useRef, useState } from "react";
import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export type OddsFormat = "decimal" | "fractional" | "percent";
export type OddsPillSize = "sm" | "md";
export type OddsDirection = "up" | "down" | "none";

export interface OddsPillProps
  extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  /**
   * Implied probability of the outcome, 0..1. This is the source of truth —
   * every format is derived from it, so odds can never disagree with the
   * percentage shown.
   */
  probability: number;
  /** How to render the figure (default "decimal", e.g. `2.50`). */
  format?: OddsFormat;
  size?: OddsPillSize;
  /** Caption before the figure (e.g. a competitor's name). */
  label?: string;
  /** Force the movement indicator instead of deriving it from prop changes. */
  direction?: OddsDirection;
  /** Suppress the shift highlight (e.g. while a list is first painting). */
  animateShift?: boolean;
}

const sizes: Record<OddsPillSize, string> = {
  sm: "h-6 gap-1.5 px-2 text-[0.6875rem]",
  md: "h-7 gap-2 px-2.5 text-xs",
};

function clampProbability(p: number): number {
  if (!Number.isFinite(p)) return 0;
  return Math.min(Math.max(p, 0.0001), 0.9999);
}

/** Nearest tidy fraction for a decimal profit multiple (e.g. 1.5 -> "3/2"). */
function toFraction(profit: number): string {
  const denominators = [1, 2, 3, 4, 5, 6, 8, 10, 16, 20];
  let best = { num: 1, den: 1, err: Infinity };
  for (const den of denominators) {
    const num = Math.round(profit * den);
    if (num < 1) continue;
    const err = Math.abs(profit - num / den);
    if (err < best.err) best = { num, den, err };
  }
  return `${best.num}/${best.den}`;
}

export function formatOdds(probability: number, format: OddsFormat): string {
  const p = clampProbability(probability);
  const decimal = 1 / p;
  switch (format) {
    case "percent":
      return `${(p * 100).toFixed(p * 100 >= 10 ? 0 : 1)}%`;
    case "fractional":
      return toFraction(decimal - 1);
    default:
      return decimal.toFixed(2);
  }
}

/**
 * OddsPill — live implied odds for an outcome. Highlights briefly when the
 * number moves, and keeps a persistent ▲/▼ marker so the direction of the last
 * shift is still readable once the highlight fades (and under reduced motion,
 * where the highlight never plays at all).
 */
export function OddsPill({
  probability,
  format = "decimal",
  size = "md",
  label,
  direction,
  animateShift = true,
  className,
  ...props
}: OddsPillProps) {
  const previous = useRef(probability);
  const [drift, setDrift] = useState<OddsDirection>("none");
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    const before = previous.current;
    previous.current = probability;
    // Ignore sub-tick jitter so the pill doesn't strobe on noisy feeds.
    if (Math.abs(probability - before) < 0.0005) return;
    // Shortening odds = probability up.
    setDrift(probability > before ? "up" : "down");
    if (!animateShift) return;
    setFlash(true);
    const timer = window.setTimeout(() => setFlash(false), 900);
    return () => window.clearTimeout(timer);
  }, [probability, animateShift]);

  const move = direction ?? drift;
  const text = formatOdds(probability, format);
  const percent = formatOdds(probability, "percent");

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full font-mono font-semibold tabular-nums ring-1 ring-inset transition-colors duration-500 ease-out",
        flash
          ? move === "up"
            ? "bg-success-soft text-success-text ring-current/30"
            : "bg-danger-soft text-danger-text ring-current/30"
          : "bg-surface-3 text-ink-strong ring-line",
        sizes[size],
        className,
      )}
      role="status"
      aria-live="polite"
      aria-label={`${label ? `${label}: ` : ""}odds ${text}, ${percent} implied${
        move === "none" ? "" : move === "up" ? ", shortening" : ", drifting"
      }`}
      {...props}
    >
      {label && (
        <span className="max-w-24 truncate font-sans text-[0.6875rem] font-medium normal-case text-ink-muted">
          {label}
        </span>
      )}
      <span aria-hidden>{text}</span>
      {move !== "none" && (
        <span
          aria-hidden
          className={cn(
            "text-[0.625rem] leading-none",
            move === "up" ? "text-success-text" : "text-danger-text",
          )}
        >
          {move === "up" ? "▲" : "▼"}
        </span>
      )}
    </span>
  );
}
