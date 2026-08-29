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
}

export function ResultRecorder({
  lobbyId,
  mode,
  existingResult,
  onSubmitted,
}: {
  lobbyId: string;
  mode: TrackerMode;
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
      // Build the payload as a variable so the optional `evidence` doesn't trip
      // the excess-property check against `SubmitResultInput` ({ value }).
      const payload: SubmitResultInput & { evidence?: Evidence } = {
        value: recorded.value,
      };
      if (recorded.evidence) payload.evidence = recorded.evidence;

      const lobby = await api.lobbies.submitResult(lobbyId, payload);
      onSubmitted(lobby, recorded);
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
