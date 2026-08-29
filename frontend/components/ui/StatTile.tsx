import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export type StatSentiment = "positive" | "negative" | "neutral";
export type StatTileSize = "sm" | "md" | "lg";

export interface StatTileProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** Small uppercase caption above the figure (e.g. "Reps", "Pace"). */
  label: ReactNode;
  /**
   * The figure. Numbers and strings render in tabular mono; pass a node
   * (e.g. `<Money />`) when the figure formats itself.
   */
  value: ReactNode;
  /** Trailing unit rendered next to the figure ("reps", "mi", "/km"). */
  unit?: ReactNode;
  /** Sentiment of the figure — maps to success / danger / ink. */
  sentiment?: StatSentiment;
  size?: StatTileSize;
  /** Leading icon, rendered in the sentiment hue. */
  icon?: ReactNode;
  /** Supporting line under the figure (e.g. "best 42"). */
  hint?: ReactNode;
  /** Announce updates to assistive tech — for figures that tick live. */
  live?: boolean;
  /** Drop the surface + border, for tiles already inside a Card. */
  bare?: boolean;
}

const sentiments: Record<StatSentiment, string> = {
  positive: "text-success-text",
  negative: "text-danger-text",
  neutral: "text-ink-strong",
};

const valueSizes: Record<StatTileSize, string> = {
  sm: "text-lg",
  md: "text-2xl",
  lg: "text-4xl",
};

const unitSizes: Record<StatTileSize, string> = {
  sm: "text-[0.6875rem]",
  md: "text-xs",
  lg: "text-sm",
};

const paddings: Record<StatTileSize, string> = {
  sm: "p-3",
  md: "p-4",
  lg: "p-5",
};

/**
 * StatTile — a labelled figure for scoreboard readouts (reps, pace, distance,
 * P&L). Figures render in tabular mono so columns of tiles line up exactly.
 * `sentiment` tints the figure only; the label stays muted for contrast.
 */
export function StatTile({
  label,
  value,
  unit,
  sentiment = "neutral",
  size = "md",
  icon,
  hint,
  live = false,
  bare = false,
  className,
  ...props
}: StatTileProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-1",
        !bare && "rounded-md border border-line bg-surface-2",
        !bare && paddings[size],
        className,
      )}
      {...props}
    >
      <span className="flex items-center gap-1.5 text-[0.6875rem] font-medium uppercase tracking-wider text-ink-muted">
        {icon && (
          <span className={cn("shrink-0", sentiments[sentiment])} aria-hidden>
            {icon}
          </span>
        )}
        {label}
      </span>

      <span
        className="flex items-baseline gap-1.5"
        {...(live ? { role: "status", "aria-live": "polite" } : {})}
      >
        <span
          className={cn(
            "font-mono font-semibold tabular-nums tracking-tight",
            valueSizes[size],
            sentiments[sentiment],
          )}
        >
          {value}
        </span>
        {unit && (
          <span
            className={cn(
              "font-mono uppercase tracking-wide text-ink-subtle",
              unitSizes[size],
            )}
          >
            {unit}
          </span>
        )}
      </span>

      {hint && <span className="text-xs text-ink-subtle">{hint}</span>}
    </div>
  );
}
