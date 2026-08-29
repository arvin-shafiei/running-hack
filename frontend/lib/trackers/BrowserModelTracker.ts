/**
 * BrowserModelTracker — PLACEHOLDER.
 *
 * This is the seam where an in-browser measurement model plugs in for
 * `trackingMode: "browser_model"`. It conforms to the `Tracker` interface so
 * the UI can target it today, but it does NOT measure anything yet: `start()`
 * emits a zero-confidence reading and `stop()` rejects with
 * `TrackerNotImplementedError`. Callers must handle that rejection.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * TODO(browser-model): implement real client-side tracking. Two intended paths:
 *
 *   1. POSE / REP COUNTING (push-ups, planks)
 *      - Acquire the camera via `navigator.mediaDevices.getUserMedia({ video })`.
 *      - Run a pose model (e.g. MediaPipe Pose / TF.js MoveNet, loaded lazily so
 *        it never ships in the main bundle) on frames from a <video> element.
 *      - Derive reps from joint-angle state machines; derive plank duration from
 *        a "held" pose classifier.
 *      - Emit TrackerPartial { value, confidence, elapsedMs } each frame.
 *
 *   2. GEOLOCATION (runs)
 *      - `navigator.geolocation.watchPosition(...)` with high accuracy.
 *      - Integrate haversine distance between fixes into miles; use accuracy +
 *        speed sanity checks to set `confidence`.
 *
 *   In BOTH cases:
 *      - Request permissions on `start()`; surface denials as a typed error.
 *      - Package raw signals into `Evidence` (type "browser_model", payload with
 *        e.g. { reps, modelConfidence }) so `stop()` can hand the caller a
 *        Result AND the caller can open a Verification with the evidence.
 *      - Keep the heavy model dynamically imported and disposed on `stop()`.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import type { Result } from "../types";
import type { Tracker, TrackerConfig, TrackerPartial, TrackerState } from "./index";

export class TrackerNotImplementedError extends Error {
  constructor(message = "browser_model tracking is not implemented yet") {
    super(message);
    this.name = "TrackerNotImplementedError";
  }
}

export class BrowserModelTracker implements Tracker {
  /** Advertise (un)availability so UI can offer a manual fallback. */
  static readonly isAvailable = false;

  private readonly unit: string;
  private state: TrackerState = "idle";
  private startedAt: number | null = null;
  private subscribers = new Set<(p: TrackerPartial) => void>();

  constructor(config: TrackerConfig) {
    this.unit = config.unit;
  }

  start(): void {
    // Placeholder: mark running and emit a zero-confidence reading so the UI
    // can render a "model not available" state instead of crashing.
    this.state = "running";
    this.startedAt = Date.now();
    if (process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line no-console
      console.warn(
        "[BrowserModelTracker] placeholder — no real model wired in yet. " +
          "See lib/trackers/BrowserModelTracker.ts TODO(browser-model).",
      );
    }
    this.emit();
  }

  async stop(): Promise<Result> {
    this.state = "stopped";
    this.emit();
    // A real implementation resolves a measured Result here. The placeholder
    // rejects so no unverified zero is ever submitted by accident.
    throw new TrackerNotImplementedError();
  }

  subscribe(cb: (partial: TrackerPartial) => void): () => void {
    this.subscribers.add(cb);
    cb(this.snapshot());
    return () => {
      this.subscribers.delete(cb);
    };
  }

  private snapshot(): TrackerPartial {
    return {
      value: 0,
      unit: this.unit,
      elapsedMs: this.startedAt ? Date.now() - this.startedAt : 0,
      confidence: 0,
      state: this.state,
    };
  }

  private emit(): void {
    const snap = this.snapshot();
    this.subscribers.forEach((cb) => cb(snap));
  }
}
