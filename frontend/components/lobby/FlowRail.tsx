"use client";

/**
 * FlowRail — the "what do I do now?" bar that sits directly under the lobby
 * header. It is the loudest thing on the page by design: one step indicator,
 * one headline, one primary action.
 *
 * It renders from a `FlowState` (see flow.ts) and never derives status itself,
 * so the instruction it prints and the button it offers can't disagree with the
 * panels below it.
 */
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Money } from "@/components/ui";
import {
  IconArrowRight,
  IconCheck,
  IconShieldCheck,
  IconStopwatch,
  IconTarget,
  IconTrophy,
  IconWallet,
} from "@/components/ui/icons";
import { FLOW_STAGES, STAGE_LABEL, type FlowState } from "./flow";

/* --------------------------------------------------------- step indicator -- */

/**
 * Four dots + labels. The current stage is filled in the accent that matches
 * its meaning (lime = act, gold = money), completed stages read as done, and
 * future stages recede. `aria-current` marks the live step for screen readers.
 */
export function FlowSteps({
  stageIndex,
  tone,
  className,
}: {
  /** Index into FLOW_STAGES — everything before it reads as done. */
  stageIndex: number;
  tone: RailTone;
  className?: string;
}) {
  return (
    <ol
      className={cn("flex flex-wrap items-center gap-x-1.5 gap-y-2", className)}
      aria-label="Lobby progress"
    >
      {FLOW_STAGES.map((s, i) => {
        const done = i < stageIndex;
        const current = i === stageIndex;
        return (
          <li key={s} className="flex items-center gap-1.5">
            <span
              aria-current={current ? "step" : undefined}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
                current && CURRENT_STEP_CLASS[tone],
                done && "bg-success-soft text-success-text",
                !done && !current && "text-ink-subtle",
              )}
            >
              <span
                className={cn(
                  "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold tabular-nums",
                  current && CURRENT_PIP_CLASS[tone],
                  done && "bg-success text-success-fg",
                  !done && !current && "border border-line-strong text-ink-subtle",
                )}
              >
                {done ? <IconCheck className="h-2.5 w-2.5" /> : i + 1}
              </span>
              {STAGE_LABEL[s]}
              <span className="sr-only">
                {done ? " — complete" : current ? " — current step" : " — upcoming"}
              </span>
            </span>
            {i < FLOW_STAGES.length - 1 && (
              <span
                aria-hidden
                className={cn(
                  "h-px w-3 sm:w-5",
                  done ? "bg-success/50" : "bg-line",
                )}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

/* -------------------------------------------------------------------- rail -- */

/** Which accent the rail wears — matched to what the step means. */
export type RailTone = "brand" | "pot" | "success" | "info" | "danger";

const CURRENT_STEP_CLASS: Record<RailTone, string> = {
  brand: "bg-brand-soft text-brand-text",
  pot: "bg-pot-soft text-pot-text",
  success: "bg-success-soft text-success-text",
  info: "bg-info-soft text-info-text",
  danger: "bg-danger-soft text-danger-text",
};

const CURRENT_PIP_CLASS: Record<RailTone, string> = {
  brand: "bg-brand text-brand-fg",
  pot: "bg-pot text-pot-fg",
  success: "bg-success text-success-fg",
  info: "bg-info text-info-fg",
  danger: "bg-danger text-danger-fg",
};

const RAIL_FRAME: Record<RailTone, string> = {
  brand: "border-brand/40 bg-brand-soft/40",
  pot: "border-pot/40 bg-pot-soft/40",
  success: "border-success/40 bg-success-soft/40",
  info: "border-info/40 bg-info-soft/40",
  danger: "border-danger/40 bg-danger-soft/40",
};

const RAIL_BADGE: Record<RailTone, string> = {
  brand: "bg-brand text-brand-fg",
  pot: "bg-pot text-pot-fg",
  success: "bg-success text-success-fg",
  info: "bg-info text-info-fg",
  danger: "bg-danger text-danger-fg",
};

/** Per-step presentation: accent + the glyph that leads the headline. */
export function railToneFor(flow: FlowState): RailTone {
  switch (flow.step) {
    case "record":
      return "brand";
    case "join":
    case "signIn":
      return "brand";
    case "ownerShouldLock":
      return "brand";
    case "ownerShouldSettle":
    case "won":
      return "pot";
    case "waitingForOthers":
    case "waitingForLock":
    case "waitingForSettle":
      return "info";
    case "settledSpectator":
    case "lost":
      return "info";
    case "joinBlockedFunds":
    case "cancelled":
      return "danger";
    case "joinBlockedFull":
    case "spectate":
    default:
      return "info";
  }
}

function railIconFor(flow: FlowState) {
  switch (flow.step) {
    case "record":
      return <IconTarget className="h-5 w-5" />;
    case "won":
    case "ownerShouldSettle":
      return <IconTrophy className="h-5 w-5" />;
    case "joinBlockedFunds":
      return <IconWallet className="h-5 w-5" />;
    case "waitingForLock":
    case "waitingForOthers":
    case "waitingForSettle":
      return <IconStopwatch className="h-5 w-5" />;
    case "signIn":
      return <IconShieldCheck className="h-5 w-5" />;
    default:
      return <IconArrowRight className="h-5 w-5" />;
  }
}

export interface FlowRailProps {
  flow: FlowState;
  /** The pot at stake, in pence — shown as the reason to act. */
  potPence: number;
  /** The primary action for this step. Omit when the step is a pure wait. */
  action?: ReactNode;
  /** Optional progress meter (e.g. "3 of 5 have posted"). */
  progress?: ReactNode;
}

export function FlowRail({ flow, potPence, action, progress }: FlowRailProps) {
  const tone = railToneFor(flow);

  return (
    <section
      aria-label="What to do now"
      className={cn(
        "mt-6 rounded-lg border p-4 sm:p-5",
        RAIL_FRAME[tone],
      )}
    >
      <FlowSteps stageIndex={flow.stageIndex} tone={tone} />

      <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden
            className={cn(
              "mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
              RAIL_BADGE[tone],
            )}
          >
            {railIconFor(flow)}
          </span>
          <div className="min-w-0">
            {/* role=status so the instruction is announced when the step changes */}
            <p
              role="status"
              className="text-balance font-display text-lg font-bold leading-snug text-ink-strong"
            >
              {flow.headline}
            </p>
            <p className="mt-0.5 text-pretty text-sm leading-relaxed text-ink-muted">
              {flow.detail}
            </p>
            {progress && <div className="mt-3">{progress}</div>}
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-stretch gap-2 lg:items-end">
          {action}
          {!flow.isTerminal && potPence > 0 && (
            <p className="text-center text-xs text-ink-muted lg:text-right">
              Pot on the line{" "}
              <Money pence={potPence} tone="pot" weight="semibold" />
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- progress -- */

/**
 * "3 of 5 have posted" with a filling bar. Used wherever the honest answer is
 * "wait" — a wait with visible progress is never a blank stare.
 */
export function PostedProgress({
  posted,
  field,
  waitingOn,
}: {
  posted: number;
  field: number;
  /** Display names of members who still owe a result. */
  waitingOn?: string[];
}) {
  const pct = field > 0 ? Math.round((posted / field) * 100) : 0;
  const label = `${posted} of ${field} ${field === 1 ? "has" : "have"} posted`;

  return (
    <div className="w-full max-w-sm">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-xs font-medium uppercase tracking-wider text-ink-muted">
          Results in
        </span>
        <span className="font-mono text-sm font-semibold tabular-nums text-ink-strong">
          {posted}/{field}
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={posted}
        aria-valuemin={0}
        aria-valuemax={field}
        aria-label={label}
        className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-3"
      >
        <div
          className="h-full rounded-full bg-brand transition-[width] duration-500 ease-out motion-reduce:transition-none"
          style={{ width: `${pct}%` }}
        />
      </div>
      {waitingOn && waitingOn.length > 0 && (
        <p className="mt-1.5 truncate text-xs text-ink-subtle">
          Waiting on {waitingOn.slice(0, 3).join(", ")}
          {waitingOn.length > 3 ? ` +${waitingOn.length - 3} more` : ""}
        </p>
      )}
    </div>
  );
}
