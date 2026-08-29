"use client";

import { useEffect, useRef, useState } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Money } from "./Money";

export type PotMeterSize = "sm" | "md" | "lg";

export interface PotMeterProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** Current pot, in integer pence. */
  potPence: number;
  /**
   * Pot at full capacity, in integer pence — the bar's 100% mark. Omit to
   * render the figure with a full bar (nothing to fill toward).
   */
  targetPence?: number;
  /** Caption above the figure (default "Pot"). */
  label?: string;
  size?: PotMeterSize;
  /** Hide the target / remainder line under the bar. */
  showTarget?: boolean;
  /** Right-hand slot on the caption row (e.g. a Badge or LiveDot). */
  trailing?: ReactNode;
}

const figureSizes: Record<PotMeterSize, "md" | "lg" | "xl"> = {
  sm: "md",
  md: "lg",
  lg: "xl",
};

const barHeights: Record<PotMeterSize, string> = {
  sm: "h-2",
  md: "h-3",
  lg: "h-4",
};

/**
 * PotMeter — the pot total in gold over a proportional fill bar. The figure
 * lifts briefly whenever the pot grows (a new stake landing) and the bar eases
 * to its new width; under reduced motion both settle instantly to the final
 * value, which stays fully legible.
 */
export function PotMeter({
  potPence,
  targetPence,
  label = "Pot",
  size = "md",
  showTarget = true,
  trailing,
  className,
  ...props
}: PotMeterProps) {
  const previous = useRef(potPence);
  const [bumped, setBumped] = useState(false);

  useEffect(() => {
    const grew = potPence > previous.current;
    previous.current = potPence;
    if (!grew) return;
    setBumped(true);
    const timer = window.setTimeout(() => setBumped(false), 700);
    return () => window.clearTimeout(timer);
  }, [potPence]);

  const hasTarget = typeof targetPence === "number" && targetPence > 0;
  const pct = hasTarget
    ? Math.min(Math.max((potPence / targetPence) * 100, 0), 100)
    : 100;
  const remaining = hasTarget ? Math.max(targetPence - potPence, 0) : 0;

  return (
    <div className={cn("flex flex-col gap-2", className)} {...props}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-xs font-medium uppercase tracking-wider text-ink-muted">
          {label}
        </span>
        {trailing}
      </div>

      <div role="status" aria-live="polite">
        <Money
          pence={potPence}
          tone="pot"
          size={figureSizes[size]}
          weight="bold"
          className={cn(
            "inline-block transition-transform duration-500 ease-out",
            bumped && "motion-safe:-translate-y-0.5 motion-safe:scale-[1.03]",
          )}
        />
      </div>

      <div
        className={cn(
          "relative w-full overflow-hidden rounded-full bg-surface-3",
          barHeights[size],
        )}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
        aria-label={
          hasTarget
            ? `${label} is ${Math.round(pct)} percent of target`
            : `${label} total`
        }
      >
        <span
          className="absolute inset-y-0 left-0 rounded-full bg-pot transition-[width] duration-700 ease-out"
          style={{ width: `${pct}%` }}
        />
      </div>

      {showTarget && hasTarget && (
        <div className="flex items-center justify-between text-xs text-ink-muted">
          <span className="font-mono tabular-nums text-ink-subtle">
            {Math.round(pct)}% of{" "}
            <Money pence={targetPence} compact tone="muted" weight="medium" />
          </span>
          {remaining > 0 && (
            <span className="font-mono tabular-nums text-ink-subtle">
              <Money pence={remaining} compact tone="muted" weight="medium" /> to
              fill
            </span>
          )}
        </div>
      )}
    </div>
  );
}
