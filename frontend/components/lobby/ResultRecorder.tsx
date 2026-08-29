"use client";

/**
 * ResultRecorder — records the current member's attempt and posts it to the
 * lobby. It embeds the shared TrackerPanel (owned by the TRACK agent) against
 * the agreed contract:
 *
 *   <TrackerPanel mode="pushup"|"starjump"|"run"
 *                 onComplete={(r:{value,unit,evidence?}) => void} />
 *
 * The challenge type is mapped to `mode` by the caller (see meta.trackerModeForChallenge).
 * On completion we POST `{ value, evidence? }` to `/lobbies/{id}/result` — the
 * backend accepts optional evidence additively (WAVE2 §C), so the shadow store
 * keeps the tracker's evidence blob when present.
 */
import { useState } from "react";
import { TrackerPanel } from "@/components/tracker/TrackerPanel";
import { api, ApiError } from "@/lib/api";
import { IconCheck } from "@/components/ui/icons";
import type { Evidence, Lobby, Result, SubmitResultInput } from "@/lib/types";
import { ErrorBanner } from "./ui";
import { formatQuantity, type TrackerMode } from "./meta";

export interface RecordedResult {
  value: number;
  unit: string;
  evidence?: Evidence;
  elapsedMs?: number;
}

/**
 * Reconcile what the sensor measured with what the challenge is scored on.
 *
 * The backend stamps the challenge's unit onto whatever number it receives, so
 * posting a distance into a `seconds` challenge mislabels it AND ranks it
 * backwards under "fastest wins". When the challenge grades in seconds and the
 * tracker timed the attempt, submit the elapsed time instead.
 */
export function toScoringValue(
  recorded: RecordedResult,
  scoringUnit?: string,
): RecordedResult {
  const wantsSeconds = scoringUnit === "seconds";
  const measuredSeconds = recorded.unit === "seconds";
  if (!wantsSeconds || measuredSeconds) return recorded;
  if (recorded.elapsedMs == null || recorded.elapsedMs <= 0) return recorded;
  return {
    ...recorded,
    value: Math.round(recorded.elapsedMs / 1000),
    unit: "seconds",
  };
}

export function ResultRecorder({
  lobbyId,
  mode,
  scoringUnit,
  existingResult,
  onSubmitted,
}: {
  lobbyId: string;
  mode: TrackerMode;
  /**
   * The unit the CHALLENGE is graded in. The backend stamps this onto whatever
   * number we post, so a value measured in a different unit is silently
   * mislabelled — a GPS run reports miles, but "1-Mile Time Trial" scores
   * `seconds` with `higherWins:false`, which both displayed "1.02 seconds" for
   * a full mile and ranked the shortest run first.
   */
  scoringUnit?: string;
  existingResult?: Result | null;
  /** Fires with the refreshed lobby + what was recorded (for follow-up verify). */
  onSubmitted: (lobby: Lobby, recorded: RecordedResult) => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleComplete = async (recorded: RecordedResult) => {
    setError(null);
    setSubmitting(true);
    try {
      // Post the number in the unit the challenge is GRADED in, not the unit the
      // sensor happened to produce. Only a time-scored run needs converting: the
      // GPS studio measures distance, but the clock is what wins.
      const scored = toScoringValue(recorded, scoringUnit);

      // Build the payload as a variable so the optional `evidence` doesn't trip
      // the excess-property check against `SubmitResultInput` ({ value }).
      const payload: SubmitResultInput & { evidence?: Evidence } = {
        value: scored.value,
      };
      if (recorded.evidence) payload.evidence = recorded.evidence;

      const lobby = await api.lobbies.submitResult(lobbyId, payload);
      onSubmitted(lobby, scored);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Couldn't submit your result. Check your connection and try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {existingResult && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-2 px-3.5 py-3">
          <div className="flex items-center gap-2 text-sm text-ink-muted">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-success-soft text-success-text">
              <IconCheck className="h-4 w-4" />
            </span>
            Result submitted
          </div>
          <span className="font-mono text-base font-semibold tabular-nums text-ink-strong">
            {formatQuantity(existingResult.value, existingResult.unit)}
          </span>
        </div>
      )}

      <TrackerPanel mode={mode} onComplete={handleComplete} />

      {submitting && (
        <p className="text-sm text-ink-muted" role="status">
          Submitting your result…
        </p>
      )}
      {error && <ErrorBanner message={error} />}

      {existingResult && (
        <p className="text-xs text-ink-subtle">
          Recording again replaces your standing result of{" "}
          <span className="font-mono tabular-nums text-ink-muted">
            {formatQuantity(existingResult.value, existingResult.unit)}
          </span>
          .
        </p>
      )}
    </div>
  );
}
