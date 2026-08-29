import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

export interface SkeletonProps {
  variant?: "rect" | "text" | "circle";
  width?: number | string;
  height?: number | string;
  /** Tailwind radius class override (e.g. "rounded-lg"). */
  radius?: string;
  className?: string;
  style?: CSSProperties;
}

const shimmer =
  "animate-shimmer bg-[length:200%_100%] bg-[linear-gradient(90deg,var(--surface-2),var(--surface-3),var(--surface-2))]";

/**
 * Skeleton — a shimmering placeholder for loading content. Match its size to
 * the element it stands in for so layout doesn't jump when data arrives.
 */
export function Skeleton({
  variant = "rect",
  width,
  height,
  radius,
  className,
  style,
}: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "block",
        shimmer,
        variant === "circle" && "rounded-full",
        variant === "text" && "rounded-sm",
        variant === "rect" && "rounded-md",
        radius,
        className,
      )}
      style={{
        width,
        height: height ?? (variant === "text" ? "0.75em" : undefined),
        ...style,
      }}
    />
  );
}

export interface SkeletonTextProps {
  lines?: number;
  className?: string;
}

/** SkeletonText — a stack of text lines; the last line is shortened. */
export function SkeletonText({ lines = 3, className }: SkeletonTextProps) {
  return (
    <div className={cn("flex flex-col gap-2", className)} aria-hidden="true">
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton
          key={i}
          variant="text"
          height="0.7rem"
          className={i === lines - 1 ? "w-2/3" : "w-full"}
        />
      ))}
    </div>
  );
}
