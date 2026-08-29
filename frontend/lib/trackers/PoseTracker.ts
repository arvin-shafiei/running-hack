/**
 * PoseTracker — client-side rep counting from a video stream via MediaPipe
 * `PoseLandmarker` (WASM). Runs entirely in the browser: the heavy model is
 * dynamically imported on `start()` (never in the main bundle), pose landmarks
 * are fed to a joint-angle rep counter, and the live skeleton is drawn onto an
 * overlay canvas.
 *
 * Backs `trackingMode: "browser_model"` for `exercise: "pushup" | "starjump"`.
 * The frame source (`video`) and overlay (`overlayCanvas`) are supplied through
 * `TrackerConfig` by the owning UI (see `components/tracker/PoseStudio.tsx`).
 *
 * The skeleton is drawn by hand rather than via MediaPipe's `DrawingUtils` so
 * the overlay can render at device-pixel density, mirror to match a selfie-view
 * video, and brighten the working joints at the bottom of a rep.
 */

import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import type { Evidence, Result } from "../types";
import type {
  Tracker,
  TrackerConfig,
  TrackerPartial,
  TrackerState,
} from "./index";
import {
  createRepCounter,
  type FormReport,
  type RepCounter,
  type ExercisePose,
} from "./pose/repCounters";
import { LM, type Landmark } from "./pose/geometry";

/** Pinned to the installed `@mediapipe/tasks-vision` version (see package.json). */
const DEFAULT_WASM_BASE =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm";
/** Official MediaPipe model CDN — pose landmarker (lite, float16). */
const DEFAULT_MODEL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

/** Brand palette, mirrored from the design tokens (canvas can't read CSS vars). */
const LIME = "#c6f24e";
const LIME_DIM = "rgba(198, 242, 78, 0.55)";
const INK = "#0b0f12";

/** Consecutive pose-less frames before we tell the user we've lost them. */
const LOST_POSE_FRAMES = 24;
/** Landmark visibility below which the frame is "too dark / person unclear". */
const LOW_LIGHT_VIS = 0.35;
/** Consecutive low-visibility frames before flagging poor conditions. */
const LOW_LIGHT_FRAMES = 45;

/**
 * A live quality signal for the UI. `ok` means we're seeing a usable person;
 * anything else is a specific, actionable problem.
 */
export type PoseQuality = "ok" | "no-person" | "low-visibility" | "stalled";

/** Extra live detail a pose tracker pushes alongside the standard partial. */
export interface PoseLiveDetail {
  /** Rep-cycle progress 0..1 — 1 = at full depth right now. */
  depth: number;
  /** True while held at the confirmed bottom/open position. */
  atBottom: boolean;
  /** Human-readable coaching phase, e.g. "lowering". */
  phase: string;
  quality: PoseQuality;
  form: FormReport;
}

/** Bones drawn for the skeleton, as landmark index pairs. */
const SKELETON: ReadonlyArray<readonly [number, number]> = [
  [LM.leftShoulder, LM.rightShoulder],
  [LM.leftShoulder, LM.leftElbow],
  [LM.leftElbow, LM.leftWrist],
  [LM.rightShoulder, LM.rightElbow],
  [LM.rightElbow, LM.rightWrist],
  [LM.leftShoulder, LM.leftHip],
  [LM.rightShoulder, LM.rightHip],
  [LM.leftHip, LM.rightHip],
  [LM.leftHip, LM.leftKnee],
  [LM.leftKnee, LM.leftAnkle],
  [LM.rightHip, LM.rightKnee],
  [LM.rightKnee, LM.rightAnkle],
];

/** Joints emphasised per exercise — these brighten at the bottom of a rep. */
const KEY_JOINTS: Record<ExercisePose, readonly number[]> = {
  pushup: [LM.leftElbow, LM.rightElbow, LM.leftShoulder, LM.rightShoulder],
  starjump: [LM.leftWrist, LM.rightWrist, LM.leftAnkle, LM.rightAnkle],
};

export class PoseTracker implements Tracker {
  static readonly isAvailable =
    typeof window !== "undefined" && typeof navigator !== "undefined";

  private readonly unit: string;
  private readonly exercise: ExercisePose;
  private readonly video?: HTMLVideoElement;
  private readonly canvas?: HTMLCanvasElement;
  private readonly modelPath: string;
  private readonly wasmBase: string;
  private readonly mirror: boolean;
  private readonly reducedMotion: boolean;
  private readonly onStatus?: TrackerConfig["onStatus"];
  private readonly onError?: TrackerConfig["onError"];
  private readonly onRep?: (rep: number) => void;
  private readonly onDetail?: (detail: PoseLiveDetail) => void;

  private state: TrackerState = "idle";
  private startedAt: number | null = null;
  private stoppedAtMs = 0;
  private sampleCount = 0;
  private rafId: number | null = null;
  private lastVideoTime = -1;
  private landmarker: PoseLandmarker | null = null;
  private loadError: Error | null = null;
  private counter: RepCounter;
  private subscribers = new Set<(p: TrackerPartial) => void>();

  /** Frames in a row with no pose at all. */
  private missStreak = 0;
  /** Frames in a row where the person is present but barely visible. */
  private dimStreak = 0;
  private quality: PoseQuality = "ok";
  private lastRepCount = 0;
  /** Wall-clock of the last processed frame — detects a stalled rAF loop. */
  private lastFrameAt = 0;
  /** Rep index that triggered the current flash, and when. */
  private flashAt = 0;

  constructor(config: TrackerConfig) {
    this.unit = config.unit || "reps";
    this.exercise = config.exercise === "starjump" ? "starjump" : "pushup";
    this.video = config.video;
    this.canvas = config.overlayCanvas;
    this.modelPath = config.modelAssetPath ?? DEFAULT_MODEL;
    this.wasmBase = config.wasmBasePath ?? DEFAULT_WASM_BASE;
    this.mirror = config.mirror ?? false;
    this.reducedMotion = config.reducedMotion ?? false;
    this.onStatus = config.onStatus;
    this.onError = config.onError;
    this.onRep = config.onRep;
    this.onDetail = config.onPoseDetail;
    this.counter = createRepCounter(this.exercise);
  }

  start(): void {
    if (this.state === "running") return;
    this.state = "running";
    this.startedAt = Date.now();
    this.sampleCount = 0;
    this.lastVideoTime = -1;
    this.loadError = null;
    this.missStreak = 0;
    this.dimStreak = 0;
    this.quality = "ok";
    this.lastRepCount = 0;
    this.lastFrameAt = Date.now();
    this.counter.reset();
    this.emit();
    void this.init();
  }

  private async init(): Promise<void> {
    try {
      this.onStatus?.("loading-model");
      const vision = await import("@mediapipe/tasks-vision");
      const fileset = await vision.FilesetResolver.forVisionTasks(this.wasmBase);
      this.landmarker = await vision.PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: this.modelPath, delegate: "GPU" },
        runningMode: "VIDEO",
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      if (this.state !== "running") {
        // stopped while loading
        this.landmarker.close();
        this.landmarker = null;
        return;
      }
      this.onStatus?.("running");
      this.loop();
    } catch (err) {
      const raw = err instanceof Error ? err : new Error(String(err));
      // The bare WASM/network error is meaningless to an athlete — say what
      // failed and what they can do instead.
      this.loadError = new Error(
        `The pose model couldn't be downloaded (${raw.message}). Check your connection and retry, or switch to manual entry.`,
      );
      this.onStatus?.("error", this.loadError.message);
      this.onError?.(this.loadError);
      this.emit();
    }
  }

  private loop = (): void => {
    if (this.state !== "running" || !this.landmarker || !this.video) return;
    const v = this.video;
    if (v.readyState >= 2 && v.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = v.currentTime;
      this.lastFrameAt = Date.now();
      try {
        const res = this.landmarker.detectForVideo(v, performance.now());
        const lms = (res.landmarks?.[0] as Landmark[] | undefined) ?? null;
        this.counter.update(lms ?? null, Date.now());
        if (lms) this.sampleCount += 1;
        this.assessQuality(lms);
        this.detectRep();
        this.draw(lms);
        this.emit();
      } catch {
        /* transient per-frame failure — keep looping */
      }
    }
    this.rafId = requestAnimationFrame(this.loop);
  };

  /**
   * Classify what the camera is actually seeing so the UI can say something
   * specific instead of showing a stuck zero.
   */
  private assessQuality(lms: Landmark[] | null): void {
    if (!lms) {
      this.missStreak += 1;
      this.dimStreak = 0;
    } else {
      this.missStreak = 0;
      let sum = 0;
      let n = 0;
      for (const i of KEY_JOINTS[this.exercise]) {
        sum += lms[i]?.visibility ?? 0;
        n += 1;
      }
      const meanVis = n > 0 ? sum / n : 0;
      this.dimStreak = meanVis < LOW_LIGHT_VIS ? this.dimStreak + 1 : 0;
    }

    this.quality =
      this.missStreak >= LOST_POSE_FRAMES
        ? "no-person"
        : this.dimStreak >= LOW_LIGHT_FRAMES
          ? "low-visibility"
          : "ok";
  }

  /** Fire `onRep` exactly once per newly banked rep. */
  private detectRep(): void {
    const reps = this.counter.reps;
    if (reps > this.lastRepCount) {
      this.lastRepCount = reps;
      this.flashAt = Date.now();
      this.onRep?.(reps);
    }
  }

  /**
   * Report a stalled loop. `requestAnimationFrame` is throttled to a stop when
   * the tab is backgrounded, so without this the athlete comes back to a frozen
   * count and no explanation. Called by the owning studio on visibility change.
   */
  checkStalled(): boolean {
    if (this.state !== "running") return false;
    const stalled = Date.now() - this.lastFrameAt > 1500;
    if (stalled) {
      this.quality = "stalled";
      this.pushDetail();
    }
    return stalled;
  }

  /** Resume after a stall: clear the warning and restart the frame pump. */
  resumeFromStall(): void {
    if (this.state !== "running") return;
    this.lastFrameAt = Date.now();
    this.missStreak = 0;
    this.dimStreak = 0;
    this.quality = "ok";
    if (this.rafId == null) this.rafId = requestAnimationFrame(this.loop);
    this.pushDetail();
  }

  private draw(lms: Landmark[] | null): void {
    const canvas = this.canvas;
    const video = this.video;
    if (!canvas || !video) return;
    // Size the backing store to the *intrinsic* frame at device-pixel density,
    // so the overlay is crisp on HiDPI instead of a stretched 1x bitmap.
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    const w = Math.round(vw * dpr);
    const h = Math.round(vh * dpr);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!lms) return;

    // Mirror to match a selfie-view <video> flipped in CSS, so the skeleton
    // lands on the body rather than beside it.
    if (this.mirror) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }

    const px = (l: Landmark) => ({ x: l.x * canvas.width, y: l.y * canvas.height });
    const depth = this.counter.depth;
    const atBottom = this.counter.atBottom;
    const scale = dpr;

    // Rep flash: a brief full-frame lime bloom on each completed rep.
    const sinceFlash = Date.now() - this.flashAt;
    if (!this.reducedMotion && this.flashAt > 0 && sinceFlash < 420) {
      const a = (1 - sinceFlash / 420) * 0.5;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.strokeStyle = `rgba(198, 242, 78, ${a})`;
      ctx.lineWidth = 14 * scale;
      ctx.strokeRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }

    // Bones. They thicken and glow as the athlete approaches full depth.
    const glow = atBottom ? 1 : depth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = atBottom ? LIME : LIME_DIM;
    ctx.lineWidth = (3 + glow * 2.5) * scale;
    if (!this.reducedMotion) {
      ctx.shadowColor = LIME;
      ctx.shadowBlur = glow * 18 * scale;
    }
    ctx.beginPath();
    for (const [a, b] of SKELETON) {
      const la = lms[a];
      const lb = lms[b];
      if (!la || !lb) continue;
      if ((la.visibility ?? 1) < 0.3 || (lb.visibility ?? 1) < 0.3) continue;
      const pa = px(la);
      const pb = px(lb);
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Joints. The exercise's working joints brighten and swell at the bottom.
    const key = new Set(KEY_JOINTS[this.exercise]);
    for (let i = 0; i < lms.length; i += 1) {
      const l = lms[i];
      if (!l || (l.visibility ?? 1) < 0.3) continue;
      if (!key.has(i) && !SKELETON.some(([a, b]) => a === i || b === i)) continue;
      const p = px(l);
      const isKey = key.has(i);
      const r = (isKey ? 5 + glow * 4 : 3.5) * scale;
      if (isKey && !this.reducedMotion) {
        ctx.shadowColor = LIME;
        ctx.shadowBlur = glow * 16 * scale;
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = isKey && atBottom ? LIME : INK;
      ctx.fill();
      ctx.lineWidth = 2 * scale;
      ctx.strokeStyle = isKey ? LIME : LIME_DIM;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
  }

  async stop(): Promise<Result> {
    this.state = "stopped";
    this.stoppedAtMs = this.startedAt ? Date.now() - this.startedAt : 0;
    if (this.rafId != null) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    try {
      this.landmarker?.close();
    } catch {
      /* ignore */
    }
    this.landmarker = null;
    // Leave the stage clean so a stale skeleton doesn't linger over a paused frame.
    const ctx = this.canvas?.getContext("2d");
    if (ctx && this.canvas) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
    this.onStatus?.("stopped");
    this.emit();
    return {
      value: this.counter.reps,
      unit: this.unit,
      submittedAt: new Date().toISOString(),
      verified: false,
    };
  }

  getEvidence(): Evidence {
    const form = this.counter.form;
    return {
      type: "browser_model",
      payload: {
        exercise: this.exercise,
        reps: this.counter.reps,
        confidence: Number(this.counter.confidence.toFixed(3)),
        sampleCount: this.sampleCount,
        usableFrames: this.counter.usableFrames,
        durationMs: this.stoppedAtMs,
        model: "mediapipe/pose_landmarker_lite",
        modelLoaded: this.loadError == null,
        meanDepth: form.meanDepth == null ? null : Number(form.meanDepth.toFixed(3)),
        meanTempoMs:
          form.meanTempoMs == null ? null : Math.round(form.meanTempoMs),
        reps_detail: form.reps.map((r) => ({
          index: r.index,
          tempoMs: Math.round(r.tempoMs),
          depth: Number(r.depth.toFixed(3)),
          confidence: Number(r.confidence.toFixed(3)),
        })),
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

  private snapshot(): TrackerPartial {
    return {
      value: this.counter.reps,
      unit: this.unit,
      elapsedMs: this.startedAt ? Date.now() - this.startedAt : 0,
      confidence: this.counter.confidence,
      state: this.state,
    };
  }

  private pushDetail(): void {
    this.onDetail?.({
      depth: this.counter.depth,
      atBottom: this.counter.atBottom,
      phase: this.counter.phase,
      quality: this.quality,
      form: this.counter.form,
    });
  }

  private emit(): void {
    const snap = this.snapshot();
    this.subscribers.forEach((cb) => cb(snap));
    this.pushDetail();
  }
}
