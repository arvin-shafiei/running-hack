/**
 * RunTracker — client-side run distance/pace from the browser's Geolocation
 * API. Accumulates haversine distance between fixes and derives live pace.
 *
 * `simulate: true` replays a hard-coded coordinate track (`SIMULATED_RUN_TRACK`)
 * at ~1 Hz so the whole flow is testable in dev without a real GPS signal.
 *
 * Backs `trackingMode: "browser_model"` for `exercise: "run"`.
 */

import type { Evidence, Result } from "../types";
import type {
  Tracker,
  TrackerConfig,
  TrackerPartial,
  TrackerState,
} from "./index";
import {
  SIMULATED_RUN_TRACK,
  haversineMeters,
  metersTo,
  pace,
  type GeoPoint,
} from "./geo";

/** Reject fixes worse than this (metres) — noisy GPS spikes. */
const MAX_ACCURACY_M = 40;
/** Reject implausible jumps between fixes (m/s) — teleport/glitch guard. */
const MAX_SPEED_MPS = 12;

export class RunTracker implements Tracker {
  static readonly isAvailable =
    typeof navigator !== "undefined" && "geolocation" in navigator;

  private readonly unit: string;
  private readonly distanceUnit: "miles" | "km";
  private readonly simulate: boolean;
  private readonly track: GeoPoint[];
  private readonly onStatus?: TrackerConfig["onStatus"];
  private readonly onError?: TrackerConfig["onError"];

  private state: TrackerState = "idle";
  private startedAt: number | null = null;
  private stoppedAtMs = 0;
  private meters = 0;
  private sampleCount = 0;
  private accSum = 0;
  private last: GeoPoint | null = null;
  private watchId: number | null = null;
  private simTimer: ReturnType<typeof setInterval> | null = null;
  private simIndex = 0;
  private subscribers = new Set<(p: TrackerPartial) => void>();

  constructor(config: TrackerConfig) {
    this.unit = config.unit || "miles";
    this.distanceUnit = config.distanceUnit ?? "miles";
    this.simulate = Boolean(config.simulate);
    this.track = config.simulateTrack ?? SIMULATED_RUN_TRACK;
    this.onStatus = config.onStatus;
    this.onError = config.onError;
  }

  start(): void {
    if (this.state === "running") return;
    this.state = "running";
    this.startedAt = Date.now();
    this.meters = 0;
    this.sampleCount = 0;
    this.accSum = 0;
    this.last = null;
    this.simIndex = 0;
    this.emit();

    if (this.simulate) {
      this.onStatus?.("running");
      this.simTimer = setInterval(() => this.tickSimulated(), 900);
      return;
    }

    if (!RunTracker.isAvailable) {
      const err = new Error("Geolocation is not available in this browser.");
      this.onStatus?.("error", err.message);
      this.onError?.(err);
      return;
    }

    this.onStatus?.("requesting-permission");
    this.watchId = navigator.geolocation.watchPosition(
      (pos) => {
        this.onStatus?.("running");
        this.ingest({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          t: pos.timestamp,
        });
      },
      (err) => {
        const e = new Error(err.message || "Location permission denied.");
        this.onStatus?.("error", e.message);
        this.onError?.(e);
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 },
    );
  }

  private tickSimulated(): void {
    if (this.simIndex >= this.track.length) {
      // loop the track so a run can be arbitrarily long
      this.simIndex = 0;
      this.last = this.track[this.track.length - 1] ?? null;
    }
    const p = this.track[this.simIndex++];
    // small jitter so it behaves like a real (imperfect) fix
    this.ingest({
      lat: p.lat + (Math.random() - 0.5) * 1e-5,
      lng: p.lng + (Math.random() - 0.5) * 1e-5,
      accuracy: 6 + Math.random() * 4,
      t: Date.now(),
    });
  }

  private ingest(fix: GeoPoint): void {
    if (this.state !== "running") return;
    if ((fix.accuracy ?? 0) > MAX_ACCURACY_M) return; // too noisy to trust

    this.sampleCount += 1;
    this.accSum += fix.accuracy ?? MAX_ACCURACY_M;

    if (this.last) {
      const d = haversineMeters(this.last, fix);
      const dtSec = Math.max(0.001, ((fix.t ?? 0) - (this.last.t ?? 0)) / 1000);
      const speed = d / dtSec;
      // Ignore teleports and sub-metre GPS shimmer while standing still.
      if (speed <= MAX_SPEED_MPS && d >= 0.5) {
        this.meters += d;
      }
    }
    this.last = fix;
    this.emit();
  }

  private get confidence(): number {
    if (this.sampleCount === 0) return 0;
    const avgAcc = this.accSum / this.sampleCount;
    // 5 m accuracy → ~0.9; 40 m → ~0.0
    return Math.max(0, Math.min(1, 1 - (avgAcc - 5) / 35));
  }

  async stop(): Promise<Result> {
    this.state = "stopped";
    this.stoppedAtMs = this.startedAt ? Date.now() - this.startedAt : 0;
    if (this.watchId != null) navigator.geolocation.clearWatch(this.watchId);
    if (this.simTimer != null) clearInterval(this.simTimer);
    this.watchId = null;
    this.simTimer = null;
    this.onStatus?.("stopped");
    this.emit();
    return {
      value: Number(metersTo(this.meters, this.distanceUnit).toFixed(3)),
      unit: this.unit,
      submittedAt: new Date().toISOString(),
      verified: false,
    };
  }

  getEvidence(): Evidence {
    return {
      type: "browser_model",
      payload: {
        exercise: "run",
        distance: Number(metersTo(this.meters, this.distanceUnit).toFixed(3)),
        distanceUnit: this.distanceUnit,
        distanceMeters: Math.round(this.meters),
        confidence: Number(this.confidence.toFixed(3)),
        sampleCount: this.sampleCount,
        durationMs: this.stoppedAtMs,
        simulated: this.simulate,
        source: this.simulate ? "simulated-track" : "navigator.geolocation",
      },
    };
  }

  subscribe(cb: (partial: TrackerPartial) => void): () => void {
    this.subscribers.add(cb);
    cb(this.snapshot());
    return () => {
      this.subscribers.delete(cb);
    };
  }

  /** Live pace (min per unit) for the UI; null until enough distance. */
  currentPace(): number | null {
    return pace(this.meters, this.startedAt ? Date.now() - this.startedAt : 0, this.distanceUnit);
  }

  private snapshot(): TrackerPartial {
    return {
      value: Number(metersTo(this.meters, this.distanceUnit).toFixed(3)),
      unit: this.unit,
      elapsedMs: this.startedAt ? Date.now() - this.startedAt : 0,
      confidence: this.confidence,
      state: this.state,
    };
  }

  private emit(): void {
    const snap = this.snapshot();
    this.subscribers.forEach((cb) => cb(snap));
  }
}
