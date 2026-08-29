"use client";

/**
 * PoseStudio — the camera stage for pose rep counting. Owns the <video> frame
 * source (webcam OR an uploaded clip), the skeleton overlay <canvas>, the 3-2-1
 * countdown, and the pose Tracker lifecycle. Streams live partials up to the
 * parent and hands back the final result + evidence on stop.
 *
 * Loaded via `next/dynamic({ ssr: false })` from TrackerPanel so it (and the
 * MediaPipe WASM it pulls in) never touches the server or the main bundle.
 *
 * Every failure this can hit has a named state and a recovery action — a frozen
 * stage with no explanation is treated as a bug, not an edge case.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { Evidence } from "@/lib/types";
import {
  createTracker,
  type PoseQuality,
  type Tracker,
  type TrackerLoadStatus,
} from "@/lib/trackers";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import {
  IconTarget,
  IconSpinner,
  IconStopwatch,
  IconCheck,
} from "@/components/ui/icons";
import GetReadyCountdown from "./GetReadyCountdown";
import { useReducedMotion } from "./useReducedMotion";
import type { LivePartial, TrackerFinal } from "./types";

/** `sample` is a bundled ground-truth clip; it plays exactly like an upload. */
type Source = "webcam" | "upload" | "sample";

/** Sources that are a `<video src>` file rather than a live camera stream. */
const isClip = (s: Source | null): boolean => s === "upload" || s === "sample";

/**
 * Named failure modes. Each one maps to a specific message and a specific
 * recovery button — never a generic "something went wrong".
 */
type Fault =
  | { kind: "permission-denied" }
  | { kind: "no-camera" }
  | { kind: "camera-busy" }
  | { kind: "insecure-context" }
  | { kind: "model-failed"; detail: string }
  | { kind: "clip-failed" }
  | { kind: "other"; detail: string };

const HOWTO: Record<"pushup" | "starjump", { title: string; tip: string; ready: string }> = {
  pushup: {
    title: "Push-ups",
    tip: "Film side-on so the camera sees one arm and your whole torso. Keep your body in frame from shoulders to hips.",
    ready: "Get side-on, shoulders to hips in frame",
  },
  starjump: {
    title: "Star jumps",
    tip: "Face the camera, full body in frame. The model watches your wrists (over the shoulders) and your feet (wide vs. together).",
    ready: "Face the camera, full body in frame",
  },
};

/** Turn a getUserMedia rejection into one of our named faults. */
function classifyCameraError(err: unknown): Fault {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    return { kind: "insecure-context" };
  }
  if (err instanceof DOMException || (err instanceof Error && "name" in err)) {
    switch ((err as DOMException).name) {
      case "NotAllowedError":
      case "SecurityError":
        return { kind: "permission-denied" };
      case "NotFoundError":
      case "OverconstrainedError":
        return { kind: "no-camera" };
      case "NotReadableError":
      case "AbortError":
        return { kind: "camera-busy" };
    }
  }
  return { kind: "other", detail: err instanceof Error ? err.message : String(err) };
}

const FAULT_COPY: Record<
  Fault["kind"],
  { title: string; body: string; retry: string | null }
> = {
  "permission-denied": {
    title: "Camera access blocked",
    body: "Your browser is blocking the camera for this site. Open the padlock in the address bar, allow Camera, then try again.",
    retry: "Try camera again",
  },
  "no-camera": {
    title: "No camera found",
    body: "We couldn't find a camera on this device. You can upload a clip you've already filmed instead.",
    retry: null,
  },
  "camera-busy": {
    title: "Camera already in use",
    body: "Another app or tab is using the camera. Close it (video calls are the usual culprit) and try again.",
    retry: "Try camera again",
  },
  "insecure-context": {
    title: "Camera needs a secure connection",
    body: "Browsers only allow camera access over HTTPS or on localhost. Open this page over HTTPS to record.",
    retry: null,
  },
  "model-failed": {
    title: "Couldn't load the pose model",
    body: "The model download didn't complete. Check your connection and retry — or enter your reps manually.",
    retry: "Retry",
  },
  "clip-failed": {
    title: "Couldn't play that clip",
    body: "The file didn't decode. Try an MP4 or WebM recorded on your phone.",
    retry: null,
  },
  other: {
    title: "Camera unavailable",
    body: "Something stopped the camera from starting.",
    retry: "Try again",
  },
};

/** Live coaching for a degraded-but-running signal. */
const QUALITY_COPY: Partial<Record<PoseQuality, string>> = {
  "no-person": "No one in frame — step back so your whole body is visible.",
  "low-visibility": "Hard to see you. Add light in front of you, not behind.",
  stalled: "Tracking paused because this tab went to the background.",
};

export interface PoseStudioProps {
  exercise: "pushup" | "starjump";
  unit: string;
  onPartial: (p: LivePartial) => void;
  onFinal: (r: TrackerFinal) => void;
  onRunningChange?: (running: boolean) => void;
  /**
   * Optional bundled clip with a known count, offered as a one-click source so
   * accuracy can be demonstrated without performing the exercise live.
   */
  sample?: { src: string; truth: string };
}

export default function PoseStudio({
  exercise,
  unit,
  onPartial,
  onFinal,
  onRunningChange,
  sample,
}: PoseStudioProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const trackerRef = useRef<Tracker | null>(null);
  const unsubRef = useRef<(() => void) | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [source, setSource] = useState<Source | null>(null);
  const [hasFrames, setHasFrames] = useState(false);
  const [running, setRunning] = useState(false);
  const [counting, setCounting] = useState(false);
  const [status, setStatus] = useState<TrackerLoadStatus>("idle");
  const [fault, setFault] = useState<Fault | null>(null);
  const [quality, setQuality] = useState<PoseQuality>("ok");
  const [repFlash, setRepFlash] = useState(0);
  const [lastRep, setLastRep] = useState(0);
  /** Live rep-cycle progress 0..1, for the depth meter on the stage. */
  const [depth, setDepth] = useState(0);
  const [atBottom, setAtBottom] = useState(false);
  const [phase, setPhase] = useState("waiting");
  /** Set when a finished run counted nothing, so we can explain why. */
  const [zeroNotice, setZeroNotice] = useState(false);
  const reducedMotion = useReducedMotion();

  // The tracker subscription is created once per run and must not be torn down
  // because a parent re-rendered, so it reads the latest `onPartial` through a
  // ref. `useEffectEvent` cannot be used instead: it may only be called from an
  // effect, and this fires from a tracker callback.
  const onPartialRef = useRef(onPartial);
  useEffect(() => {
    onPartialRef.current = onPartial;
  }, [onPartial]);
  /** Latest coaching detail, merged into each partial as it is emitted. */
  const detailRef = useRef<Partial<LivePartial>>({});

  const setRun = useCallback(
    (v: boolean) => {
      setRunning(v);
      onRunningChange?.(v);
    },
    [onRunningChange],
  );

  const stopStream = useCallback(() => {
    const v = videoRef.current;
    const stream = v?.srcObject as MediaStream | null;
    stream?.getTracks().forEach((t) => t.stop());
    if (v) v.srcObject = null;
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  // Cleanup on unmount.
  useEffect(() => {
    return () => {
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
      unsubRef.current?.();
      void trackerRef.current?.stop().catch(() => {});
      stopStream();
    };
  }, [stopStream]);

  // Not a hook — an event handler. Must not be named `use*` or the hooks lint
  // rules treat it as one.
  const selectWebcam = useCallback(async () => {
    setFault(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setFault(
        typeof window !== "undefined" && !window.isSecureContext
          ? { kind: "insecure-context" }
          : { kind: "no-camera" },
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 960 } },
        audio: false,
      });
      const v = videoRef.current;
      if (!v) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      v.srcObject = stream;
      v.muted = true;
      await v.play();
      setSource("webcam");
      setHasFrames(true);
    } catch (err) {
      setFault(classifyCameraError(err));
    }
  }, []);

  /**
   * Load a bundled, openly-licensed clip straight into the stage.
   *
   * This is the on-stage accuracy proof: it drives the same pipeline as a user
   * upload (no `srcObject`, a plain `src` the render loop reads frames from),
   * but needs no file picker and no push-ups in front of an audience. The clip
   * has a known ground-truth count, so the number the model produces can be
   * checked against it live.
   */
  const loadSample = useCallback(
    (src: string) => {
      setFault(null);
      const v = videoRef.current;
      if (!v) return;
      stopStream();
      v.srcObject = null;
      v.src = src;
      v.muted = true;
      v.loop = false;
      setSource("sample");
      setHasFrames(true);
    },
    [stopStream],
  );

  const onPickFile = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setFault(null);
    const file = e.target.files?.[0];
    const v = videoRef.current;
    if (!file || !v) return;
    stopStream();
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    v.srcObject = null;
    v.src = url;
    v.muted = true;
    v.loop = false;
    setSource("upload");
    setHasFrames(true);
  }, [stopStream]);

  const stopTracking = useCallback(async () => {
    const tracker = trackerRef.current;
    if (!tracker) return;
    const v = videoRef.current;
    if (v) {
      v.onended = null;
      v.pause();
    }
    const result = await tracker.stop();
    const evidence: Evidence | undefined = tracker.getEvidence?.();
    unsubRef.current?.();
    unsubRef.current = null;
    trackerRef.current = null;
    setRun(false);
    setCounting(false);
    setStatus("stopped");
    // A zero is a legitimate result, but it is far more often a framing problem
    // than a genuine set of nothing. Say so, and let them retake — without
    // blocking submission, which would make an honest zero unrecordable.
    setZeroNotice(result.value === 0);
    onFinal({ value: result.value, unit: result.unit, evidence });
  }, [onFinal, setRun]);

  /** Build the tracker and wire it up, but don't start counting yet. */
  const beginRun = useCallback(() => {
    const v = videoRef.current;
    const c = canvasRef.current;
    if (!v || !c) return;
    setFault(null);
    setQuality("ok");
    setLastRep(0);
    setDepth(0);
    setAtBottom(false);
    setPhase("waiting");
    setZeroNotice(false);

    const tracker = createTracker("browser_model", {
      unit,
      exercise,
      video: v,
      overlayCanvas: c,
      // The webcam preview is CSS-mirrored for a natural selfie view, so the
      // overlay has to be mirrored to match.
      mirror: source === "webcam",
      reducedMotion,
      onStatus: (s, detail) => {
        setStatus(s);
        if (s === "error" && detail) {
          setFault({ kind: "model-failed", detail });
        }
      },
      onError: (err) => setFault({ kind: "model-failed", detail: err.message }),
      onRep: (rep) => {
        setLastRep(rep);
        if (reducedMotion) return;
        setRepFlash(rep);
        if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
        flashTimerRef.current = setTimeout(() => setRepFlash(0), 420);
      },
      // Coaching detail arrives on its own channel. It is merged into the
      // partial below rather than emitted directly, so it can never overwrite
      // the authoritative rep count / elapsed time.
      onPoseDetail: (d) => {
        setQuality(d.quality);
        setDepth(d.depth);
        setAtBottom(d.atBottom);
        setPhase(d.phase);
        detailRef.current = {
          depth: d.depth,
          atBottom: d.atBottom,
          phase: d.phase,
          poseQuality: d.quality,
          meanDepth: d.form.meanDepth,
          meanTempoMs: d.form.meanTempoMs,
        };
      },
    });
    trackerRef.current = tracker;

    unsubRef.current = tracker.subscribe((p) => {
      onPartialRef.current({
        value: p.value,
        confidence: p.confidence ?? 0,
        elapsedMs: p.elapsedMs,
        state: p.state,
        ...detailRef.current,
      });
    });

    setRun(true);
  }, [exercise, unit, source, reducedMotion, setRun]);

  /** Countdown finished (or was skipped) — actually start counting. */
  const startCounting = useCallback(async () => {
    const tracker = trackerRef.current;
    const v = videoRef.current;
    if (!tracker || !v) return;
    setCounting(true);

    if (isClip(source)) {
      try {
        v.currentTime = 0;
      } catch {
        /* ignore */
      }
      v.onended = () => void stopTracking();
      await v.play().catch(() => setFault({ kind: "clip-failed" }));
    }
    tracker.start();
  }, [source, stopTracking]);

  /** Abandon a run that hasn't started counting (e.g. during the countdown). */
  const cancelRun = useCallback(() => {
    unsubRef.current?.();
    unsubRef.current = null;
    void trackerRef.current?.stop().catch(() => {});
    trackerRef.current = null;
    setRun(false);
    setCounting(false);
  }, [setRun]);

  // A backgrounded tab throttles rAF to a stop. Detect it, tell the user, and
  // resume cleanly when they come back rather than leaving a frozen count.
  useEffect(() => {
    if (!counting) return;
    const onVisibility = () => {
      const tracker = trackerRef.current;
      if (!tracker) return;
      if (document.hidden) {
        tracker.checkStalled?.();
        setQuality("stalled");
      } else {
        tracker.resumeFromStall?.();
        setQuality("ok");
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [counting]);

  const how = HOWTO[exercise];
  const loadingModel = counting && (status === "loading-model" || status === "idle");
  const faultCopy = fault ? FAULT_COPY[fault.kind] : null;
  const qualityMsg = counting ? QUALITY_COPY[quality] : undefined;
  // Only every 5th rep reaches the live region, so the announcement rate stays
  // readable no matter how fast the set is going.
  const announcedRep = lastRep - (lastRep % 5);

  const retryFault = useCallback(() => {
    if (!fault) return;
    if (fault.kind === "model-failed") {
      setFault(null);
      void startCounting();
      return;
    }
    setFault(null);
    void selectWebcam();
  }, [fault, startCounting, selectWebcam]);

  return (
    <div className="flex flex-col gap-4">
      {/* Source picker */}
      {!running && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={source === "webcam" ? "primary" : "outline"}
            size="sm"
            onClick={selectWebcam}
          >
            Use webcam
          </Button>
          <Button
            variant={source === "upload" ? "primary" : "outline"}
            size="sm"
            onClick={() => fileInputRef.current?.click()}
          >
            Upload a clip
          </Button>
          {sample && (
            <Button
              variant={source === "sample" ? "primary" : "outline"}
              size="sm"
              onClick={() => loadSample(sample.src)}
              title={`Known ground truth: ${sample.truth} — compare against the live count`}
            >
              Use sample clip
            </Button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            className="hidden"
            onChange={onPickFile}
          />
          {source && (
            <Badge variant="info" size="sm" mono>
              {source === "webcam"
                ? "live camera"
                : source === "sample"
                  ? `sample · true ${sample?.truth ?? ""}`
                  : "uploaded clip"}
            </Badge>
          )}
        </div>
      )}

      {/* Video + skeleton overlay stage */}
      {/* The stage is height-capped to the viewport so a PORTRAIT phone camera
          (a 3:4 feed is ~427px tall at 360px wide) can't push the Stop control
          below the fold mid-set. `object-contain` keeps the whole subject in
          frame — cropping with object-cover would cut off the very limbs the
          pose model needs to see. */}
      <div
        className="relative w-full overflow-hidden rounded-lg border border-line bg-black"
        style={{ display: hasFrames ? "block" : "none" }}
      >
        <video
          ref={videoRef}
          playsInline
          muted
          controls={source === "upload" && !running}
          aria-label={
            source === "webcam"
              ? "Live camera view of you performing the exercise"
              : "Uploaded video clip of the exercise"
          }
          className="mx-auto block h-auto max-h-[60svh] w-full object-contain"
          // Selfie view reads as a mirror; an uploaded clip must not be flipped.
          style={source === "webcam" ? { transform: "scaleX(-1)" } : undefined}
        />
        {/* Purely decorative: the skeleton overlay restates what the video and
            the rep counter already convey. */}
        <canvas
          ref={canvasRef}
          aria-hidden
          className="pointer-events-none absolute inset-0 h-full w-full"
        />

        {/* Rep counter HUD. Hidden from AT: every rep would fire an
            announcement and drown out the coaching messages. The milestone
            region below carries the count instead. */}
        {counting && (
          <div
            aria-hidden
            className="pointer-events-none absolute left-3 top-3 flex items-center gap-2"
          >
            <span
              className={
                "rounded-md bg-overlay/70 px-3 py-1.5 font-mono text-3xl font-bold tabular-nums text-brand backdrop-blur-sm transition-transform " +
                (repFlash > 0 && !reducedMotion ? "scale-125" : "scale-100")
              }
            >
              {lastRep}
            </span>
            {/* Pinned light-on-dark: this sits on the video, which is dark in
                both themes, so the theme-flipping ink tokens would drop to
                ~2.6:1 in light mode. */}
            <span className="rounded-md bg-black/60 px-2 py-1 text-xs uppercase tracking-wider text-white/80 backdrop-blur-sm">
              {unit}
            </span>
          </div>
        )}

        {/* Screen-reader count, announced every 5th rep so a long set does not
            become a stream of interruptions. */}
        {counting && (
          <span className="sr-only" role="status" aria-live="polite">
            {announcedRep > 0 ? `${announcedRep} ${unit}` : ""}
          </span>
        )}

        {/* Live depth meter — the athlete's cue for how far into the rep they
            are right now. Push-ups measure elbow bend; star jumps measure how
            open the star is, so the label changes with the exercise. Decorative:
            the count and coaching text already carry this for AT. */}
        {counting && (
          <div
            aria-hidden
            className="pointer-events-none absolute right-3 top-3 flex w-28 flex-col gap-1 rounded-md bg-black/60 px-2.5 py-2 backdrop-blur-sm"
          >
            <div className="flex items-baseline justify-between">
              <span className="text-[0.625rem] uppercase tracking-wider text-white/70">
                {exercise === "pushup" ? "depth" : "open"}
              </span>
              <span className="font-mono text-xs font-bold tabular-nums text-white">
                {Math.round(depth * 100)}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
              <div
                className={
                  "h-full rounded-full " +
                  (atBottom ? "bg-brand" : "bg-white/70") +
                  (reducedMotion ? "" : " transition-[width] duration-100 ease-out")
                }
                style={{ width: `${Math.round(depth * 100)}%` }}
              />
            </div>
            <span className="truncate text-[0.625rem] text-white/70">{phase}</span>
          </div>
        )}

        {/* Rep flash ring */}
        {repFlash > 0 && !reducedMotion && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-lg ring-4 ring-inset ring-brand/70"
          />
        )}

        {/* Live quality coaching */}
        {qualityMsg && (
          <div
            role="status"
            // Over the video, so pinned light-on-dark in both themes.
            className="absolute inset-x-3 bottom-3 rounded-md bg-black/75 px-3 py-2 text-center text-sm text-white backdrop-blur-sm"
          >
            {qualityMsg}
          </div>
        )}

        {/* Framing guidance stays on the stage while the athlete is setting up.
            The card below only shows before a source is picked, which is exactly
            when it is least useful — you frame yourself once you can see the
            preview. Pinned light-on-dark: this sits over the video. */}
        {hasFrames && !counting && !running && (
          <div className="pointer-events-none absolute inset-x-3 bottom-3 rounded-md bg-black/75 px-3 py-2 backdrop-blur-sm">
            <p className="text-center text-sm text-white">{how.tip}</p>
          </div>
        )}

        {/* 3-2-1 */}
        {running && !counting && !fault && (
          <GetReadyCountdown
            onDone={() => void startCounting()}
            onSkip={() => void startCounting()}
            reducedMotion={reducedMotion}
            hint={how.ready}
          />
        )}

        {loadingModel && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/60">
            <div className="flex items-center gap-2 rounded-full bg-surface px-4 py-2 text-sm text-ink">
              <IconSpinner className="h-4 w-4 animate-spin text-brand-text" />
              Loading pose model…
            </div>
          </div>
        )}
      </div>

      {!hasFrames && !fault && (
        <div className="flex items-start gap-3 rounded-lg border border-line bg-surface-2 p-4">
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-text">
            <IconTarget className="h-[18px] w-[18px]" />
          </span>
          <div>
            <p className="text-sm font-medium text-ink-strong">{how.title}</p>
            <p className="mt-0.5 text-sm text-ink-muted">{how.tip}</p>
          </div>
        </div>
      )}

      {/* Counted nothing — almost always framing, so coach rather than shrug. */}
      {zeroNotice && !fault && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-lg border border-line bg-surface-2 px-4 py-3"
        >
          <div>
            <p className="text-sm font-semibold text-ink-strong">
              No {exercise === "pushup" ? "push-ups" : "star jumps"} counted
            </p>
            <p className="mt-0.5 text-sm text-ink-muted">{how.tip}</p>
            <p className="mt-1 text-sm text-ink-subtle">
              {exercise === "pushup"
                ? "Reps only count when your elbows bend past about 95° and straighten again, with your torso roughly horizontal."
                : "Reps only count when your wrists go above your shoulders and your feet go wide, then return."}
            </p>
          </div>
          <div>
            <Button size="sm" variant="outline" onClick={beginRun}>
              Try again
            </Button>
          </div>
        </div>
      )}

      {/* Named fault + its specific recovery */}
      {fault && faultCopy && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-lg border border-danger/40 bg-danger-soft px-4 py-3"
        >
          <div>
            <p className="text-sm font-semibold text-danger-text">{faultCopy.title}</p>
            <p className="mt-0.5 text-sm text-ink-muted">{faultCopy.body}</p>
            {fault.kind === "model-failed" && (
              <p className="mt-1 font-mono text-xs text-ink-subtle">{fault.detail}</p>
            )}
            {fault.kind === "other" && (
              <p className="mt-1 font-mono text-xs text-ink-subtle">{fault.detail}</p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {faultCopy.retry && (
              <Button size="sm" variant="outline" onClick={retryFault}>
                {faultCopy.retry}
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => fileInputRef.current?.click()}
            >
              Upload a clip instead
            </Button>
          </div>
        </div>
      )}

      {/* Transport */}
      <div className="flex flex-wrap items-center gap-2">
        {!running ? (
          <Button
            onClick={beginRun}
            disabled={!hasFrames}
            iconLeft={<IconStopwatch />}
          >
            Start tracking
          </Button>
        ) : counting ? (
          <Button variant="danger" onClick={() => void stopTracking()}>
            Stop &amp; count
          </Button>
        ) : (
          <Button variant="outline" onClick={cancelRun}>
            Cancel
          </Button>
        )}
        {counting && status === "running" && quality === "ok" && (
          <Badge variant="brand" size="sm" dot mono>
            tracking
          </Badge>
        )}
        {counting && quality !== "ok" && (
          <Badge variant="danger" size="sm" dot mono>
            {quality === "stalled" ? "paused" : "signal lost"}
          </Badge>
        )}
        {!running && lastRep > 0 && (
          <span className="inline-flex items-center gap-1.5 text-sm text-success-text">
            <IconCheck className="h-4 w-4" />
            {lastRep} counted
          </span>
        )}
      </div>
    </div>
  );
}
