"use client";

/**
 * RecordPanel — the recorder plus everything that makes it obvious WHAT is
 * being recorded and WHETHER it can be submitted right now.
 *
 * The critical behaviour: while the lobby is still `open` the backend rejects
 * results (409 "lobby is not accepting results"). Rendering a live camera
 * counter there means the user does 20 push-ups and then eats an error banner,
 * so this panel shows an explicit locked state instead — and, for the owner,
 * the Lock button that opens it.
 */
import type { ReactNode } from "react";
import type { Challenge, Lobby, Result } from "@/lib/types";
import { Badge, Button, Card, CardTitle, Money } from "@/components/ui";
import {
  IconCheck,
  IconShieldCheck,
  IconStopwatch,
  IconTarget,
} from "@/components/ui/icons";
import { ResultRecorder, type RecordedResult } from "./ResultRecorder";
import {
  challengeTypeLabel,
  formatQuantity,
  winRuleLabel,
  type TrackerMode,
} from "./meta";

/** What the tracker mode is actually going to open, in the user's words. */
const MODE_LABEL: Record<TrackerMode, string> = {
  pushup: "On-camera push-up counter",
  starjump: "On-camera star-jump counter",
  run: "GPS run tracker",
};

const MODE_HINT: Record<TrackerMode, string> = {
  pushup: "Allow the camera, get your whole body in frame, then start.",
  starjump: "Allow the camera, stand back so your arms and feet are visible.",
  run: "Allow location, then start — distance builds from your GPS fixes.",
};

export interface RecordPanelProps {
  lobby: Lobby;
  challenge?: Challenge;
  mode: TrackerMode;
  /** The viewer's standing result, if they've already posted one. */
  existingResult?: Result | null;
  /** False while the lobby is `open` — the backend will not accept a result. */
  unlocked: boolean;
  /** Rendered inside the locked state when the viewer can open the lobby. */
  lockAction?: ReactNode;
  onSubmitted: (lobby: Lobby, recorded: RecordedResult) => void;
  /** Verification follow-up, rendered under the recorder once a result exists. */
  verifyFooter?: ReactNode;
}

export function RecordPanel({
  lobby,
  challenge,
  mode,
  existingResult,
  unlocked,
  lockAction,
  onSubmitted,
  verifyFooter,
}: RecordPanelProps) {
  return (
    <Card
      padding="md"
      elevated={unlocked && !existingResult}
      className={
        unlocked && !existingResult ? "border-brand/50 bg-brand-soft/20" : undefined
      }
      id="record"
    >
      {/* ------------------------------------------------------------ header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2">
            <IconTarget className="h-5 w-5 text-brand-text" />
            {existingResult ? "Your result" : "Record your result"}
          </CardTitle>
          <p className="mt-1 text-sm text-ink-muted">
            {/* Name the exercise and the tracker explicitly so nobody has to
                guess which counter is about to open. */}
            {challenge ? `${challenge.title} · ` : ""}
            <span className="text-ink">{MODE_LABEL[mode]}</span>
          </p>
        </div>
        {challenge && (
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <Badge variant="neutral" size="sm">
              {challengeTypeLabel(challenge.type)}
            </Badge>
            <Badge variant="brand" size="sm">
              {winRuleLabel(challenge)}
            </Badge>
          </div>
        )}
      </div>

      {/* ------------------------------------------------------------- body */}
      {unlocked ? (
        <>
          <p className="mt-3 text-xs text-ink-subtle">
            {MODE_HINT[mode]}
            {/* A GPS run shows distance while it tracks, but a time-trial is
                scored on the clock. Say so, or the submitted number looks wrong. */}
            {mode === "run" && challenge?.unit === "seconds" && (
              <>
                {" "}
                This challenge is scored on{" "}
                <span className="text-ink">elapsed time</span> — your finishing
                time is what gets posted.
              </>
            )}
          </p>
          <div className="mt-4">
            <ResultRecorder
              lobbyId={lobby.id}
              mode={mode}
              scoringUnit={challenge?.unit}
              existingResult={existingResult}
              onSubmitted={onSubmitted}
            />
          </div>
          {verifyFooter && (
            <div className="mt-4 border-t border-line-subtle pt-4">
              {verifyFooter}
            </div>
          )}
        </>
      ) : (
        <LockedState
          lobby={lobby}
          mode={mode}
          existingResult={existingResult}
          lockAction={lockAction}
        />
      )}
    </Card>
  );
}

/* ---------------------------------------------------------- locked state -- */

/**
 * Shown while the lobby is `open`. It is deliberately NOT a live tracker: the
 * user must not be able to complete an attempt the server will refuse.
 */
function LockedState({
  lobby,
  mode,
  existingResult,
  lockAction,
}: {
  lobby: Lobby;
  mode: TrackerMode;
  existingResult?: Result | null;
  lockAction?: ReactNode;
}) {
  const seatsLeft = Math.max(0, lobby.maxMembers - lobby.members.length);

  return (
    <div className="mt-4 rounded-lg border border-dashed border-line-strong bg-surface-2 p-5">
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-info-soft text-info-text"
        >
          <IconStopwatch className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="font-medium text-ink-strong">
            The recorder opens when the lobby locks
          </p>
          <p className="mt-1 text-sm leading-relaxed text-ink-muted">
            Results aren&apos;t accepted while seats are still filling — the{" "}
            {MODE_LABEL[mode].toLowerCase()} unlocks the moment the owner locks
            this lobby.{" "}
            {seatsLeft > 0 && (
              <span className="text-ink">
                <span className="font-mono tabular-nums">{seatsLeft}</span>{" "}
                {seatsLeft === 1 ? "seat" : "seats"} still open.
              </span>
            )}
          </p>

          {existingResult && (
            <p className="mt-2 text-sm text-ink-muted">
              Standing result:{" "}
              <span className="font-mono font-semibold tabular-nums text-ink-strong">
                {formatQuantity(existingResult.value, existingResult.unit)}
              </span>
            </p>
          )}

          {lockAction && <div className="mt-4">{lockAction}</div>}
        </div>
      </div>
    </div>
  );
}

/* --------------------------------------------------- verification footer -- */

export function VerifyFooter({
  lobbyId,
  requested,
  verified,
  busy,
  onRequest,
}: {
  lobbyId: string;
  requested: boolean;
  verified: boolean;
  busy: boolean;
  onRequest: () => void;
}) {
  if (requested) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm text-success-text">
        <IconCheck className="h-4 w-4 shrink-0" />
        Verification requested — peers can vote in the verify center.
        <a
          href={`/verify?lobby=${lobbyId}`}
          className="font-medium text-brand-text underline-offset-2 hover:underline"
        >
          Open
        </a>
      </div>
    );
  }

  if (verified) {
    return (
      <div className="flex items-center gap-2 text-sm text-success-text">
        <IconShieldCheck className="h-4 w-4 shrink-0" />
        Your result is verified.
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-ink-muted">
        Ask other players to verify your result before payout.
      </p>
      <Button
        variant="outline"
        size="sm"
        onClick={onRequest}
        loading={busy}
        iconLeft={<IconShieldCheck />}
      >
        Request verification
      </Button>
    </div>
  );
}

/* ------------------------------------------------------- posted summary --- */

/** Compact confirmation strip: what you posted, and what it's worth. */
export function PostedSummary({
  result,
  potPence,
}: {
  result: Result;
  potPence: number;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-success/40 bg-success-soft/50 px-4 py-3">
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden
          className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-success text-success-fg"
        >
          <IconCheck className="h-4 w-4" />
        </span>
        <div>
          <div className="text-xs font-medium uppercase tracking-wider text-success-text">
            Your result is in
          </div>
          <div className="font-mono text-lg font-bold tabular-nums text-ink-strong">
            {formatQuantity(result.value, result.unit)}
          </div>
        </div>
      </div>
      <div className="text-right">
        <div className="text-xs font-medium uppercase tracking-wider text-ink-muted">
          Playing for
        </div>
        <Money pence={potPence} tone="pot" size="lg" weight="bold" />
      </div>
    </div>
  );
}
