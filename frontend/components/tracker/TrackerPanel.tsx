"use client";

/**
 * TrackerPanel — the reusable, client-side measurement widget the game pages
 * embed to record a result. The browser does all the work: pose rep-counting
 * for push-ups / star jumps, GPS distance for runs. On stop the user reviews
 * the counted value and submits, which fires `onComplete` with the value + an
 * `evidence` blob the shadow backend can store.
 *
 * Contract (imported by path from lobby pages):
 *   <TrackerPanel
 *     mode="pushup" | "starjump" | "run"
 *     onComplete={(result) => { result.value; result.unit; result.evidence? }}
 *   />
 *
 * The heavy studios (camera + MediaPipe WASM, or geolocation) are pulled in via
 * `next/dynamic({ ssr: false })`, so nothing model-related runs on the server.
 */

import dynamic from "next/dynamic";
import { useState } from "react";
import type { Evidence } from "@/lib/types";
import { formatPace } from "@/lib/trackers";
import { Card, CardBody, CardHeader, CardTitle, CardDescription } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { IconCheck, IconSpinner } from "@/components/ui/icons";
import type { LivePartial, TrackerFinal } from "./types";

const StudioFallback = (
  <div className="flex items-center gap-2 rounded-lg border border-line bg-surface-2 p-4 text-sm text-ink-muted">
    <IconSpinner className="h-4 w-4 animate-spin text-brand-text" />
    Loading tracker…
  </div>
);

const PoseStudio = dynamic(() => import("./PoseStudio"), {
  ssr: false,
  loading: () => StudioFallback,
});
const RunStudio = dynamic(() => import("./RunStudio"), {
  ssr: false,
  loading: () => StudioFallback,
});

export interface TrackerPanelProps {
  mode: "pushup" | "starjump" | "run";
  onComplete: (result: {
    value: number;
    unit: string;
    evidence?: Evidence;
    /** Duration of the attempt, for challenges scored on the clock. */
    elapsedMs?: number;
  }) => void;
}

/**
 * Bundled ground-truth clips, keyed by pose mode.
 *
 * Offered as a one-click source inside the studio so accuracy can be shown on a
 * stage (or a projector) without anyone doing push-ups. `truth` is the hand
 * counted number for the clip, surfaced next to the model's live count.
 */
const SAMPLE_CLIPS: Record<"pushup" | "starjump", { src: string; truth: string }> = {
  pushup: { src: "/samples/pushups.webm", truth: "3 reps" },
  starjump: { src: "/samples/jumping-jacks.webm", truth: "~7–8 jacks" },
};

const LABELS: Record<TrackerPanelProps["mode"], { title: string; desc: string }> = {
  pushup: {
    title: "Push-up counter",
    desc: "Counts reps from the elbow angle — down past ~95°, back up past ~150°.",
  },
  starjump: {
    title: "Star-jump counter",
    desc: "Counts open→closed cycles from your wrists and feet.",
  },
  run: {
    title: "Run tracker",
    desc: "Adds up distance from GPS fixes and tracks your pace.",
  },
};

export default function TrackerPanel({ mode, onComplete }: TrackerPanelProps) {
  const unit = mode === "run" ? "miles" : "reps";
  const [live, setLive] = useState<LivePartial | null>(null);
  const [running, setRunning] = useState(false);
  const [pending, setPending] = useState<TrackerFinal | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const onRunningChange = (r: boolean) => {
    setRunning(r);
    if (r) {
      setPending(null);
      setSubmitted(false);
      setLive(null);
    }
  };

  const onFinal = (r: TrackerFinal) => {
    setPending(r);
    setRunning(false);
  };

  const submit = () => {
    if (!pending) return;
    onComplete({
      value: pending.value,
      unit: pending.unit,
      evidence: pending.evidence,
      elapsedMs: pending.elapsedMs,
    });
    setSubmitted(true);
  };

  const meta = LABELS[mode];
  const elapsedSec = live ? Math.floor(live.elapsedMs / 1000) : 0;
  const mmss = `${Math.floor(elapsedSec / 60)}:${(elapsedSec % 60)
    .toString()
    .padStart(2, "0")}`;
  const confPct = Math.round((live?.confidence ?? 0) * 100);

  // Big live figure.
  const liveFigure =
    mode === "run"
      ? (live?.value ?? 0).toFixed(2)
      : String(Math.floor(live?.value ?? 0));

  return (
    <Card padding="lg" elevated>
      <CardHeader>
        <CardTitle as="h3">{meta.title}</CardTitle>
        <CardDescription>{meta.desc}</CardDescription>
      </CardHeader>

      <CardBody className="flex flex-col gap-5">
        {/* Live readout */}
        <div className="grid grid-cols-3 gap-3">
          <Stat
            label={mode === "run" ? unit : "reps"}
            value={liveFigure}
            accent
          />
          <Stat label="time" value={mmss} />
          {mode === "run" ? (
            <Stat
              label="pace"
              value={formatPace(live?.paceMinPerUnit ?? null)}
              suffix={`/${unit === "miles" ? "mi" : "km"}`}
            />
          ) : (
            <Stat label="confidence" value={`${confPct}%`} />
          )}
        </div>

        {/* Form quality — only meaningful once a rep has actually landed. */}
        {mode !== "run" && live && (live.meanDepth != null || live.phase) && (
          <div className="grid grid-cols-3 gap-3">
            <Stat
              label="depth"
              value={live.meanDepth == null ? "—" : `${Math.round(live.meanDepth * 100)}%`}
            />
            <Stat
              label="tempo"
              value={
                live.meanTempoMs == null ? "—" : `${(live.meanTempoMs / 1000).toFixed(1)}`
              }
              suffix={live.meanTempoMs == null ? undefined : "s"}
            />
            <Stat label="phase" value={live.phase ?? "—"} small />
          </div>
        )}

        {live && running && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
            <Badge variant="neutral" size="sm" mono>
              {live.state}
            </Badge>
            {mode !== "run" && (
              <span>model confidence {confPct}% · heuristic, verify big claims</span>
            )}
            {mode === "run" && live.paceMinPerUnit == null && (
              <span>pace hidden until the GPS fix is good enough to trust</span>
            )}
          </div>
        )}

        {/* Studio */}
        {mode === "run" ? (
          <RunStudio
            unit={unit}
            distanceUnit="miles"
            onPartial={setLive}
            onFinal={onFinal}
            onRunningChange={onRunningChange}
          />
        ) : (
          <PoseStudio
            exercise={mode}
            unit={unit}
            onPartial={setLive}
            onFinal={onFinal}
            onRunningChange={onRunningChange}
            sample={SAMPLE_CLIPS[mode]}
          />
        )}

        {/* Review + submit */}
        {pending && !submitted && (
          <div className="flex flex-col gap-3 rounded-lg border border-brand/40 bg-brand-soft/40 p-4">
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-ink-muted">Counted</span>
              <span className="font-mono text-2xl font-bold tabular-nums text-ink-strong">
                {mode === "run" ? pending.value.toFixed(2) : Math.floor(pending.value)}{" "}
                <span className="text-base font-medium text-ink-muted">
                  {pending.unit}
                </span>
              </span>
            </div>
            <p className="text-xs text-ink-subtle">
              Review the count, then submit. This value (plus a browser-model
              evidence blob) is what gets recorded.
            </p>
            <Button onClick={submit} fullWidth>
              Submit result
            </Button>
          </div>
        )}

        {submitted && pending && (
          <div className="flex items-center gap-3 rounded-lg border border-success/40 bg-success-soft px-4 py-3">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-success text-success-fg">
              <IconCheck className="h-5 w-5" />
            </span>
            <div className="text-sm">
              <p className="font-medium text-success-text">
                Submitted{" "}
                {mode === "run"
                  ? `${pending.value.toFixed(2)} ${pending.unit}`
                  : `${Math.floor(pending.value)} ${pending.unit}`}
              </p>
              <p className="text-xs text-ink-muted">Passed to the completion callback.</p>
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  );
}

function Stat({
  label,
  value,
  suffix,
  accent,
  small,
}: {
  label: string;
  value: string;
  suffix?: string;
  accent?: boolean;
  /** Word-valued stats (e.g. the coaching phase) need a size that fits. */
  small?: boolean;
}) {
  return (
    <div className="rounded-lg border border-line bg-surface-2 px-2 py-3 text-center sm:px-3">
      {/* Fluid figure: three of these sit in a grid-cols-3 inside a lg Card, so
          the cell is only ~85px wide at 360px. A fixed text-3xl overflows there
          (a running "10:24" clock or a 3-digit rep count). Clamp scales it down
          on a phone and restores the full 30px from ~430px up. */}
      <div
        className={
          "font-mono font-bold tabular-nums slashed-zero " +
          (small
            ? "truncate text-base leading-[1.875rem] "
            : "text-[clamp(1.25rem,6vw,1.875rem)] leading-[1.2] ") +
          // `brand-text` rather than `brand`: this figure sits on `surface-2`,
          // which is near-white in the light theme where raw lime measures
          // 1.29:1. `brand-text` is the token that darkens to olive in light
          // and stays hi-vis lime on dark, so the live count reads in both.
          (accent ? "text-brand-text" : "text-ink-strong")
        }
      >
        {value}
        {suffix && (
          <span className="ml-0.5 text-sm font-medium text-ink-subtle">{suffix}</span>
        )}
      </div>
      <div className="mt-1 text-xs uppercase tracking-wider text-ink-muted">{label}</div>
    </div>
  );
}

export { TrackerPanel };
