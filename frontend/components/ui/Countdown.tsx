"use client";

import { useEffect, useRef, useState } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export type CountdownSize = "sm" | "md" | "lg";
export type CountdownTone = "neutral" | "brand" | "pot" | "danger";

export interface CountdownProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** Deadline — an RFC3339 string (as the API returns), Date, or epoch ms. */
  target: string | number | Date;
  /** Caption above the clock (e.g. "Locks in"). */
  label?: ReactNode;
  size?: CountdownSize;
  /** Base hue. Switches to danger automatically inside `urgentAtMs`. */
  tone?: CountdownTone;
  /** Go danger-toned below this many ms remaining (default 60_000). */
  urgentAtMs?: number;
  /** Shown once the deadline passes (default "Locked"). */
  expiredLabel?: ReactNode;
  /** Fired once, when the clock crosses zero. */
  onExpire?: () => void;
}

const figureSizes: Record<CountdownSize, string> = {
  sm: "text-base",
  md: "text-2xl",
  lg: "text-4xl",
};

const tones: Record<CountdownTone, string> = {
  neutral: "text-ink-strong",
  brand: "text-brand-text",
  pot: "text-pot-text",
  danger: "text-danger-text",
};

function toMs(target: string | number | Date): number {
  if (target instanceof Date) return target.getTime();
  if (typeof target === "number") return target;
  const parsed = Date.parse(target);
  return Number.isNaN(parsed) ? 0 : parsed;
}

const pad = (n: number): string => n.toString().padStart(2, "0");

/** Remaining ms as `H:MM:SS` (hours dropped when zero) — e.g. `04:31`. */
export function formatCountdown(remainingMs: number): string {
  const total = Math.max(Math.ceil(remainingMs / 1000), 0);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0) return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  return `${pad(minutes)}:${pad(seconds)}`;
}

/** Spoken form of the remaining time, for the live region. */
function spokenCountdown(remainingMs: number): string {
  const total = Math.max(Math.ceil(remainingMs / 1000), 0);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const parts: string[] = [];
  if (hours) parts.push(`${hours} hour${hours === 1 ? "" : "s"}`);
  if (minutes) parts.push(`${minutes} minute${minutes === 1 ? "" : "s"}`);
  if (!hours && seconds) parts.push(`${seconds} second${seconds === 1 ? "" : "s"}`);
  return parts.length ? parts.join(" ") + " remaining" : "less than a minute remaining";
}

/**
 * Countdown — a mono clock ticking down to a deadline (typically lobby lock).
 * Renders nothing time-dependent until mounted, so server and client markup
 * always agree. The visible digits update every second while the polite live
 * region only re-announces each minute, so screen readers aren't flooded.
 */
export function Countdown({
  target,
  label,
  size = "md",
  tone = "neutral",
  urgentAtMs = 60_000,
  expiredLabel = "Locked",
  onExpire,
  className,
  ...props
}: CountdownProps) {
  const targetMs = toMs(target);
  // `null` until the first client tick — avoids a hydration mismatch.
  const [remaining, setRemaining] = useState<number | null>(null);
  const fired = useRef(false);

  useEffect(() => {
    fired.current = false;
    const tick = () => {
      const next = Math.max(targetMs - Date.now(), 0);
      setRemaining(next);
      if (next === 0 && !fired.current) {
        fired.current = true;
        onExpire?.();
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [targetMs, onExpire]);

  const expired = remaining !== null && remaining <= 0;
  const urgent = remaining !== null && !expired && remaining <= urgentAtMs;
  const activeTone = expired || urgent ? "danger" : tone;

  // Before the first client tick we cannot read the clock during render without
  // breaking purity (and hydration), so hold the dashes until the effect lands.
  const display = remaining === null ? "--:--" : formatCountdown(remaining);

  return (
    <div className={cn("flex flex-col gap-1", className)} {...props}>
      {label != null && (
        <span className="text-[0.6875rem] font-medium uppercase tracking-wider text-ink-muted">
          {label}
        </span>
      )}

      {expired ? (
        <span
          className={cn(
            "font-mono font-semibold tabular-nums tracking-tight",
            figureSizes[size],
            tones.danger,
          )}
          role="status"
          aria-live="polite"
        >
          {expiredLabel}
        </span>
      ) : (
        <>
          <time
            dateTime={new Date(targetMs).toISOString()}
            suppressHydrationWarning
            aria-hidden
            className={cn(
              "font-mono font-semibold tabular-nums tracking-tight",
              figureSizes[size],
              tones[activeTone],
              urgent && "motion-safe:animate-pulse",
            )}
          >
            {display}
          </time>
          {/* Announced roughly once a minute rather than every second. */}
          <span className="sr-only" role="status" aria-live="polite">
            {remaining === null
              ? ""
              : spokenCountdown(Math.ceil(remaining / 60_000) * 60_000)}
          </span>
        </>
      )}
    </div>
  );
}
