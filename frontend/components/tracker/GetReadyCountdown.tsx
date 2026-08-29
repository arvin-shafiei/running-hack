"use client";

/**
 * GetReadyCountdown — the 3-2-1 that runs over the camera stage before counting
 * starts, so the athlete has time to get into position instead of losing their
 * first rep to setup.
 *
 * Purely presentational: the owning studio decides when to mount it and what
 * happens at zero. For reduced-motion users the number simply swaps with no
 * zoom/pulse, and the whole countdown is skippable.
 */

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";

export interface GetReadyCountdownProps {
  /** Seconds to count down from. */
  from?: number;
  /** Fires once when the countdown reaches zero. */
  onDone: () => void;
  /** Fires if the athlete skips ahead. */
  onSkip?: () => void;
  reducedMotion?: boolean;
  /** Coaching line shown above the number, e.g. "Get side-on to the camera". */
  hint?: string;
}

export default function GetReadyCountdown({
  from = 3,
  onDone,
  onSkip,
  reducedMotion = false,
  hint,
}: GetReadyCountdownProps) {
  const [n, setN] = useState(from);
  // Keep the callback in a ref so restarting the interval isn't tied to an
  // unstable parent function identity. Assigned in an effect, never in render.
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  }, [onDone]);

  // `from` is the initial state; a later change restarts the count below.
  const startedFrom = useRef(from);

  useEffect(() => {
    if (startedFrom.current !== from) {
      startedFrom.current = from;
      setN(from);
    }
    const id = setInterval(() => {
      setN((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          doneRef.current();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [from]);

  return (
    <div
      // Overlays the video stage, which is dark in both themes — pinned
      // light-on-dark so the copy does not go dark-on-dark in light mode.
      className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-black/70 backdrop-blur-sm"
      role="status"
      aria-live="assertive"
      aria-label={n > 0 ? `Starting in ${n}` : "Go"}
    >
      {hint && (
        <p className="max-w-xs px-4 text-center text-sm font-medium text-white">
          {hint}
        </p>
      )}
      <div
        // `key` restarts the entrance animation on every tick.
        key={n}
        className={
          "font-mono text-[6rem] font-bold leading-none tabular-nums text-brand sm:text-[8rem] " +
          (reducedMotion ? "" : "animate-rise")
        }
        style={reducedMotion ? undefined : { textShadow: "0 0 40px rgba(198,242,78,0.45)" }}
      >
        {n > 0 ? n : "GO"}
      </div>
      {onSkip && n > 0 && (
        <Button variant="ghost" size="sm" onClick={onSkip}>
          Skip
        </Button>
      )}
    </div>
  );
}
