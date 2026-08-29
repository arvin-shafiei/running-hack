/**
 * HonorTracker — the working, manual-entry tracker.
 *
 * There is no automatic measurement: the user reports their own number (honor
 * system / manual entry), and this tracker times the attempt and streams the
 * current value to subscribers. It backs both `trackingMode: "honor"` and
 * `"manual"`.
 *
 * Usage:
 *   const t = new HonorTracker({ unit: "reps" });
 *   const off = t.subscribe(p => render(p));
 *   t.start();
 *   t.report(42);          // as the user types / counts
 *   const result = await t.stop();
 */

import type { Result } from "../types";
import type { Tracker, TrackerConfig, TrackerPartial, TrackerState } from "./index";

export class HonorTracker implements Tracker {
  private readonly unit: string;
  private state: TrackerState = "idle";
  private value = 0;
  private startedAt: number | null = null;
  private subscribers = new Set<(p: TrackerPartial) => void>();

  constructor(config: TrackerConfig) {
    this.unit = config.unit;
  }

  start(): void {
    if (this.state === "running") return;
    this.state = "running";
    this.startedAt = Date.now();
    this.value = 0;
    this.emit();
  }

  /** Set the current self-reported value; notifies subscribers. */
  report(value: number): void {
    this.value = Number.isFinite(value) ? value : 0;
    this.emit();
  }

  async stop(): Promise<Result> {
    this.state = "stopped";
    const result: Result = {
      value: this.value,
      unit: this.unit,
      submittedAt: new Date().toISOString(),
      verified: false,
    };
    this.emit();
    return result;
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
      value: this.value,
      unit: this.unit,
      elapsedMs: this.startedAt ? Date.now() - this.startedAt : 0,
      state: this.state,
    };
  }

  private emit(): void {
    const snap = this.snapshot();
    this.subscribers.forEach((cb) => cb(snap));
  }
}
