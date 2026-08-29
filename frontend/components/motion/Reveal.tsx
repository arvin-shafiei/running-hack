"use client";

/**
 * Reveal — staggered entrance for content groups.
 *
 * The `animate-rise` keyframe already exists in the token layer; this only
 * schedules it. `animation-delay` is applied via inline style because the
 * delay is data-driven (list index), which Tailwind cannot express statically.
 *
 * Reduced motion: globals.css collapses every animation to ~0ms, so the
 * element still lands at its final, fully-opaque state. `both` fill on
 * `animate-rise` guarantees the from-state is never left painted.
 */

import type { CSSProperties, ElementType, ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface RevealProps {
  children: ReactNode;
  /** Position in the stagger sequence (0-based). */
  index?: number;
  /** Milliseconds between successive items (default 60). */
  step?: number;
  /** Cap so long lists never wait more than this before starting. */
  maxDelayMs?: number;
  as?: ElementType;
  className?: string;
  style?: CSSProperties;
}

export function Reveal({
  children,
  index = 0,
  step = 60,
  maxDelayMs = 420,
  as: Tag = "div",
  className,
  style,
}: RevealProps) {
  const delay = Math.min(index * step, maxDelayMs);
  return (
    <Tag
      className={cn("motion-safe:animate-rise", className)}
      style={{ animationDelay: `${delay}ms`, ...style }}
    >
      {children}
    </Tag>
  );
}
