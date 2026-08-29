"use client";

/**
 * PoseStudio — the camera/clip stage for pose rep counting. Owns the <video>
 * frame source (webcam OR an uploaded file), the skeleton overlay <canvas>, and
 * the pose Tracker lifecycle. Streams live partials up to the parent and hands
 * back the final result + evidence on stop.
 *
 * Loaded via `next/dynamic({ ssr: false })` from TrackerPanel so it (and the
 * MediaPipe WASM it pulls in) never touches the server or the main bundle.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { Evidence } from "@/lib/types";
import { createTracker, type Tracker, type TrackerLoadStatus } from "@/lib/trackers";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { IconTarget, IconSpinner, IconStopwatch } from "@/components/ui/icons";
import type { LivePartial, TrackerFinal } from "./types";

type Source = "webcam" | "upload";

const HOWTO: Record<"pushup" | "starjump", { title: string; tip: string }> = {
  pushup: {
    title: "Push-ups",
    tip: "Film side-on so the camera sees one arm and your whole torso. Keep your body in frame from shoulders to hips.",
  },
  starjump: {
    title: "Star jumps",
    tip: "Face the camera, full body in frame. The model watches your wrists (over the shoulders) and your feet (wide vs. together).",
  },
};

export interface PoseStudioProps {
  exercise: "pushup" | "starjump";
  unit: string;
  onPartial: (p: LivePartial) => void;
  onFinal: (r: TrackerFinal) => void;
  onRunningChange?: (running: boolean) => void;
}

export default function PoseStudio({
  exercise,
  unit,
  onPartial,
  onFinal,
  onRunningChange,
}: PoseStudioProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const trackerRef = useRef<Tracker | null>(null);
  const unsubRef = useRef<(() => void) | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const [source, setSource] = useState<Source | null>(null);
  const [hasFrames, setHasFrames] = useState(false);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState<TrackerLoadStatus>("idle");
  const [error, setError] = useState<string | null>(null);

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
      unsubRef.current?.();
      void trackerRef.current?.stop().catch(() => {});
      stopStream();
    };
  }, [stopStream]);

  const useWebcam = useCallback(async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 960 } },
        audio: false,
      });
      const v = videoRef.current;
      if (!v) return;
      v.srcObject = stream;
      v.muted = true;
      await v.play();
      setSource("webcam");
      setHasFrames(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Camera unavailable: ${err.message}`
          : "Camera unavailable.",
      );
    }
  }, []);

  const onPickFile = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    const v = videoRef.current;
    if (!file || !v) return;
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    v.srcObject = null;
    v.src = url;
    v.muted = true;
    v.loop = false;
    setSource("upload");
    setHasFrames(true);
  }, []);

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
    setStatus("stopped");
    onFinal({ value: result.value, unit: result.unit, evidence });
  }, [onFinal, setRun]);

  const startTracking = useCallback(async () => {
    const v = videoRef.current;
    const c = canvasRef.current;
    if (!v || !c) return;
    setError(null);

    const tracker = createTracker("browser_model", {
      unit,
      exercise,
      video: v,
      overlayCanvas: c,
      onStatus: (s, detail) => {
        setStatus(s);
        if (s === "error" && detail) setError(detail);
      },
      onError: (err) => setError(err.message),
    });
    trackerRef.current = tracker;

    unsubRef.current = tracker.subscribe((p) => {
      onPartial({
        value: p.value,
        confidence: p.confidence ?? 0,
        elapsedMs: p.elapsedMs,
        state: p.state,
      });
    });

    // For an uploaded clip, restart from the top and auto-stop at the end.
    if (source === "upload") {
      try {
        v.currentTime = 0;
      } catch {
        /* ignore */
      }
      v.onended = () => void stopTracking();
      await v.play().catch(() => setError("Couldn't play the clip."));
    }

    tracker.start();
    setRun(true);
  }, [exercise, unit, source, onPartial, setRun, stopTracking]);

  const how = HOWTO[exercise];
  const loadingModel = running && (status === "loading-model" || status === "idle");

  return (
    <div className="flex flex-col gap-4">
      {/* Source picker */}
      {!running && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={source === "webcam" ? "primary" : "outline"}
            size="sm"
            onClick={useWebcam}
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
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            className="hidden"
            onChange={onPickFile}
          />
          {source && (
            <Badge variant="info" size="sm" mono>
              {source === "webcam" ? "live camera" : "uploaded clip"}
            </Badge>
          )}
        </div>
      )}

      {/* Video + skeleton overlay stage */}
      <div
        className="relative w-full overflow-hidden rounded-lg border border-line bg-black"
        style={{ display: hasFrames ? "block" : "none" }}
      >
        <video
          ref={videoRef}
          playsInline
          muted
          controls={source === "upload" && !running}
          className="block h-auto w-full"
        />
        <canvas
          ref={canvasRef}
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
        {loadingModel && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/60">
            <div className="flex items-center gap-2 rounded-full bg-surface px-4 py-2 text-sm text-ink">
              <IconSpinner className="h-4 w-4 animate-spin text-brand-text" />
              Loading pose model…
            </div>
          </div>
        )}
      </div>

      {!hasFrames && (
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

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-danger/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
        >
          {error}
        </div>
      )}

      {/* Transport */}
      <div className="flex items-center gap-2">
        {!running ? (
          <Button
            onClick={startTracking}
            disabled={!hasFrames}
            iconLeft={<IconStopwatch />}
          >
            Start tracking
          </Button>
        ) : (
          <Button variant="danger" onClick={() => void stopTracking()}>
            Stop &amp; count
          </Button>
        )}
        {running && status === "running" && (
          <Badge variant="brand" size="sm" dot mono>
            tracking
          </Badge>
        )}
      </div>
    </div>
  );
}
