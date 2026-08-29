"use client";

/**
 * Reads `prefers-reduced-motion` as a value, not just as a CSS rule.
 *
 * `globals.css` already neutralises CSS animations for reduced-motion users,
 * but the studio's flourishes are drawn on a <canvas> (skeleton glow, rep
 * flash) and scheduled in JS (the 3-2-1 countdown), which that rule cannot
 * reach. Components pass this value down so those effects opt out too.
 */

import { useEffect, useState } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

export function useReducedMotion(): boolean {
  // Start false so server and first client render agree; the effect corrects it
  // before any animation has a chance to run.
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia(QUERY);
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return reduced;
}
