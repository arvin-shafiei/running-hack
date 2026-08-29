"use client";

/**
 * StreakCard — current and best win streak, given the prominence the brief
 * asks for. Figures are derived client-side from settled lobbies (see
 * `stats.computeStreak`), so an unsettled lobby never counts.
 */

import { Badge, Card, StatTile } from "@/components/ui";
import { IconFlame, IconTrophy } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import type { StreakSummary } from "./stats";

export interface StreakCardProps {
  streak: StreakSummary;
  loading?: boolean;
  className?: string;
}

export function StreakCard({ streak, loading = false, className }: StreakCardProps) {
  const { current, best, broken, played, wins, losses } = streak;
  const onFire = current >= 2;
  const winRate = played > 0 ? Math.round((wins / played) * 100) : 0;

  return (
    <Card padding="lg" className={cn("flex flex-col gap-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Form
          </span>
          <h2 className="mt-1 font-display text-lg font-bold text-ink-strong">
            Streak
          </h2>
        </div>
        {!loading && played > 0 && (
          <Badge variant={onFire ? "brand" : broken ? "neutral" : "info"} size="sm">
            {onFire ? "On a run" : broken ? "Streak broken" : "Building"}
          </Badge>
        )}
      </div>

      {/* The hero figure — current streak, in brand lime when it's alive. */}
      <div className="flex items-end gap-5">
        <div className="flex items-baseline gap-2">
          <span
            className={cn(
              "font-mono text-6xl font-bold tabular-nums tracking-tight",
              current > 0 ? "text-brand-text" : "text-ink-subtle",
            )}
          >
            {loading ? "—" : current}
          </span>
          {onFire && (
            <IconFlame className="h-7 w-7 shrink-0 text-brand-text" aria-hidden />
          )}
        </div>
        <div className="pb-2">
          <div className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Current streak
          </div>
          <div className="mt-0.5 text-sm text-ink-muted">
            {loading
              ? "Loading your record…"
              : played === 0
                ? "No settled lobbies yet."
                : current > 0
                  ? `${current} win${current === 1 ? "" : "s"} in a row.`
                  : "Win your next one to start a run."}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 border-t border-line-subtle pt-4">
        <StatTile
          bare
          size="sm"
          label="Best"
          value={loading ? "—" : best}
          icon={<IconTrophy className="h-3.5 w-3.5" />}
          sentiment={best > 0 ? "positive" : "neutral"}
          hint={best > 0 ? "personal record" : "not set"}
        />
        <StatTile
          bare
          size="sm"
          label="Record"
          value={loading ? "—" : `${wins}–${losses}`}
          sentiment={wins > losses ? "positive" : wins < losses ? "negative" : "neutral"}
          hint={`${played} settled`}
        />
        <StatTile
          bare
          size="sm"
          label="Win rate"
          value={loading || played === 0 ? "—" : winRate}
          unit={played > 0 ? "%" : undefined}
          sentiment={winRate >= 50 ? "positive" : "neutral"}
        />
      </div>
    </Card>
  );
}
