/**
 * Joint-angle state machines that turn a stream of pose landmarks into a rep
 * count. Pure and frame-by-frame: feed each detected frame to `update()`, read
 * `.reps` live. No DOM, no model — unit-testable with synthetic landmark traces.
 *
 * Heuristics (per Wave 2 §C):
 *  - Push-up: elbow angle (shoulder–elbow–wrist). "down" < ~95°, "up" > ~150°;
 *    a rep is counted on the down→up transition, and only while the torso is
 *    roughly horizontal (rejects standing / fidget noise).
 *  - Star jump (jumping jack): "open" = wrists above shoulders AND ankles wide;
 *    "closed" = wrists below shoulders AND ankles together; a rep is counted on
 *    each open→closed cycle.
 *
 * Both use hysteresis (separate enter/exit thresholds) so jitter near a
 * threshold can't double-count.
 */

import {
  LM,
  angleDeg,
  avgVisibility,
  dist,
  mid,
  torsoTiltDeg,
  type Landmark,
} from "./geometry";

export type ExercisePose = "pushup" | "starjump";

/** A running rep counter over a landmark stream. */
export interface RepCounter {
  /** Feed one frame (null = no pose detected this frame). */
  update(landmarks: Landmark[] | null): void;
  /** Reps counted so far. */
  readonly reps: number;
  /** Mean per-frame confidence over frames that had a usable pose, 0..1. */
  readonly confidence: number;
  /** Human-readable current phase, for live UI. */
  readonly phase: string;
  /** Frames actually consumed (pose present & joints usable). */
  readonly usableFrames: number;
  reset(): void;
}

/* ------------------------------------------------------------------ push-up -- */

export interface PushupOptions {
  downAngle?: number; // elbow angle at/below which we're "down"
  upAngle?: number; // elbow angle at/above which we're "up"
  maxTorsoTilt?: number; // degrees from horizontal still accepted as a push-up
  visibilityFloor?: number;
}

export class PushupCounter implements RepCounter {
  private readonly downAngle: number;
  private readonly upAngle: number;
  private readonly maxTorsoTilt: number;
  private readonly visFloor: number;

  private state: "up" | "down" | "unknown" = "unknown";
  private _reps = 0;
  private confSum = 0;
  private _usable = 0;
  private _phase = "waiting";

  constructor(opts: PushupOptions = {}) {
    this.downAngle = opts.downAngle ?? 95;
    this.upAngle = opts.upAngle ?? 150;
    this.maxTorsoTilt = opts.maxTorsoTilt ?? 45;
    this.visFloor = opts.visibilityFloor ?? 0.4;
  }

  get reps() {
    return this._reps;
  }
  get confidence() {
    return this._usable > 0 ? this.confSum / this._usable : 0;
  }
  get phase() {
    return this._phase;
  }
  get usableFrames() {
    return this._usable;
  }

  reset() {
    this.state = "unknown";
    this._reps = 0;
    this.confSum = 0;
    this._usable = 0;
    this._phase = "waiting";
  }

  update(lms: Landmark[] | null): void {
    if (!lms) {
      this._phase = "no pose";
      return;
    }

    // Pick the arm the model is more sure about (side-on views usually only see
    // one arm clearly).
    const left = avgVisibility(lms, [LM.leftShoulder, LM.leftElbow, LM.leftWrist]);
    const right = avgVisibility(lms, [LM.rightShoulder, LM.rightElbow, LM.rightWrist]);
    const useLeft = left >= right;
    const armVis = Math.max(left, right);
    if (armVis < this.visFloor) {
      this._phase = "arm not visible";
      return;
    }

    const s = lms[useLeft ? LM.leftShoulder : LM.rightShoulder];
    const e = lms[useLeft ? LM.leftElbow : LM.rightElbow];
    const w = lms[useLeft ? LM.leftWrist : LM.rightWrist];
    const elbow = angleDeg(s, e, w);

    // Torso orientation from whichever shoulder/hip pair is visible.
    const shoulderMid = mid(lms[LM.leftShoulder], lms[LM.rightShoulder]);
    const hipMid = mid(lms[LM.leftHip], lms[LM.rightHip]);
    const tilt = torsoTiltDeg(shoulderMid, hipMid);
    const torsoOk = tilt <= this.maxTorsoTilt;

    // Confidence blends arm visibility with how horizontal the torso is.
    const torsoScore = Math.max(0, 1 - tilt / 90);
    this.confSum += 0.6 * armVis + 0.4 * torsoScore;
    this._usable += 1;

    if (!torsoOk) {
      this._phase = "torso not horizontal";
      return; // don't advance the state machine on non-plank frames
    }

    if (elbow >= this.upAngle) {
      if (this.state === "down") {
        this._reps += 1; // completed a down→up rep
      }
      this.state = "up";
      this._phase = "up";
    } else if (elbow <= this.downAngle) {
      this.state = "down";
      this._phase = "down";
    } else {
      this._phase = this.state === "down" ? "pushing up" : "lowering";
    }
  }
}

/* ---------------------------------------------------------------- star jump -- */

export interface StarJumpOptions {
  /** wrist must clear the shoulder line by this fraction of shoulder-width. */
  armMargin?: number;
  /** ankle spread (÷ shoulder-width) above which feet count as "wide". */
  wideRatio?: number;
  /** ankle spread (÷ shoulder-width) below which feet count as "together". */
  togetherRatio?: number;
  visibilityFloor?: number;
}

export class StarJumpCounter implements RepCounter {
  private readonly armMargin: number;
  private readonly wideRatio: number;
  private readonly togetherRatio: number;
  private readonly visFloor: number;

  private state: "open" | "closed" | "unknown" = "unknown";
  private _reps = 0;
  private confSum = 0;
  private _usable = 0;
  private _phase = "waiting";

  constructor(opts: StarJumpOptions = {}) {
    this.armMargin = opts.armMargin ?? 0.15;
    this.wideRatio = opts.wideRatio ?? 1.35;
    this.togetherRatio = opts.togetherRatio ?? 0.95;
    this.visFloor = opts.visibilityFloor ?? 0.4;
  }

  get reps() {
    return this._reps;
  }
  get confidence() {
    return this._usable > 0 ? this.confSum / this._usable : 0;
  }
  get phase() {
    return this._phase;
  }
  get usableFrames() {
    return this._usable;
  }

  reset() {
    this.state = "unknown";
    this._reps = 0;
    this.confSum = 0;
    this._usable = 0;
    this._phase = "waiting";
  }

  update(lms: Landmark[] | null): void {
    if (!lms) {
      this._phase = "no pose";
      return;
    }

    const idxs = [
      LM.leftShoulder,
      LM.rightShoulder,
      LM.leftWrist,
      LM.rightWrist,
      LM.leftAnkle,
      LM.rightAnkle,
    ];
    const vis = avgVisibility(lms, idxs);
    if (vis < this.visFloor) {
      this._phase = "body not fully visible";
      return;
    }

    const ls = lms[LM.leftShoulder];
    const rs = lms[LM.rightShoulder];
    const lw = lms[LM.leftWrist];
    const rw = lms[LM.rightWrist];
    const la = lms[LM.leftAnkle];
    const ra = lms[LM.rightAnkle];

    const shoulderWidth = Math.max(1e-4, dist(ls, rs));
    const shoulderY = (ls.y + rs.y) / 2;
    const wristY = (lw.y + rw.y) / 2;
    const ankleSpread = Math.abs(la.x - ra.x);

    // y grows downward → wrists ABOVE shoulders means wristY < shoulderY.
    const margin = this.armMargin * shoulderWidth;
    const armsUp = wristY < shoulderY - margin;
    const armsDown = wristY > shoulderY + margin;
    const feetWide = ankleSpread > this.wideRatio * shoulderWidth;
    const feetTogether = ankleSpread < this.togetherRatio * shoulderWidth;

    this.confSum += vis;
    this._usable += 1;

    const isOpen = armsUp && feetWide;
    const isClosed = armsDown && feetTogether;

    if (isOpen) {
      this.state = "open";
      this._phase = "open";
    } else if (isClosed) {
      if (this.state === "open") {
        this._reps += 1; // completed an open→closed cycle
      }
      this.state = "closed";
      this._phase = "closed";
    } else {
      this._phase = this.state === "open" ? "closing" : "opening";
    }
  }
}

/** Build the right counter for a pose exercise. */
export function createRepCounter(exercise: ExercisePose): RepCounter {
  return exercise === "pushup" ? new PushupCounter() : new StarJumpCounter();
}
