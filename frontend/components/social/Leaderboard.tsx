"use client";

/**
 * Leaderboard — the live standings board for a lobby.
 *
 * Ranks members by the challenge's win rule, and diffs each render against the
 * previous standings so a position change shows a movement arrow. The leader is
 * given the gold (pot) treatment; a settled winner is given emerald.
 *
 * This is the "live" sibling of `components/lobby/MemberList`: MemberList is the
 * static roster with stake status, this is the competitive board.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import type { SVGProps } from "react";
import { Avatar, Badge, LiveDot } from "@/components/ui";
import { IconTrophy, IconShieldCheck } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import type { Challenge, Membership, User } from "@/lib/types";
import { resultDisplay } from "@/components/lobby/meta";
import { displayNameFor } from "@/components/lobby/useUsers";
import {
  buildLeaderboard,
  snapshotRanks,
  type LeaderboardRow,
  type Movement,
} from "./stats";

export interface LeaderboardProps {
  members: Membership[];
  users: Record<string, User>;
  challenge?: Challenge;
  currentUserId?: string;
  /** Set once the lobby is settled — gets the emerald winner treatment. */
  winnerUserId?: string;
  /** Show the pulsing LIVE chip (lobby is open/locked/active). */
  live?: boolean;
  className?: string;
}

/**
 * Movement chevron. The shared icon family has no up/down arrow, so this is a
 * local 12px glyph rather than a fork of `@/components/ui/icons`.
 */
function MovementArrow({
  direction,
  ...props
}: { direction: "up" | "down" } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...props}
    >
      {direction === "up" ? (
        <path d="M12 19V5m0 0-6 6m6-6 6 6" />
      ) : (
        <path d="M12 5v14m0 0 6-6m-6 6-6-6" />
      )}
    </svg>
  );
}

const movementTone: Record<Movement, string> = {
  up: "text-success-text",
  down: "text-danger-text",
  new: "text-info-text",
  same: "text-ink-subtle",
};

function MovementIndicator({ row }: { row: LeaderboardRow }) {
  if (row.rank === null) return null;

  if (row.movement === "same") {
    // A dash keeps the column width stable so rows don't jitter as ranks move.
    return (
      <span className="w-7 shrink-0 text-center font-mono text-xs text-ink-subtle">
        –
      </span>
    );
  }

  if (row.movement === "new") {
    return (
      <span
        className={cn(
          "w-7 shrink-0 text-center font-mono text-[0.625rem] font-semibold uppercase",
          movementTone.new,
        )}
        title="First result posted"
      >
        New
      </span>
    );
  }

  const label = `Moved ${row.movement} ${row.delta} place${row.delta === 1 ? "" : "s"}`;
  return (
    <span
      className={cn(
        "flex w-7 shrink-0 items-center justify-center gap-0.5 font-mono text-xs font-semibold tabular-nums motion-safe:animate-rise",
        movementTone[row.movement],
      )}
      title={label}
    >
      <MovementArrow direction={row.movement} className="h-3 w-3" />
      {row.delta}
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function Leaderboard({
  members,
  users,
  challenge,
  currentUserId,
  winnerUserId,
  live = false,
  className,
}: LeaderboardProps) {
  const higherWins = challenge?.higherWins ?? true;

  // Previous standings, kept in a ref so diffing never triggers a re-render.
  const previousRanks = useRef<Map<string, number>>(new Map());
  const [rows, setRows] = useState<LeaderboardRow[]>(() =>
    buildLeaderboard(members, higherWins, new Map()),
  );

  // Rebuild against the last snapshot whenever results change, then re-snapshot.
  const signature = useMemo(
    () =>
      members
        .map((m) => `${m.userId}:${m.result?.value ?? ""}:${m.result?.verified ?? ""}`)
        .join("|"),
    [members],
  );

  useEffect(() => {
    const next = buildLeaderboard(members, higherWins, previousRanks.current);
    setRows(next);
    previousRanks.current = snapshotRanks(next);
    // `signature` captures the member results that affect ordering.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, higherWins]);

  const posted = rows.filter((r) => r.rank !== null).length;
  const leaderRow = rows.find((r) => r.rank === 1);
  const leaderName = leaderRow
    ? displayNameFor(users, leaderRow.member.userId)
    : null;

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Standings
          </span>
          {live && <LiveDot label="Live" size="sm" />}
        </div>
        <span className="font-mono text-xs tabular-nums text-ink-subtle">
          {posted}/{members.length} posted
        </span>
      </div>

      {/* The board reorders on every result. Announcing each row would be a
          flood, so only the current leader is spoken. */}
      {live && (
        <span className="sr-only" role="status" aria-live="polite">
          {leaderName ? `${leaderName} leads` : ""}
        </span>
      )}

      <ol className="flex flex-col gap-1.5">
        {rows.map((row) => {
          const { member, rank } = row;
          const isWinner =
            Boolean(winnerUserId) && member.userId === winnerUserId;
          const isLeader = !winnerUserId && rank === 1;
          const isYou = member.userId === currentUserId;
          const name = displayNameFor(users, member.userId);
          const user = users[member.userId];

          return (
            <li
              key={member.userId}
              className={cn(
                "flex items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors",
                isWinner
                  ? "border-success/40 bg-success-soft"
                  : isLeader
                    ? "border-pot/40 bg-pot-soft"
                    : "border-transparent bg-surface-2",
              )}
            >
              {/* Rank */}
              <span
                className={cn(
                  "w-6 shrink-0 text-center font-mono text-base font-semibold tabular-nums",
                  isWinner
                    ? "text-success-text"
                    : isLeader
                      ? "text-pot-text"
                      : rank !== null
                        ? "text-ink"
                        : "text-ink-subtle",
                )}
              >
                {rank ?? "–"}
              </span>

              <MovementIndicator row={row} />

              <Avatar
                name={user?.displayName ?? name}
                src={user?.avatarUrl}
                size="sm"
              />

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-sm font-medium text-ink">
                    {name}
                  </span>
                  {isYou && (
                    <Badge variant="brand" size="sm">
                      You
                    </Badge>
                  )}
                  {isWinner && (
                    <Badge variant="success" size="sm">
                      Winner
                    </Badge>
                  )}
                  {isLeader && (
                    <Badge variant="pot" size="sm">
                      Leader
                    </Badge>
                  )}
                </div>
                {member.result?.verified && (
                  <span className="mt-0.5 inline-flex items-center gap-0.5 text-xs text-success-text">
                    <IconShieldCheck className="h-3.5 w-3.5" />
                    Verified
                  </span>
                )}
              </div>

              <div className="shrink-0 text-right">
                <div
                  className={cn(
                    "font-mono text-lg tabular-nums",
                    isWinner
                      ? "font-semibold text-success-text"
                      : isLeader
                        ? "font-semibold text-pot-text"
                        : member.result
                          ? "text-ink-strong"
                          : "text-ink-subtle",
                  )}
                >
                  {resultDisplay(member.result)}
                </div>
                {!member.result && (
                  <div className="text-[0.625rem] uppercase tracking-wide text-ink-subtle">
                    Awaiting
                  </div>
                )}
              </div>

              {isWinner && (
                <IconTrophy
                  className="h-4 w-4 shrink-0 text-success-text"
                  aria-label="Winner"
                />
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
