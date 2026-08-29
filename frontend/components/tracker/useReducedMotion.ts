"use client";

/**
 * Reads `prefers-reduced-motion` as a value, not just as a CSS rule.
 *
 * `globals.css` already neutralises CSS animations for reduced-motion users,
 * but the studio's flourishes are drawn on a <canvas> (skeleton glow, rep
 * flash) and scheduled in JS (the 3-2-1 countdown), which that rule cannot
 * reach. Components pass this value down so those effects opt out too.
 */

import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void): () => void {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function getSnapshot(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia(QUERY).matches;
}

// The server has no media query to read; false keeps the first client render in
// agreement, and React re-reads the real value immediately after hydration.
const getServerSnapshot = (): boolean => false;

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
