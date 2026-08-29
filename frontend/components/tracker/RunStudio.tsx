"use client";

/**
 * RunStudio — the control surface for GPS run tracking. Picks a source (real
 * `navigator.geolocation` or the built-in simulated track), owns the run
 * Tracker lifecycle, and streams live distance/pace up to the parent.
 *
 * Loaded via `next/dynamic({ ssr: false })` — geolocation is browser-only.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { Evidence } from "@/lib/types";
import { createTracker, type Tracker, type TrackerLoadStatus } from "@/lib/trackers";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { IconStopwatch } from "@/components/ui/icons";
import type { LivePartial, TrackerFinal } from "./types";

type RunSource = "gps" | "simulate";

export interface RunStudioProps {
  unit: string;
  distanceUnit?: "miles" | "km";
  onPartial: (p: LivePartial) => void;
  onFinal: (r: TrackerFinal) => void;
  onRunningChange?: (running: boolean) => void;
}

export default function RunStudio({
  unit,
  distanceUnit = "miles",
  onPartial,
  onFinal,
  onRunningChange,
}: RunStudioProps) {
  const trackerRef = useRef<Tracker | null>(null);
  const unsubRef = useRef<(() => void) | null>(null);

  const [runSource, setRunSource] = useState<RunSource>("simulate");
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState<TrackerLoadStatus>("idle");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      unsubRef.current?.();
      void trackerRef.current?.stop().catch(() => {});
    };
  }, []);

  const start = useCallback(() => {
    setError(null);
    const tracker = createTracker("browser_model", {
      unit,
      exercise: "run",
      distanceUnit,
      simulate: runSource === "simulate",
      onStatus: (s, detail) => {
        setStatus(s);
        if (s === "error" && detail) setError(detail);
      },
      onError: (err) => setError(err.message),
    });
    trackerRef.current = tracker;
    unsubRef.current = tracker.subscribe((p) => {
      const paceMinPerUnit =
        p.value > 0 ? p.elapsedMs / 60_000 / p.value : null;
      onPartial({
        value: p.value,
        confidence: p.confidence ?? 0,
        elapsedMs: p.elapsedMs,
        state: p.state,
        paceMinPerUnit,
      });
    });
    tracker.start();
    setRunning(true);
    onRunningChange?.(true);
  }, [unit, distanceUnit, runSource, onPartial, onRunningChange]);

  const stop = useCallback(async () => {
    const tracker = trackerRef.current;
    if (!tracker) return;
    const result = await tracker.stop();
    const evidence: Evidence | undefined = tracker.getEvidence?.();
    unsubRef.current?.();
    unsubRef.current = null;
    trackerRef.current = null;
    setRunning(false);
    onRunningChange?.(false);
    onFinal({ value: result.value, unit: result.unit, evidence });
  }, [onFinal, onRunningChange]);

  return (
    <div className="flex flex-col gap-4">
      {!running && (
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Signal source
          </span>
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-surface-2 p-1">
            {(
              [
                { id: "gps", label: "My location (GPS)" },
                { id: "simulate", label: "Simulate a run" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={runSource === opt.id}
                onClick={() => setRunSource(opt.id)}
                className={
                  "rounded-md px-3 py-2 text-sm font-medium transition-colors " +
                  (runSource === opt.id
                    ? "bg-surface text-ink-strong shadow-sm"
                    : "text-ink-muted hover:text-ink")
                }
              >
                {opt.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-ink-subtle">
            {runSource === "simulate"
              ? "Replays a fixed ~0.5-mile loop so you can test without a real GPS fix."
              : "Uses your device location. You'll be asked for permission; keep this tab in the foreground while you run."}
          </p>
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

      <div className="flex items-center gap-2">
        {!running ? (
          <Button onClick={start} iconLeft={<IconStopwatch />}>
            Start run
          </Button>
        ) : (
          <Button variant="danger" onClick={() => void stop()}>
            Stop &amp; record
          </Button>
        )}
        {running && (
          <Badge variant="brand" size="sm" dot mono>
            {status === "requesting-permission" ? "awaiting GPS" : "recording"}
          </Badge>
        )}
      </div>
    </div>
  );
}
