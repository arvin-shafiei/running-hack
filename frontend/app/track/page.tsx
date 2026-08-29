"use client";

/**
 * /track — the tracker validation harness.
 *
 * Pick an exercise, choose a source (webcam or an uploaded clip / GPS or
 * simulate), watch the live skeleton + rep count, and submit. The submitted
 * value and its browser-model evidence blob are shown raw so the model can be
 * eyeballed against ground truth. Bundled sample clips are listed for a quick
 * upload test.
 */

import { useState } from "react";
import type { Evidence } from "@/lib/types";
import TrackerPanel from "@/components/tracker/TrackerPanel";
import { Card, CardBody, CardHeader, CardTitle, CardDescription } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { IconTarget, IconFlame, IconStopwatch } from "@/components/ui/icons";

type Mode = "pushup" | "starjump" | "run";

const MODES: { id: Mode; label: string; icon: React.ReactNode }[] = [
  { id: "pushup", label: "Push-ups", icon: <IconTarget /> },
  { id: "starjump", label: "Star jumps", icon: <IconFlame /> },
  { id: "run", label: "Run (GPS)", icon: <IconStopwatch /> },
];

const SAMPLES: {
  file: string;
  title: string;
  forMode: Mode;
  truth: string;
  note: string;
  license: string;
}[] = [
  {
    file: "/samples/pushups.webm",
    title: "Push-ups (side view)",
    forMode: "pushup",
    truth: "3 reps · 2 deep",
    note: "Single-person side profile, slow cadence. The third rep is shallow and is deliberately rejected — the counter requires a full down-up cycle, so 2 is the correct strict count.",
    license: "CC BY-SA 4.0 · Wikimedia Commons",
  },
  {
    file: "/samples/jumping-jacks.webm",
    title: "Jumping jacks + burpees",
    forMode: "starjump",
    truth: "~7–8 jacks",
    note: "A circuit: jumping jacks interleaved with burpees — a hard case (the counter should ignore the burpees).",
    license: "CC BY-SA 4.0 · Wikimedia Commons",
  },
];

export default function TrackPage() {
  const [mode, setMode] = useState<Mode>("pushup");
  const [result, setResult] = useState<{
    value: number;
    unit: string;
    evidence?: Evidence;
    at: string;
  } | null>(null);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 lg:py-14">
      <header className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Badge variant="brand" size="sm" mono>
            client-side model
          </Badge>
          <Badge variant="neutral" size="sm" mono>
            heuristic
          </Badge>
        </div>
        <h1 className="font-display text-display-sm font-extrabold text-ink-strong">
          Tracker validation
        </h1>
        <p className="max-w-2xl text-lg leading-relaxed text-ink-muted">
          The browser is the tracker. Pose rep-counting (MediaPipe) and GPS run
          distance run entirely on your device — only the final number and a
          small evidence blob leave the page. Test it here against your webcam,
          an uploaded clip, or the simulated run.
        </p>
      </header>

      {/* Exercise picker */}
      <div className="mt-8 inline-flex w-full flex-wrap gap-1 rounded-lg border border-line bg-surface-2 p-1 sm:w-auto">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            aria-pressed={mode === m.id}
            onClick={() => setMode(m.id)}
            className={
              // `px-4` left only ~74px of text room in a 114px cell at 390px,
              // wrapping every label onto two lines. Tighter gap/padding plus
              // `whitespace-nowrap` keeps all three on one line on a phone and
              // restores the roomier spacing from `sm` up.
              "inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas sm:flex-none sm:gap-2 sm:px-4 " +
              (mode === m.id
                ? "bg-surface text-ink-strong shadow-sm [&>svg]:text-brand-text"
                : "text-ink-muted hover:text-ink") +
              " [&>svg]:h-4 [&>svg]:w-4"
            }
          >
            {m.icon}
            {m.label}
          </button>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        {/* The panel under test — keyed so switching modes resets it cleanly */}
        <TrackerPanel
          key={mode}
          mode={mode}
          onComplete={(r) =>
            setResult({ ...r, at: new Date().toLocaleTimeString() })
          }
        />

        {/* Side column: last result + samples */}
        <div className="flex flex-col gap-6">
          <Card padding="lg">
            <CardHeader>
              <CardTitle as="h3">Last submitted result</CardTitle>
              <CardDescription>
                Exactly what <code className="font-mono">onComplete</code> received.
              </CardDescription>
            </CardHeader>
            <CardBody>
              {result ? (
                <div className="flex flex-col gap-3">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm text-ink-muted">Value</span>
                    <span className="font-mono text-2xl font-bold tabular-nums text-brand">
                      {result.unit === "miles"
                        ? result.value.toFixed(2)
                        : Math.floor(result.value)}{" "}
                      <span className="text-sm font-medium text-ink-muted">
                        {result.unit}
                      </span>
                    </span>
                  </div>
                  <span className="text-xs text-ink-subtle">
                    submitted at {result.at}
                  </span>
                  <div>
                    <span className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                      evidence
                    </span>
                    <pre className="mt-1 max-h-64 overflow-auto rounded-lg border border-line bg-canvas-subtle p-3 font-mono text-xs leading-relaxed text-ink">
                      {JSON.stringify(result.evidence ?? null, null, 2)}
                    </pre>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-ink-muted">
                  Nothing yet — run the tracker and hit submit.
                </p>
              )}
            </CardBody>
          </Card>

          <Card padding="lg">
            <CardHeader>
              <CardTitle as="h3">Sample clips</CardTitle>
              <CardDescription>
                Openly-licensed. Use “Upload a clip” above and pick the file, or
                download to test elsewhere.
              </CardDescription>
            </CardHeader>
            <CardBody className="flex flex-col gap-4">
              {SAMPLES.map((s) => (
                <div
                  key={s.file}
                  className="flex flex-col gap-2 rounded-lg border border-line bg-surface-2 p-3"
                >
                  <video
                    src={s.file}
                    className="w-full rounded-md border border-line-subtle bg-black"
                    controls
                    muted
                    playsInline
                    preload="metadata"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-ink-strong">
                      {s.title}
                    </span>
                    <Badge
                      variant={s.forMode === "pushup" ? "brand" : "info"}
                      size="sm"
                      mono
                    >
                      true: {s.truth}
                    </Badge>
                  </div>
                  <p className="text-xs text-ink-muted">{s.note}</p>
                  <div className="flex items-center justify-between text-xs text-ink-subtle">
                    <a
                      href={s.file}
                      download
                      className="text-brand-text underline-offset-2 hover:underline"
                    >
                      download
                    </a>
                    <span>{s.license}</span>
                  </div>
                </div>
              ))}
              <p className="text-xs leading-relaxed text-ink-subtle">
                Counts are heuristic. Rep-counting works best with the whole body
                in frame and steady lighting; treat big claims as needing
                verification.
              </p>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
