"use client";

/**
 * RivalriesStrip — head-to-head records against the people you compete with
 * most. Wins are emerald, losses rose, and each row can start a fresh callout.
 *
 * "Draws" are lobbies you both lost to a third player: neither side of the
 * pairing is credited, so the record stays honest.
 */

import { Avatar, Button, Card, EmptyState, Skeleton } from "@/components/ui";
import { IconFlame, IconUsers } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import type { User } from "@/lib/types";
import { displayNameFor } from "@/components/lobby/useUsers";
import { rivalryEdge, type Rivalry } from "./stats";

export interface RivalriesStripProps {
  /** Ranked most-met first; already computed by `useSocialGraph`. */
  rivalries: Rivalry[];
  users: Record<string, User>;
  loading?: boolean;
  /** How many rivals to show (default 5). */
  max?: number;
  /** Open the callout dialog pre-targeted at this rival. */
  onCallOut?: (userId: string) => void;
  className?: string;
}

export function RivalriesStrip({
  rivalries,
  users,
  loading = false,
  max = 5,
  onCallOut,
  className,
}: RivalriesStripProps) {
  // Someone you've only ever shared an unsettled lobby with has no record yet,
  // but they're still a legitimate target — keep them, just show a dash.
  const shown = rivalries.slice(0, max);

  return (
    <Card padding="none" className={cn("overflow-hidden", className)}>
      <div className="flex items-center justify-between gap-3 border-b border-line-subtle p-4 sm:px-5">
        <div className="flex items-center gap-2">
          <IconUsers className="h-4 w-4 text-ink-muted" />
          <h2 className="font-display text-base font-bold text-ink-strong">
            Rivalries
          </h2>
        </div>
        {!loading && rivalries.length > max && (
          <span className="font-mono text-xs tabular-nums text-ink-subtle">
            top {max} of {rivalries.length}
          </span>
        )}
      </div>

      {loading ? (
        <div className="flex flex-col divide-y divide-line-subtle">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3 sm:px-5">
              <Skeleton variant="circle" width={32} height={32} />
              <div className="flex-1">
                <Skeleton width={110} height={13} />
                <Skeleton width={70} height={10} className="mt-2" />
              </div>
              <Skeleton width={52} height={18} />
            </div>
          ))}
        </div>
      ) : shown.length === 0 ? (
        <div className="p-4 sm:p-5">
          <EmptyState
            icon={<IconUsers />}
            size="sm"
            title="No rivals yet"
            description="Join a lobby and everyone you compete against shows up here with a running head-to-head record."
            action={
              <Button size="sm" href="/lobbies">
                Find a lobby
              </Button>
            }
          />
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-line-subtle">
          {shown.map((rival) => {
            const name = displayNameFor(users, rival.userId);
            const edge = rivalryEdge(rival);
            const hasRecord = rival.played > 0;

            return (
              <li
                key={rival.userId}
                className="flex items-center gap-3 px-4 py-3 sm:px-5"
              >
                <Avatar
                  name={name}
                  src={users[rival.userId]?.avatarUrl}
                  size="sm"
                />

                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-ink">
                    {name}
                  </div>
                  <div className="mt-0.5 font-mono text-xs tabular-nums text-ink-subtle">
                    {hasRecord
                      ? `${rival.played} settled`
                      : "not settled yet"}
                    {rival.draws > 0 && ` · ${rival.draws} drawn`}
                  </div>
                </div>

                {/* W–L, emerald when ahead, rose when behind. */}
                <div className="shrink-0 text-right">
                  {hasRecord ? (
                    <div className="font-mono text-base font-semibold tabular-nums">
                      <span
                        className={cn(
                          edge === "behind" ? "text-ink-subtle" : "text-success-text",
                        )}
                      >
                        {rival.wins}
                      </span>
                      <span className="mx-0.5 text-ink-subtle">–</span>
                      <span
                        className={cn(
                          edge === "ahead" ? "text-ink-subtle" : "text-danger-text",
                        )}
                      >
                        {rival.losses}
                      </span>
                    </div>
                  ) : (
                    <div className="font-mono text-base text-ink-subtle">—</div>
                  )}
                  <div
                    className={cn(
                      "text-[0.625rem] uppercase tracking-wide",
                      edge === "ahead"
                        ? "text-success-text"
                        : edge === "behind"
                          ? "text-danger-text"
                          : "text-ink-subtle",
                    )}
                  >
                    {!hasRecord
                      ? "no record"
                      : edge === "ahead"
                        ? "you lead"
                        : edge === "behind"
                          ? "they lead"
                          : "level"}
                  </div>
                </div>

                {onCallOut && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onCallOut(rival.userId)}
                    iconLeft={<IconFlame />}
                  >
                    Call out
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
