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
 * ## Why a rep cannot double-count
 * Three independent guards, all required:
 *  1. **Hysteresis.** Enter and exit thresholds are separated by a dead band, so
 *     an angle hovering on a boundary cannot flip states frame to frame.
 *  2. **Full cycle.** A rep is only banked on a down→up (or open→closed)
 *     transition, and only if the opposite phase was *confirmed* first — a phase
 *     is confirmed after `minPhaseFrames` consecutive frames in it, so a
 *     single-frame landmark glitch can never open a cycle.
 *  3. **Minimum period.** Two reps closer together than `minRepMs` are treated
 *     as one; nobody does a legitimate push-up in 250 ms.
 *
 * Frames the pose logic rejects (torso not horizontal, body out of frame) do not
 * merely get skipped — they *invalidate* the in-flight phase, so you cannot go
 * down, stand up and walk away, come back, and collect a free rep.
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

/**
 * Per-rep form breakdown, surfaced live so the athlete can self-correct and
 * stored in evidence so a reviewer can sanity-check a suspicious claim.
 */
export interface RepSample {
  /** 1-based index of this rep. */
  index: number;
  /** Milliseconds from the start of the descent to the top of the ascent. */
  tempoMs: number;
  /**
   * How deep the rep went, 0..1. Push-up: 1 = elbow fully closed to the target
   * depth. Star jump: 1 = arms fully overhead with feet at full spread.
   */
  depth: number;
  /** Mean landmark confidence across the rep, 0..1. */
  confidence: number;
}

/** Aggregate form quality over the whole set. */
export interface FormReport {
  /** Mean depth across counted reps, 0..1 (null before the first rep). */
  meanDepth: number | null;
  /** Mean tempo in ms across counted reps (null before the first rep). */
  meanTempoMs: number | null;
  /** Deepest rep of the set, 0..1. */
  bestDepth: number | null;
  /** Per-rep detail, oldest first. */
  reps: RepSample[];
}

/** A running rep counter over a landmark stream. */
export interface RepCounter {
  /**
   * Feed one frame (null = no pose detected this frame).
   * @param nowMs monotonic timestamp for the frame; defaults to `Date.now()`.
   *   Passing an explicit clock keeps the counter deterministic in tests.
   */
  update(landmarks: Landmark[] | null, nowMs?: number): void;
  /** Reps counted so far. */
  readonly reps: number;
  /** Mean per-frame confidence over frames that had a usable pose, 0..1. */
  readonly confidence: number;
  /** Human-readable current phase, for live UI. */
  readonly phase: string;
  /** Frames actually consumed (pose present & joints usable). */
  readonly usableFrames: number;
  /**
   * Live progress through the current rep, 0..1 — drives the "bottom position"
   * joint highlight. 1 = at full depth right now.
   */
  readonly depth: number;
  /** True while the athlete is in the confirmed bottom/open position. */
  readonly atBottom: boolean;
  /** Form quality across the set. */
  readonly form: FormReport;
  reset(): void;
}

/** Shared tuning that governs the anti-double-count guards. */
interface CycleOptions {
  /** Consecutive in-phase frames before a phase is trusted. */
  minPhaseFrames?: number;
  /** Reps closer together than this (ms) are collapsed into one. */
  minRepMs?: number;
}

const DEFAULT_MIN_PHASE_FRAMES = 2;
/**
 * Minimum credible rep period, per exercise. These are deliberately different:
 * a push-up under ~350 ms is not a push-up, but a brisk jumping jack genuinely
 * cycles about twice a second, so sharing one constant silently halves a fast
 * star-jump set.
 */
const MIN_REP_MS_PUSHUP = 350;
const MIN_REP_MS_STARJUMP = 220;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/* ------------------------------------------------------------------ push-up -- */

export interface PushupOptions extends CycleOptions {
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
  private readonly minPhaseFrames: number;
  private readonly minRepMs: number;

  private state: "up" | "down" | "unknown" = "unknown";
  /** Consecutive frames spent in the candidate phase (drives confirmation). */
  private phaseFrames = 0;
  /** Set once the "down" phase has been held long enough to be trusted. */
  private downConfirmed = false;
  private descentStartedAt: number | null = null;
  private lastRepAt: number | null = null;
  /** Deepest (smallest) elbow angle seen during the current descent. */
  private minElbowThisRep = 180;

  private _reps = 0;
  private confSum = 0;
  private _usable = 0;
  private _phase = "waiting";
  private _depth = 0;
  private frameConfSum = 0;
  private frameConfCount = 0;
  private _form: RepSample[] = [];

  constructor(opts: PushupOptions = {}) {
    this.downAngle = opts.downAngle ?? 95;
    this.upAngle = opts.upAngle ?? 150;
    this.maxTorsoTilt = opts.maxTorsoTilt ?? 45;
    this.visFloor = opts.visibilityFloor ?? 0.4;
    this.minPhaseFrames = opts.minPhaseFrames ?? DEFAULT_MIN_PHASE_FRAMES;
    this.minRepMs = opts.minRepMs ?? MIN_REP_MS_PUSHUP;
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
  get depth() {
    return this._depth;
  }
  get atBottom() {
    return this.state === "down" && this.downConfirmed;
  }
  get form(): FormReport {
    return summarise(this._form);
  }

  reset() {
    this.state = "unknown";
    this.phaseFrames = 0;
    this.downConfirmed = false;
    this.descentStartedAt = null;
    this.lastRepAt = null;
    this.minElbowThisRep = 180;
    this._reps = 0;
    this.confSum = 0;
    this._usable = 0;
    this._phase = "waiting";
    this._depth = 0;
    this.frameConfSum = 0;
    this.frameConfCount = 0;
    this._form = [];
  }

  /**
   * Drop the in-flight cycle. Called whenever a frame is unusable, so an
   * interrupted descent can never be redeemed as a rep later.
   */
  private invalidateCycle(): void {
    this.downConfirmed = false;
    this.phaseFrames = 0;
    this.descentStartedAt = null;
    this.minElbowThisRep = 180;
    this.frameConfSum = 0;
    this.frameConfCount = 0;
    this._depth = 0;
    if (this.state === "down") this.state = "unknown";
  }

  update(lms: Landmark[] | null, nowMs: number = Date.now()): void {
    if (!lms) {
      this._phase = "no pose";
      this.invalidateCycle();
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
      this.invalidateCycle();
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
    const frameConf = 0.6 * armVis + 0.4 * torsoScore;
    this.confSum += frameConf;
    this._usable += 1;

    if (!torsoOk) {
      this._phase = "torso not horizontal";
      // Standing up mid-set abandons the rep rather than banking it.
      this.invalidateCycle();
      return;
    }

    this.frameConfSum += frameConf;
    this.frameConfCount += 1;

    // Live depth: 0 at the "up" threshold, 1 at the "down" threshold.
    this._depth = clamp01((this.upAngle - elbow) / (this.upAngle - this.downAngle));

    if (elbow <= this.downAngle) {
      // --- bottom of the rep -------------------------------------------------
      if (this.state !== "down") {
        this.state = "down";
        this.phaseFrames = 1;
        this.descentStartedAt = nowMs;
        this.minElbowThisRep = elbow;
      } else {
        this.phaseFrames += 1;
        if (elbow < this.minElbowThisRep) this.minElbowThisRep = elbow;
      }
      // Only a *held* bottom position opens a countable cycle.
      if (this.phaseFrames >= this.minPhaseFrames) this.downConfirmed = true;
      this._phase = "down";
      return;
    }

    if (elbow >= this.upAngle) {
      // --- top of the rep ----------------------------------------------------
      if (this.state === "down") {
        this.phaseFrames = 1;
      } else {
        this.phaseFrames += 1;
      }
      const wasDown = this.state === "down";
      this.state = "up";
      this._phase = "up";

      if (wasDown && this.downConfirmed) {
        const sinceLast = this.lastRepAt == null ? Infinity : nowMs - this.lastRepAt;
        if (sinceLast >= this.minRepMs) {
          this._reps += 1;
          this.lastRepAt = nowMs;
          this._form.push({
            index: this._reps,
            tempoMs:
              this.descentStartedAt == null ? 0 : Math.max(0, nowMs - this.descentStartedAt),
            // Depth relative to the target: reaching downAngle exactly = 1.
            depth: clamp01(
              (this.upAngle - this.minElbowThisRep) / (this.upAngle - this.downAngle),
            ),
            confidence:
              this.frameConfCount > 0 ? this.frameConfSum / this.frameConfCount : 0,
          });
        }
      }
      // Whether or not it counted, the cycle is spent.
      this.downConfirmed = false;
      this.descentStartedAt = null;
      this.minElbowThisRep = 180;
      this.frameConfSum = 0;
      this.frameConfCount = 0;
      return;
    }

    // --- in the dead band between thresholds: hold state, report direction ---
    if (this.state === "down" && elbow < this.minElbowThisRep) {
      this.minElbowThisRep = elbow;
    }
    this._phase = this.state === "down" ? "pushing up" : "lowering";
  }
}

/* ---------------------------------------------------------------- star jump -- */

export interface StarJumpOptions extends CycleOptions {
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
  private readonly minPhaseFrames: number;
  private readonly minRepMs: number;

  private state: "open" | "closed" | "unknown" = "unknown";
  private phaseFrames = 0;
  private openConfirmed = false;
  private openStartedAt: number | null = null;
  private lastRepAt: number | null = null;
  private bestOpenness = 0;

  private _reps = 0;
  private confSum = 0;
  private _usable = 0;
  private _phase = "waiting";
  private _depth = 0;
  private frameConfSum = 0;
  private frameConfCount = 0;
  private _form: RepSample[] = [];

  constructor(opts: StarJumpOptions = {}) {
    this.armMargin = opts.armMargin ?? 0.15;
    this.wideRatio = opts.wideRatio ?? 1.35;
    this.togetherRatio = opts.togetherRatio ?? 0.95;
    this.visFloor = opts.visibilityFloor ?? 0.4;
    this.minPhaseFrames = opts.minPhaseFrames ?? DEFAULT_MIN_PHASE_FRAMES;
    this.minRepMs = opts.minRepMs ?? MIN_REP_MS_STARJUMP;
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
  get depth() {
    return this._depth;
  }
  get atBottom() {
    // "Bottom" for a star jump is the fully-open star — the photogenic moment.
    return this.state === "open" && this.openConfirmed;
  }
  get form(): FormReport {
    return summarise(this._form);
  }

  reset() {
    this.state = "unknown";
    this.phaseFrames = 0;
    this.openConfirmed = false;
    this.openStartedAt = null;
    this.lastRepAt = null;
    this.bestOpenness = 0;
    this._reps = 0;
    this.confSum = 0;
    this._usable = 0;
    this._phase = "waiting";
    this._depth = 0;
    this.frameConfSum = 0;
    this.frameConfCount = 0;
    this._form = [];
  }

  private invalidateCycle(): void {
    this.openConfirmed = false;
    this.phaseFrames = 0;
    this.openStartedAt = null;
    this.bestOpenness = 0;
    this.frameConfSum = 0;
    this.frameConfCount = 0;
    this._depth = 0;
    if (this.state === "open") this.state = "unknown";
  }

  update(lms: Landmark[] | null, nowMs: number = Date.now()): void {
    if (!lms) {
      this._phase = "no pose";
      this.invalidateCycle();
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
      this.invalidateCycle();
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
    this.frameConfSum += vis;
    this.frameConfCount += 1;

    const isOpen = armsUp && feetWide;
    const isClosed = armsDown && feetTogether;

    // Live openness: how far arms are overhead blended with how wide the feet
    // are, each normalised against its own threshold.
    const armLift = clamp01((shoulderY - wristY) / (shoulderWidth || 1));
    const spread = clamp01(ankleSpread / (this.wideRatio * shoulderWidth));
    this._depth = clamp01(0.5 * armLift + 0.5 * spread);
    if (this._depth > this.bestOpenness) this.bestOpenness = this._depth;

    if (isOpen) {
      if (this.state !== "open") {
        this.state = "open";
        this.phaseFrames = 1;
        this.openStartedAt = nowMs;
      } else {
        this.phaseFrames += 1;
      }
      if (this.phaseFrames >= this.minPhaseFrames) this.openConfirmed = true;
      this._phase = "open";
      return;
    }

    if (isClosed) {
      const wasOpen = this.state === "open";
      this.phaseFrames = wasOpen ? 1 : this.phaseFrames + 1;
      this.state = "closed";
      this._phase = "closed";

      if (wasOpen && this.openConfirmed) {
        const sinceLast = this.lastRepAt == null ? Infinity : nowMs - this.lastRepAt;
        if (sinceLast >= this.minRepMs) {
          this._reps += 1;
          this.lastRepAt = nowMs;
          this._form.push({
            index: this._reps,
            tempoMs:
              this.openStartedAt == null ? 0 : Math.max(0, nowMs - this.openStartedAt),
            depth: this.bestOpenness,
            confidence:
              this.frameConfCount > 0 ? this.frameConfSum / this.frameConfCount : 0,
          });
        }
      }
      this.openConfirmed = false;
      this.openStartedAt = null;
      this.bestOpenness = 0;
      this.frameConfSum = 0;
      this.frameConfCount = 0;
      return;
    }

    this._phase = this.state === "open" ? "closing" : "opening";
  }
}

/* ------------------------------------------------------------------ shared -- */

function summarise(reps: RepSample[]): FormReport {
  if (reps.length === 0) {
    return { meanDepth: null, meanTempoMs: null, bestDepth: null, reps: [] };
  }
  let depthSum = 0;
  let tempoSum = 0;
  let best = 0;
  for (const r of reps) {
    depthSum += r.depth;
    tempoSum += r.tempoMs;
    if (r.depth > best) best = r.depth;
  }
  return {
    meanDepth: depthSum / reps.length,
    meanTempoMs: tempoSum / reps.length,
    bestDepth: best,
    reps,
  };
}

/** Build the right counter for a pose exercise. */
export function createRepCounter(exercise: ExercisePose): RepCounter {
  return exercise === "pushup" ? new PushupCounter() : new StarJumpCounter();
}
