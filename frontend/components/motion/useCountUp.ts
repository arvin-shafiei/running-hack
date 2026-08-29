"use client";

/**
 * useCountUp — roll a figure from its previous value to the next one.
 *
 * Returns an integer that can be handed straight to <Money pence> or a mono
 * figure. Two rules keep it honest:
 *   1. Under `prefers-reduced-motion` it returns the target immediately — no
 *      intermediate frames are ever painted.
 *   2. It never delays interaction; the value is only a display concern and the
 *      true value is always what the caller passed in.
 *
 * The first observed value is NOT animated (a page-load roll-up from zero reads
 * as a loading state and misrepresents the figure). Only subsequent changes
 * roll.
 */

import { useEffect, useRef, useState } from "react";

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function useCountUp(target: number, durationMs = 650): number {
  const [display, setDisplay] = useState(target);
  const fromRef = useRef(target);
  const frameRef = useRef<number | null>(null);
  const seededRef = useRef(false);

  useEffect(() => {
    // First run after mount: adopt the value without animating.
    if (!seededRef.current) {
      seededRef.current = true;
      fromRef.current = target;
      setDisplay(target);
      return;
    }

    const from = fromRef.current;
    if (from === target || prefersReducedMotion()) {
      fromRef.current = target;
      setDisplay(target);
      return;
    }

    const start = performance.now();
    const delta = target - from;

    const tick = (now: number) => {
      const t = Math.min((now - start) / durationMs, 1);
      // Exponential ease-out, matching the --ease-out token's character.
      const eased = 1 - Math.pow(1 - t, 4);
      setDisplay(Math.round(from + delta * eased));
      if (t < 1) {
        frameRef.current = requestAnimationFrame(tick);
      } else {
        fromRef.current = target;
        frameRef.current = null;
      }
    };

    frameRef.current = requestAnimationFrame(tick);
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      // Leaving mid-roll must not strand a stale figure on screen.
      fromRef.current = target;
    };
  }, [target, durationMs]);

  return display;
}
