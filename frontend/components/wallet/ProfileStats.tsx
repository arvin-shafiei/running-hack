"use client";

/**
 * ProfileStats — the "record" panel: what the player has actually earned.
 *
 * Figures are large and mono because the point is that they are countable and
 * checkable, not decorative. Net P&L is the only figure that carries sentiment
 * colour; everything else stays neutral so the one number that means "am I up
 * or down" is unmistakable.
 */

import { Card, LiveDot, Money, StatTile } from "@/components/ui";
import { IconFlame, IconTarget, IconTrophy } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import type { Lobby, Transaction } from "@/lib/types";
import { RollingMoney, useCountUp } from "@/components/motion";
import { computeProfileStats, recentOutcomes } from "./stats";

export interface ProfileStatsProps {
  transactions: Transaction[];
  /** The viewer's lobbies — the source of truth for settled outcomes. */
  lobbies: Lobby[] | null;
  userId: string | undefined;
}

export function ProfileStats({
  transactions,
  lobbies,
  userId,
}: ProfileStatsProps) {
  const stats = computeProfileStats(transactions, lobbies, userId);
  const form = recentOutcomes(lobbies, userId, 10);

  const played = useCountUp(stats.played);
  const won = useCountUp(stats.won);
  const rate = useCountUp(stats.winRatePct ?? 0);

  // Money has moved even before anything settles, so the panel is worth showing
  // as soon as there's a stake — it just leads with the in-flight line instead.
  const hasRecord = stats.played > 0;
  const hasActivity = hasRecord || stats.stakedPence > 0;

  return (
    <Card padding="none" className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-subtle px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <IconTrophy className="h-4 w-4 text-pot-text" />
          <h2 className="font-display text-base font-bold text-ink-strong">
            Your record
          </h2>
        </div>
        {stats.currentStreak > 1 && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand-text">
            <IconFlame className="h-3.5 w-3.5" />
            <span className="font-mono tabular-nums">
              {stats.currentStreak}
            </span>{" "}
            win streak
          </span>
        )}
      </div>

      {!hasActivity ? (
        <div className="px-4 py-8 text-center sm:px-5">
          <p className="text-sm text-ink-muted">
            No lobbies played yet. Your win rate, streak and net position show up
            here after your first settled pot.
          </p>
        </div>
      ) : (
        <>
          {/* Headline: net position. The one figure with sentiment. */}
          <div className="relative overflow-hidden border-b border-line-subtle px-4 py-5 sm:px-5">
            <div
              aria-hidden
              className="bg-lanes pointer-events-none absolute inset-0 opacity-40 [mask-image:linear-gradient(to_right,black,transparent_75%)]"
            />
            <div className="relative">
              <span className="text-[0.6875rem] font-medium uppercase tracking-wider text-ink-muted">
                Net position
              </span>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <RollingMoney
                  pence={stats.netPence}
                  signed
                  tone="auto"
                  size="xl"
                  weight="bold"
                />
                <span className="text-sm text-ink-subtle">
                  <Money pence={stats.wonPence} compact tone="muted" /> won ·{" "}
                  <Money pence={stats.stakedPence} compact tone="muted" /> staked
                </span>
              </div>
              {/* Open stakes are money out with no result yet — saying so stops
                  the negative net reading as a run of losses. */}
              {stats.inFlight > 0 && (
                <p className="mt-1.5 text-xs text-ink-subtle">
                  <span className="font-mono tabular-nums">
                    {stats.inFlight}
                  </span>{" "}
                  {stats.inFlight === 1 ? "lobby" : "lobbies"} still in play —
                  those stakes haven&apos;t been decided yet.
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
            <StatTile
              label="Settled"
              value={hasRecord ? played : "—"}
              icon={<IconTarget className="h-3.5 w-3.5" />}
              hint={stats.inFlight > 0 ? `${stats.inFlight} in play` : undefined}
              bare
              className="bg-surface p-4"
            />
            <StatTile
              label="Won"
              value={hasRecord ? won : "—"}
              sentiment={stats.won > 0 ? "positive" : "neutral"}
              bare
              className="bg-surface p-4"
            />
            <StatTile
              label="Win rate"
              value={stats.winRatePct === null ? "—" : rate}
              unit={stats.winRatePct === null ? undefined : "%"}
              bare
              className="bg-surface p-4"
            />
            <StatTile
              label="Best win"
              value={
                stats.biggestWinPence > 0 ? (
                  <Money pence={stats.biggestWinPence} compact tone="pot" />
                ) : (
                  "—"
                )
              }
              hint={
                stats.bestStreak > 0
                  ? `best streak ${stats.bestStreak}`
                  : undefined
              }
              bare
              className="bg-surface p-4"
            />
          </div>

          {form.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3.5 sm:px-5">
              <span className="text-[0.6875rem] font-medium uppercase tracking-wider text-ink-muted">
                Recent form
              </span>
              {/* Newest is leftmost, matching how the ledger reads. */}
              <ol className="flex items-center gap-1" aria-label="Recent results, newest first">
                {form.map((outcome, i) => (
                  <li
                    key={i}
                    className={cn(
                      "inline-flex h-5 w-5 items-center justify-center rounded-sm font-mono text-[0.625rem] font-bold",
                      outcome === "win"
                        ? "bg-success-soft text-success-text"
                        : "bg-surface-3 text-ink-subtle",
                    )}
                    title={outcome === "win" ? "Won" : "Lost"}
                  >
                    {outcome === "win" ? "W" : "L"}
                  </li>
                ))}
              </ol>
              {stats.currentStreak > 0 && (
                <LiveDot
                  variant="success"
                  size="sm"
                  label={`${stats.currentStreak} in a row`}
                />
              )}
            </div>
          )}
        </>
      )}
    </Card>
  );
}
