import { cn } from "@/lib/utils";
import type { InsightPoint, TrendDirection } from "@/lib/types";

export interface SparklineProps {
  points: InsightPoint[];
  /** Tints the "after" segment: improving = success, worsening = danger. */
  direction: TrendDirection;
  unit?: string;
  className?: string;
}

const W = 320;
const H = 72;
const PAD = 6;

const afterTone: Record<TrendDirection, string> = {
  improving: "text-success-text",
  worsening: "text-danger-text",
  flat: "text-ink-muted",
};

/**
 * Sparkline — the primary metric over time, split at the intervention. The
 * baseline segment is muted; the post-change segment is tinted by whether the
 * metric moved the way the user wants. A dashed rule marks the change. Purely
 * presentational and deterministic, so it renders identically on server and
 * client.
 */
export function Sparkline({ points, direction, unit, className }: SparklineProps) {
  if (points.length < 2) return null;

  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;

  const x = (i: number) => PAD + (i / (points.length - 1)) * (W - 2 * PAD);
  const y = (v: number) => PAD + (1 - (v - min) / span) * (H - 2 * PAD);

  const firstAfter = points.findIndex((p) => p.phase === "after");
  const beforePts = firstAfter === -1 ? points : points.slice(0, firstAfter + 1);
  const afterPts = firstAfter === -1 ? [] : points.slice(firstAfter);

  const toPath = (pts: InsightPoint[], startIndex: number) =>
    pts
      .map((p, k) => `${k === 0 ? "M" : "L"}${x(startIndex + k).toFixed(1)},${y(p.value).toFixed(1)}`)
      .join(" ");

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={cn("h-20 w-full", className)}
      preserveAspectRatio="none"
      role="img"
      aria-label={`Trend of the tracked metric${unit ? ` in ${unit}` : ""}: ${points[0].value} to ${points[points.length - 1].value}, ${direction}.`}
    >
      {/* Baseline (before the change). */}
      <path
        d={toPath(beforePts, 0)}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-ink-subtle"
      />
      {/* After the change, tinted by direction. */}
      {afterPts.length > 1 && (
        <path
          d={toPath(afterPts, firstAfter)}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={afterTone[direction]}
        />
      )}
      {/* Intervention marker. */}
      {firstAfter > 0 && (
        <line
          x1={x(firstAfter)}
          y1={PAD}
          x2={x(firstAfter)}
          y2={H - PAD}
          stroke="currentColor"
          strokeWidth={1}
          strokeDasharray="3 3"
          className="text-brand"
        />
      )}
    </svg>
  );
}
