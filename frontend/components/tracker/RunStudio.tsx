"use client";

/**
 * RunStudio — the control surface for GPS run tracking. Picks a source (real
 * `navigator.geolocation` or the built-in simulated track), owns the run
 * Tracker lifecycle, and streams live distance/pace up to the parent.
 *
 * Loaded via `next/dynamic({ ssr: false })` — geolocation is browser-only.
 *
 * Signal honesty is the point here: pace comes from the tracker (which withholds
 * it until enough good fixes have landed) and is never recomputed locally from
 * raw distance/time, because that would happily print a confident number off a
 * single 50-metre fix.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { Evidence } from "@/lib/types";
import {
  createTracker,
  formatPace,
  type GeoQuality,
  type Tracker,
  type TrackerLoadStatus,
} from "@/lib/trackers";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { IconStopwatch } from "@/components/ui/icons";
import GetReadyCountdown from "./GetReadyCountdown";
import { useReducedMotion } from "./useReducedMotion";
import type { LivePartial, TrackerFinal } from "./types";

type RunSource = "gps" | "simulate";

/** How each signal grade is presented. Never dress up a bad fix as good. */
const SIGNAL: Record<
  GeoQuality,
  { label: string; variant: "brand" | "success" | "danger" | "info" | "neutral"; note: string }
> = {
  acquiring: {
    label: "acquiring",
    variant: "info",
    note: "Waiting for a solid GPS lock — pace stays hidden until it's trustworthy.",
  },
  good: {
    label: "good signal",
    variant: "success",
    note: "Strong GPS lock.",
  },
  weak: {
    label: "weak signal",
    variant: "danger",
    note: "Low GPS accuracy — distance may drift. Move away from buildings if you can.",
  },
  lost: {
    label: "signal lost",
    variant: "danger",
    note: "No GPS fix for a while. Distance is paused until the signal returns.",
  },
  denied: {
    label: "permission denied",
    variant: "danger",
    note: "Location access is blocked for this site.",
  },
  unavailable: {
    label: "unavailable",
    variant: "danger",
    note: "Location isn't available on this device.",
  },
};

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
  const detailRef = useRef<Partial<LivePartial>>({});

  const [runSource, setRunSource] = useState<RunSource>("simulate");
  const [armed, setArmed] = useState(false);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState<TrackerLoadStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [quality, setQuality] = useState<GeoQuality>("acquiring");
  const [distance, setDistance] = useState(0);
  const [paceMin, setPaceMin] = useState<number | null>(null);
  const [accuracyM, setAccuracyM] = useState<number | null>(null);
  const reducedMotion = useReducedMotion();

  // The tracker subscription is created once per run and must survive parent
  // re-renders, so it reads the latest `onPartial` through a ref rather than
  // taking it as a dependency. `useEffectEvent` cannot be used instead: it may
  // only be called from an effect, and this fires from a tracker callback.
  const onPartialRef = useRef(onPartial);
  useEffect(() => {
    onPartialRef.current = onPartial;
  }, [onPartial]);

  useEffect(() => {
    return () => {
      unsubRef.current?.();
      void trackerRef.current?.stop().catch(() => {});
    };
  }, []);

  const beginRun = useCallback(() => {
    setError(null);
    setQuality("acquiring");
    setDistance(0);
    setPaceMin(null);
    setAccuracyM(null);
    detailRef.current = {};

    const tracker = createTracker("browser_model", {
      unit,
      exercise: "run",
      distanceUnit,
      simulate: runSource === "simulate",
      reducedMotion,
      onStatus: (s, detail) => {
        setStatus(s);
        if (s === "error" && detail) setError(detail);
      },
      onError: (err) => setError(err.message),
      onGeoDetail: (d) => {
        setQuality(d.quality);
        setPaceMin(d.paceMinPerUnit);
        setAccuracyM(d.accuracyM);
        detailRef.current = {
          paceMinPerUnit: d.paceMinPerUnit,
          geoQuality: d.quality,
          accuracyM: d.accuracyM,
        };
      },
    });
    trackerRef.current = tracker;
    unsubRef.current = tracker.subscribe((p) => {
      setDistance(p.value);
      onPartialRef.current({
        value: p.value,
        confidence: p.confidence ?? 0,
        elapsedMs: p.elapsedMs,
        state: p.state,
        ...detailRef.current,
      });
    });
    setArmed(true);
    onRunningChange?.(true);
  }, [unit, distanceUnit, runSource, reducedMotion, onRunningChange]);

  const startCounting = useCallback(() => {
    trackerRef.current?.start();
    setArmed(false);
    setRunning(true);
  }, []);

  const cancelRun = useCallback(() => {
    unsubRef.current?.();
    unsubRef.current = null;
    void trackerRef.current?.stop().catch(() => {});
    trackerRef.current = null;
    setArmed(false);
    onRunningChange?.(false);
  }, [onRunningChange]);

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

  const signal = SIGNAL[quality];
  const unitShort = distanceUnit === "km" ? "km" : "mi";
  // Lane fill loops every whole unit — a stadium lap read-out, not a fake goal.
  const lapProgress = distance - Math.floor(distance);

  return (
    <div className="flex flex-col gap-4">
      {!running && !armed && (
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
                  "rounded-md px-3 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas " +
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

      {/* Lane-styled live stage */}
      {(running || armed) && (
        <div className="relative overflow-hidden rounded-lg border border-line bg-surface-2 p-4">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-lanes opacity-40"
            style={{ maskImage: "linear-gradient(to bottom, black, transparent)" }}
          />
          <div className="relative flex flex-col gap-3">
            <div className="flex items-end justify-between gap-3">
              <div>
                <div className="font-mono text-4xl font-bold tabular-nums slashed-zero text-brand">
                  {distance.toFixed(2)}
                  <span className="ml-1 text-base font-medium text-ink-subtle">
                    {unitShort}
                  </span>
                </div>
                <div className="mt-0.5 text-xs uppercase tracking-wider text-ink-muted">
                  distance
                </div>
              </div>
              <div className="text-right">
                <div className="font-mono text-2xl font-bold tabular-nums text-ink-strong">
                  {formatPace(paceMin)}
                  <span className="ml-0.5 text-sm font-medium text-ink-subtle">
                    /{unitShort}
                  </span>
                </div>
                <div className="mt-0.5 text-xs uppercase tracking-wider text-ink-muted">
                  pace
                </div>
              </div>
            </div>

            {/* Lane progress: one lap per whole unit */}
            <div
              className="h-2.5 w-full overflow-hidden rounded-full bg-surface-3"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={1}
              aria-valuenow={Number(lapProgress.toFixed(2))}
              aria-label={`Progress through the current ${unitShort}`}
            >
              <div
                className={
                  "h-full rounded-full bg-brand " +
                  (reducedMotion ? "" : "transition-[width] duration-500 ease-out")
                }
                style={{ width: `${Math.round(lapProgress * 100)}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={signal.variant} size="sm" dot mono>
                {signal.label}
              </Badge>
              {accuracyM != null && (
                <span className="font-mono text-xs tabular-nums text-ink-subtle">
                  ±{Math.round(accuracyM)} m
                </span>
              )}
              {runSource === "simulate" && (
                <Badge variant="info" size="sm" mono>
                  simulated
                </Badge>
              )}
            </div>
            <p className="text-xs text-ink-muted">{signal.note}</p>

            {/* Distance updates on every GPS fix; announcing each one would be
                constant chatter. Only whole-unit milestones are spoken. */}
            <span className="sr-only" role="status" aria-live="polite">
              {running && Math.floor(distance) > 0
                ? `${Math.floor(distance)} ${unitShort}`
                : ""}
            </span>
          </div>

          {armed && (
            <GetReadyCountdown
              onDone={startCounting}
              onSkip={startCounting}
              reducedMotion={reducedMotion}
              hint="Get to your start line"
            />
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-lg border border-danger/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
        >
          <span>{error}</span>
          {runSource === "gps" && (
            <div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setError(null);
                  setRunSource("simulate");
                }}
              >
                Use a simulated run instead
              </Button>
            </div>
          )}
        </div>
      )}

      <div className="flex items-center gap-2">
        {!running && !armed ? (
          <Button onClick={beginRun} iconLeft={<IconStopwatch />}>
            Start run
          </Button>
        ) : armed ? (
          <Button variant="outline" onClick={cancelRun}>
            Cancel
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
