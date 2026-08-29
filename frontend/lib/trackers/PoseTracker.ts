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
 */

import type { DrawingUtils, PoseLandmarker } from "@mediapipe/tasks-vision";
import type { Evidence, Result } from "../types";
import type {
  Tracker,
  TrackerConfig,
  TrackerPartial,
  TrackerState,
} from "./index";
import { createRepCounter, type RepCounter, type ExercisePose } from "./pose/repCounters";

/** Pinned to the installed `@mediapipe/tasks-vision` version (see package.json). */
const DEFAULT_WASM_BASE =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm";
/** Official MediaPipe model CDN — pose landmarker (lite, float16). */
const DEFAULT_MODEL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

export class PoseTracker implements Tracker {
  static readonly isAvailable =
    typeof window !== "undefined" && typeof navigator !== "undefined";

  private readonly unit: string;
  private readonly exercise: ExercisePose;
  private readonly video?: HTMLVideoElement;
  private readonly canvas?: HTMLCanvasElement;
  private readonly modelPath: string;
  private readonly wasmBase: string;
  private readonly onStatus?: TrackerConfig["onStatus"];
  private readonly onError?: TrackerConfig["onError"];

  private state: TrackerState = "idle";
  private startedAt: number | null = null;
  private stoppedAtMs = 0;
  private sampleCount = 0;
  private rafId: number | null = null;
  private lastVideoTime = -1;
  private landmarker: PoseLandmarker | null = null;
  private drawing: DrawingUtils | null = null;
  private connections: unknown[] = [];
  private loadError: Error | null = null;
  private counter: RepCounter;
  private subscribers = new Set<(p: TrackerPartial) => void>();

  constructor(config: TrackerConfig) {
    this.unit = config.unit || "reps";
    this.exercise = config.exercise === "starjump" ? "starjump" : "pushup";
    this.video = config.video;
    this.canvas = config.overlayCanvas;
    this.modelPath = config.modelAssetPath ?? DEFAULT_MODEL;
    this.wasmBase = config.wasmBasePath ?? DEFAULT_WASM_BASE;
    this.onStatus = config.onStatus;
    this.onError = config.onError;
    this.counter = createRepCounter(this.exercise);
  }

  start(): void {
    if (this.state === "running") return;
    this.state = "running";
    this.startedAt = Date.now();
    this.sampleCount = 0;
    this.lastVideoTime = -1;
    this.loadError = null;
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
      this.connections = vision.PoseLandmarker.POSE_CONNECTIONS as unknown[];
      if (this.canvas) {
        const ctx = this.canvas.getContext("2d");
        if (ctx) this.drawing = new vision.DrawingUtils(ctx);
      }
      if (this.state !== "running") {
        // stopped while loading
        this.landmarker.close();
        this.landmarker = null;
        return;
      }
      this.onStatus?.("running");
      this.loop();
    } catch (err) {
      this.loadError = err instanceof Error ? err : new Error(String(err));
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
      try {
        const res = this.landmarker.detectForVideo(v, performance.now());
        const lms = res.landmarks?.[0] ?? null;
        this.counter.update(lms ?? null);
        if (lms) this.sampleCount += 1;
        this.draw(lms);
        this.emit();
      } catch {
        /* transient per-frame failure — keep looping */
      }
    }
    this.rafId = requestAnimationFrame(this.loop);
  };

  private draw(lms: unknown): void {
    const canvas = this.canvas;
    const video = this.video;
    if (!canvas || !video || !this.drawing) return;
    const w = video.clientWidth || video.videoWidth;
    const h = video.clientHeight || video.videoHeight;
    if (!w || !h) return;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!lms) return;
    // brand lime skeleton, white joints (see DESIGN.md tokens)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const landmarks = lms as any;
    this.drawing.drawConnectors(
      landmarks,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      this.connections as any,
      { color: "#c6f24e", lineWidth: 4 },
    );
    this.drawing.drawLandmarks(landmarks, {
      color: "#ffffff",
      fillColor: "#0b0f12",
      lineWidth: 2,
      radius: 4,
    });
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

  private emit(): void {
    const snap = this.snapshot();
    this.subscribers.forEach((cb) => cb(snap));
  }
}
