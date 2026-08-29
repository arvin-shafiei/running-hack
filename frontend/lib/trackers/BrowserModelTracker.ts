/**
 * BrowserModelTracker — the `trackingMode: "browser_model"` entry point.
 *
 * The browser IS the tracker: this delegates to a real client-side model based
 * on `config.exercise` —
 *   - `"pushup"` / `"starjump"` → {@link PoseTracker} (MediaPipe pose rep count)
 *   - `"run"`                    → {@link RunTracker}  (Geolocation distance)
 *
 * If no exercise is specified it falls back to a placeholder whose `stop()`
 * rejects with {@link TrackerNotImplementedError}, so a caller can offer a
 * manual entry path instead of submitting a bogus zero.
 */

import type { Evidence, Result } from "../types";
import type {
  Tracker,
  TrackerConfig,
  TrackerPartial,
  TrackerState,
} from "./index";
import { PoseTracker } from "./PoseTracker";
import { RunTracker } from "./RunTracker";

export class TrackerNotImplementedError extends Error {
  constructor(
    message = "browser_model tracking needs a config.exercise of 'pushup', 'starjump', or 'run'",
  ) {
    super(message);
    this.name = "TrackerNotImplementedError";
  }
}

export class BrowserModelTracker implements Tracker {
  /** Model trackers are available in any browser context. */
  static readonly isAvailable =
    typeof window !== "undefined" && typeof navigator !== "undefined";

  private readonly impl: Tracker;

  constructor(config: TrackerConfig) {
    switch (config.exercise) {
      case "run":
        this.impl = new RunTracker(config);
        break;
      case "pushup":
      case "starjump":
        this.impl = new PoseTracker(config);
        break;
      default:
        this.impl = new UnconfiguredTracker(config);
    }
  }

  start(): void {
    this.impl.start();
  }
  stop(): Promise<Result> {
    return this.impl.stop();
  }
  subscribe(cb: (p: TrackerPartial) => void): () => void {
    return this.impl.subscribe(cb);
  }
  getEvidence(): Evidence | undefined {
    return this.impl.getEvidence?.();
  }
}

/** Placeholder used when `browser_model` is selected without an exercise. */
class UnconfiguredTracker implements Tracker {
  private readonly unit: string;
  private state: TrackerState = "idle";
  private startedAt: number | null = null;
  private subs = new Set<(p: TrackerPartial) => void>();

  constructor(config: TrackerConfig) {
    this.unit = config.unit;
  }
  start(): void {
    this.state = "running";
    this.startedAt = Date.now();
    this.emit();
  }
  async stop(): Promise<Result> {
    this.state = "stopped";
    this.emit();
    throw new TrackerNotImplementedError();
  }
  subscribe(cb: (p: TrackerPartial) => void): () => void {
    this.subs.add(cb);
    cb(this.snap());
    return () => {
      this.subs.delete(cb);
    };
  }
  private snap(): TrackerPartial {
    return {
      value: 0,
      unit: this.unit,
      elapsedMs: this.startedAt ? Date.now() - this.startedAt : 0,
      confidence: 0,
      state: this.state,
    };
  }
  private emit(): void {
    const s = this.snap();
    this.subs.forEach((cb) => cb(s));
  }
}
