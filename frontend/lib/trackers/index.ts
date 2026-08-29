/**
 * Tracker seam (ARCHITECTURE.md §8).
 *
 * A `Tracker` measures a challenge attempt and produces a `Result`. The UI
 * depends ONLY on this interface — never on a concrete tracker — so a real
 * pose/geolocation model can be dropped in later without touching feature
 * pages. Pick an implementation with `createTracker(mode, config)`.
 */

import type { Result, TrackingMode } from "../types";

/** A live, in-progress reading pushed to subscribers while a tracker runs. */
export interface TrackerPartial {
  /** Current measured quantity (reps, miles, seconds, …). */
  value: number;
  unit: string;
  /** Milliseconds since `start()`. */
  elapsedMs: number;
  /** Model confidence 0..1, when the tracker is model-based. */
  confidence?: number;
  state: TrackerState;
}

export type TrackerState = "idle" | "running" | "stopped";

/**
 * The contract every tracker implements.
 * - `start()` begins measuring.
 * - `stop()` ends measuring and resolves the final `Result`.
 * - `subscribe(cb)` streams `TrackerPartial`s; returns an unsubscribe fn.
 */
export interface Tracker {
  start(): void;
  stop(): Promise<Result>;
  subscribe(cb: (partial: TrackerPartial) => void): () => void;
}

export interface TrackerConfig {
  /** Challenge unit, e.g. "reps" | "miles" | "seconds". */
  unit: string;
  /** true: more is better (reps); false: less is better (time). */
  higherWins?: boolean;
}

export { HonorTracker } from "./HonorTracker";
export { BrowserModelTracker, TrackerNotImplementedError } from "./BrowserModelTracker";

import { HonorTracker } from "./HonorTracker";
import { BrowserModelTracker } from "./BrowserModelTracker";

/**
 * Resolve a tracker for a challenge's `trackingMode`. `manual` and `honor` both
 * use the `HonorTracker` (self-reported entry); `browser_model` returns the
 * placeholder until a real model is wired in.
 */
export function createTracker(
  mode: TrackingMode,
  config: TrackerConfig,
): Tracker {
  switch (mode) {
    case "browser_model":
      return new BrowserModelTracker(config);
    case "manual":
    case "honor":
    default:
      return new HonorTracker(config);
  }
}
