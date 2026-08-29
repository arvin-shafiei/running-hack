/**
 * RunTracker — client-side run distance/pace from the browser's Geolocation
 * API. Accumulates haversine distance between fixes and derives live pace.
 *
 * `simulate: true` replays a hard-coded coordinate track (`SIMULATED_RUN_TRACK`)
 * at ~1 Hz so the whole flow is testable in dev without a real GPS signal.
 *
 * Backs `trackingMode: "browser_model"` for `exercise: "run"`.
 *
 * ## Honesty rule
 * A 50-metre fix cannot produce a trustworthy pace, so this tracker never
 * pretends otherwise: fixes worse than `MAX_ACCURACY_M` are dropped entirely,
 * pace is withheld until enough *good* fixes have accumulated, and the current
 * signal grade is published to the UI so it can say "acquiring" rather than
 * render a confident-looking number built on noise.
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
  advanceAlongTrack,
  haversineMeters,
  metersTo,
  pace,
  type GeoPoint,
} from "./geo";

/** Reject fixes worse than this (metres) — noisy GPS spikes. */
const MAX_ACCURACY_M = 40;
/** Reject implausible jumps between fixes (m/s) — teleport/glitch guard. */
const MAX_SPEED_MPS = 12;
/** At or below this accuracy (m) the signal is genuinely good. */
const GOOD_ACCURACY_M = 12;
/** Good fixes required before we're willing to show a pace at all. */
const MIN_FIXES_FOR_PACE = 4;
/** No fix for this long (ms) means the signal has dropped out. */
const SIGNAL_TIMEOUT_MS = 12_000;

/** How often the simulated run emits a fix (ms) — mimics a ~1 Hz GPS stream. */
const SIM_TICK_MS = 1000;
/**
 * Pace the simulated runner holds, in minutes per mile. 8:00/mi is a credible
 * club-runner effort: fast enough that the demo covers ground while someone is
 * watching, slow enough that nobody squints at the number.
 */
const SIM_PACE_MIN_PER_MILE = 8;
/** Derived: the simulated runner's ground speed at 1x, in m/s. */
const SIM_BASE_MPS = 1609.344 / (SIM_PACE_MIN_PER_MILE * 60);
/** Derived: metres covered per simulated tick at 1x. */
const SIM_METERS_PER_TICK = SIM_BASE_MPS * (SIM_TICK_MS / 1000);
/**
 * Hard ceiling on the speed multiplier.
 *
 * Above this the per-tick stride implies a ground speed past `MAX_SPEED_MPS`
 * and `ingest` discards every fix as a teleport — which is precisely the bug
 * that used to pin the simulated run at 0.00 miles. Derived from the guard (with
 * a safety margin for jitter) so the two can never drift apart.
 */
const SIM_MAX_SPEED_MULTIPLIER = Math.floor((MAX_SPEED_MPS * 0.9) / SIM_BASE_MPS);

/** How much the current GPS signal can be trusted. */
export type GeoQuality =
  | "acquiring"
  | "good"
  | "weak"
  | "lost"
  | "denied"
  | "unavailable"
  /** Replayed track, not a real fix. Always surfaced as such in the UI. */
  | "simulated";

/** Live GPS detail published alongside the standard partial. */
export interface GeoLiveDetail {
  quality: GeoQuality;
  /** Accuracy of the most recent accepted fix, in metres (null before any). */
  accuracyM: number | null;
  /** Accepted fixes so far. */
  fixCount: number;
  /** Fixes rejected for being too inaccurate. */
  rejectedCount: number;
  /**
   * Pace in min/unit, or null when we don't trust it yet. The UI must render
   * null as "—", never as a number.
   */
  paceMinPerUnit: number | null;
  /**
   * True when these numbers come from the built-in replay rather than a real
   * satellite fix. The UI MUST surface this — a simulated distance must never
   * be mistakable for a recorded one.
   */
  simulated: boolean;
  /** Replay speed multiplier in simulate mode (1 = real time); 0 when live. */
  simulateSpeed: number;
}

export class RunTracker implements Tracker {
  static readonly isAvailable =
    typeof navigator !== "undefined" && "geolocation" in navigator;

  private readonly unit: string;
  private readonly distanceUnit: "miles" | "km";
  private readonly simulate: boolean;
  private readonly simulateSpeed: number;
  private readonly track: GeoPoint[];
  private readonly onStatus?: TrackerConfig["onStatus"];
  private readonly onError?: TrackerConfig["onError"];
  private readonly onDetail?: (d: GeoLiveDetail) => void;

  private state: TrackerState = "idle";
  private startedAt: number | null = null;
  private stoppedAtMs = 0;
  private meters = 0;
  private sampleCount = 0;
  private rejectedCount = 0;
  private accSum = 0;
  private lastAccuracy: number | null = null;
  private lastFixAt: number | null = null;
  private last: GeoPoint | null = null;
  private watchId: number | null = null;
  private simTimer: ReturnType<typeof setInterval> | null = null;
  /** Position along the simulated polyline: which segment, and how far into it. */
  private simSegIndex = 0;
  private simSegOffsetM = 0;
  /** Wall-clock the simulated runner last emitted a fix. */
  private simLastAt = 0;
  private fatal: GeoQuality | null = null;
  private subscribers = new Set<(p: TrackerPartial) => void>();

  constructor(config: TrackerConfig) {
    this.unit = config.unit || "miles";
    this.distanceUnit = config.distanceUnit ?? "miles";
    this.simulate = Boolean(config.simulate);
    this.simulateSpeed = Math.min(
      SIM_MAX_SPEED_MULTIPLIER,
      Math.max(1, config.simulateSpeed ?? 1),
    );
    this.track = config.simulateTrack ?? SIMULATED_RUN_TRACK;
    this.onStatus = config.onStatus;
    this.onError = config.onError;
    this.onDetail = config.onGeoDetail;
  }

  start(): void {
    if (this.state === "running") return;
    this.state = "running";
    this.startedAt = Date.now();
    this.meters = 0;
    this.sampleCount = 0;
    this.rejectedCount = 0;
    this.accSum = 0;
    this.lastAccuracy = null;
    this.lastFixAt = null;
    this.last = null;
    this.simSegIndex = 0;
    this.simSegOffsetM = 0;
    this.simLastAt = 0;
    this.fatal = null;
    this.emit();

    if (this.simulate) {
      this.onStatus?.("running");
      // Seed the starting point so the first real tick measures a stride from
      // the start line rather than from nothing.
      const start = this.track[0];
      if (start) {
        this.simLastAt = Date.now();
        this.ingest({ lat: start.lat, lng: start.lng, accuracy: 5, t: this.simLastAt });
      }
      this.simTimer = setInterval(() => this.tickSimulated(), SIM_TICK_MS);
      return;
    }

    if (!RunTracker.isAvailable) {
      this.fatal = "unavailable";
      const err = new Error(
        "This browser can't provide your location. Use “Simulate a run” to try the flow, or record the distance manually.",
      );
      this.onStatus?.("error", err.message);
      this.onError?.(err);
      this.emit();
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
        // Map the raw PositionError onto something a runner can act on.
        this.fatal =
          err.code === err.PERMISSION_DENIED ? "denied" : "unavailable";
        const message =
          err.code === err.PERMISSION_DENIED
            ? "Location permission was denied. Enable location for this site in your browser settings, then start again."
            : err.code === err.TIMEOUT
              ? "Couldn't get a GPS fix in time. Move somewhere with a clearer view of the sky and try again."
              : "Your location is unavailable right now. Try again outdoors, or use “Simulate a run”.";
        const e = new Error(message);
        this.onStatus?.("error", message);
        this.onError?.(e);
        this.emit();
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 },
    );
  }

  /**
   * Emit one simulated fix. Advances along the route by however far a runner at
   * `SIM_PACE_MIN_PER_MILE` would have travelled in the real elapsed time — not
   * by one waypoint per tick. The waypoints sit ~29 m apart, so stepping one per
   * tick would imply ~70 mph and every segment would be (rightly) thrown out by
   * the `MAX_SPEED_MPS` teleport guard, leaving the distance pinned at zero.
   *
   * Using measured elapsed time rather than a fixed step also keeps distance and
   * pace consistent when a background tab throttles the interval.
   */
  private tickSimulated(): void {
    const now = Date.now();
    const dtMs = this.simLastAt > 0 ? now - this.simLastAt : SIM_TICK_MS;
    this.simLastAt = now;
    // Cap the catch-up so returning to a long-backgrounded tab doesn't teleport.
    const advanceM =
      SIM_METERS_PER_TICK *
      this.simulateSpeed *
      Math.min(5, Math.max(0, dtMs) / SIM_TICK_MS);

    const next = advanceAlongTrack(
      this.track,
      this.simSegIndex,
      this.simSegOffsetM,
      advanceM,
    );
    this.simSegIndex = next.segIndex;
    this.simSegOffsetM = next.segOffsetM;

    // Jitter within ~1 m so it behaves like a real (imperfect) fix without
    // pushing the apparent speed past the teleport guard.
    this.ingest({
      lat: next.point.lat + (Math.random() - 0.5) * 6e-6,
      lng: next.point.lng + (Math.random() - 0.5) * 6e-6,
      accuracy: 6 + Math.random() * 4,
      t: now,
    });
  }

  private ingest(fix: GeoPoint): void {
    if (this.state !== "running") return;
    if ((fix.accuracy ?? 0) > MAX_ACCURACY_M) {
      // Too noisy to trust — count it so the UI can explain the silence.
      this.rejectedCount += 1;
      this.emit();
      return;
    }

    this.sampleCount += 1;
    this.accSum += fix.accuracy ?? MAX_ACCURACY_M;
    this.lastAccuracy = fix.accuracy ?? null;
    this.lastFixAt = Date.now();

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

  /** Current signal grade — drives the UI's honesty about pace. */
  private get quality(): GeoQuality {
    if (this.fatal) return this.fatal;
    // A replay has no satellite to acquire or lose. Reporting "good signal"
    // here would dress the simulation up as a real lock, so it gets its own
    // grade and the UI labels it as a simulation.
    if (this.simulate) {
      return this.sampleCount < MIN_FIXES_FOR_PACE ? "acquiring" : "simulated";
    }
    if (this.sampleCount === 0) return "acquiring";
    if (this.lastFixAt != null && Date.now() - this.lastFixAt > SIGNAL_TIMEOUT_MS) {
      return "lost";
    }
    if (this.sampleCount < MIN_FIXES_FOR_PACE) return "acquiring";
    return (this.lastAccuracy ?? MAX_ACCURACY_M) <= GOOD_ACCURACY_M
      ? "good"
      : "weak";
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
        rejectedFixes: this.rejectedCount,
        meanAccuracyM:
          this.sampleCount > 0
            ? Number((this.accSum / this.sampleCount).toFixed(1))
            : null,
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

  /**
   * Live pace (min per unit) for the UI, or null when it would be a lie —
   * before enough good fixes, or once the signal has dropped out.
   */
  currentPace(): number | null {
    const q = this.quality;
    if (q === "acquiring" || q === "lost" || q === "denied" || q === "unavailable") {
      return null;
    }
    return pace(
      this.meters,
      this.startedAt ? Date.now() - this.startedAt : 0,
      this.distanceUnit,
    );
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
    this.onDetail?.({
      quality: this.quality,
      accuracyM: this.lastAccuracy,
      fixCount: this.sampleCount,
      rejectedCount: this.rejectedCount,
      paceMinPerUnit: this.currentPace(),
      simulated: this.simulate,
      simulateSpeed: this.simulate ? this.simulateSpeed : 0,
    });
  }
}
