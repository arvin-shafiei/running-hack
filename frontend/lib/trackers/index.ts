/**
 * Tracker seam (ARCHITECTURE.md §8).
 *
 * A `Tracker` measures a challenge attempt and produces a `Result`. The UI
 * depends ONLY on this interface — never on a concrete tracker — so a real
 * pose/geolocation model can be dropped in later without touching feature
 * pages. Pick an implementation with `createTracker(mode, config)`.
 */

import type { Evidence, Result, TrackingMode } from "../types";
import type { GeoPoint } from "./geo";
import type { PoseLiveDetail } from "./PoseTracker";
import type { GeoLiveDetail } from "./RunTracker";

/** Which concrete activity a `browser_model` tracker measures. */
export type ExerciseKind = "pushup" | "starjump" | "run";

/** Model-load / lifecycle status a model-based tracker can report to the UI. */
export type TrackerLoadStatus =
  | "idle"
  | "loading-model"
  | "requesting-permission"
  | "ready"
  | "running"
  | "stopped"
  | "error";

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
  /**
   * Optional: raw signals packaged as `Evidence` (type `"browser_model"`) for
   * the shadow backend / a verification request. Model trackers implement this;
   * the honor tracker does not.
   */
  getEvidence?(): Evidence | undefined;
  /**
   * Optional: report whether the measurement loop has stalled (a backgrounded
   * tab throttles `requestAnimationFrame` to a halt). Frame-loop trackers
   * implement this; GPS and honor trackers do not.
   */
  checkStalled?(): boolean;
  /** Optional: resume a loop that stalled while the tab was hidden. */
  resumeFromStall?(): void;
}

export interface TrackerConfig {
  /** Challenge unit, e.g. "reps" | "miles" | "seconds". */
  unit: string;
  /** true: more is better (reps); false: less is better (time). */
  higherWins?: boolean;

  /* -- browser_model options (all optional; ignored by the honor tracker) -- */

  /** Which activity to measure when `trackingMode` is `browser_model`. */
  exercise?: ExerciseKind;

  /* pose (pushup / starjump) */
  /** Frame source for pose detection (a webcam stream or an uploaded clip). */
  video?: HTMLVideoElement;
  /** Canvas to draw the live skeleton overlay onto (sized to the video). */
  overlayCanvas?: HTMLCanvasElement;
  /** Override the pose model `.task` URL (defaults to the MediaPipe CDN). */
  modelAssetPath?: string;
  /** Override the WASM runtime base path (defaults to a pinned CDN build). */
  wasmBasePath?: string;

  /* run (GPS) */
  /** Replay a fixed coordinate track instead of using real geolocation. */
  simulate?: boolean;
  /** Override the simulated track. */
  simulateTrack?: GeoPoint[];
  /**
   * Speed multiplier for `simulate` mode (default 1 = a real 8:00/mile pace).
   * A demo on stage can't wait 8 minutes for a mile, so the UI offers a
   * clearly-labelled fast replay. Never applies to real GPS.
   */
  simulateSpeed?: number;
  /** Distance unit for run tracking (default "miles"). */
  distanceUnit?: "miles" | "km";

  /** Mirror the skeleton overlay to match a CSS-flipped selfie-view video. */
  mirror?: boolean;
  /**
   * Suppress glow/flash flourishes. Canvas drawing bypasses the global
   * `prefers-reduced-motion` CSS rule, so the studio passes the match in.
   */
  reducedMotion?: boolean;

  /* lifecycle callbacks (used by the studio UIs; optional) */
  onStatus?: (status: TrackerLoadStatus, detail?: string) => void;
  onError?: (err: Error) => void;
  /** Fires once per newly counted rep, with the new total. */
  onRep?: (rep: number) => void;
  /** Live pose coaching detail (depth, phase, quality, form). */
  onPoseDetail?: (detail: PoseLiveDetail) => void;
  /** Live GPS signal detail for run tracking. */
  onGeoDetail?: (detail: GeoLiveDetail) => void;
}

export { HonorTracker } from "./HonorTracker";
export { BrowserModelTracker, TrackerNotImplementedError } from "./BrowserModelTracker";
export { PoseTracker } from "./PoseTracker";
export type { PoseLiveDetail, PoseQuality } from "./PoseTracker";
export { RunTracker } from "./RunTracker";
export type { GeoLiveDetail, GeoQuality } from "./RunTracker";
export type {
  FormReport,
  RepSample,
  RepCounter,
} from "./pose/repCounters";
export type { GeoPoint } from "./geo";
export {
  haversineMeters,
  metersToMiles,
  metersTo,
  pace,
  formatPace,
  SIMULATED_RUN_TRACK,
} from "./geo";

import { HonorTracker } from "./HonorTracker";
import { BrowserModelTracker } from "./BrowserModelTracker";

/**
 * Resolve a tracker for a challenge's `trackingMode`. `manual` and `honor` both
 * use the `HonorTracker` (self-reported entry); `browser_model` returns a real
 * client-side model tracker — pose rep-counting for `exercise: "pushup" |
 * "starjump"`, GPS for `exercise: "run"` (see `TrackerConfig`).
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
