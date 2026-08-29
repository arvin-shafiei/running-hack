"use client";

/**
 * MyBets — the viewer's position on one lobby. Open bets show a LIVE projected
 * return that moves with the pool; resolved bets show realised P&L.
 *
 * Open and resolved are visually distinct on purpose: a projection is a moving
 * estimate and must never be mistaken for money already banked.
 */
import type { Bet, BetPool, User } from "@/lib/types";
import { Badge, Button, Money, StatTile } from "@/components/ui";
import { displayNameFor } from "./useUsers";
import {
  betStatusLabel,
  betStatusVariant,
  formatOddsBps,
  liveReturnPence,
  lobbyPosition,
  realisedNetPence,
} from "./betting";

export interface MyBetsProps {
  bets: Bet[];
  pool: BetPool | null;
  users: Record<string, User>;
  /** Bets can only be pulled while the lobby is still open. */
  cancellable: boolean;
  /** Id of the bet currently being cancelled, if any. */
  cancellingId: string | null;
  onCancel: (betId: string) => void;
}

export function MyBets({
  bets,
  pool,
  users,
  cancellable,
  cancellingId,
  onCancel,
}: MyBetsProps) {
  if (bets.length === 0) return null;

  const position = lobbyPosition(bets, pool);
  const { openBets, resolvedBets } = position;

  return (
    <div className="mt-5 border-t border-line-subtle pt-4">
      <div className="flex items-baseline justify-between gap-3">
        <h4 className="text-xs font-medium uppercase tracking-wider text-ink-muted">
          Your bets
        </h4>
        <span className="font-mono text-xs tabular-nums text-ink-subtle">
          {bets.length}
        </span>
      </div>

      {/* Position summary */}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <StatTile
          size="sm"
          label="At risk"
          value={<Money pence={position.atRiskPence} />}
        />
        <StatTile
          size="sm"
          label="Projected"
          live
          value={<Money pence={position.projectedReturnPence} tone="pot" />}
          hint={openBets.length > 0 ? "if your picks win" : "no open bets"}
        />
        {resolvedBets.length > 0 && (
          <StatTile
            size="sm"
            label="Realised"
            value={
              <Money pence={position.realisedNetPence} signed tone="auto" />
            }
            sentiment={
              position.realisedNetPence > 0
                ? "positive"
                : position.realisedNetPence < 0
                  ? "negative"
                  : "neutral"
            }
          />
        )}
      </div>

      {/* Individual bets */}
      <ul className="mt-3 flex flex-col gap-2">
        {[...openBets, ...resolvedBets].map((bet) => {
          const name = displayNameFor(users, bet.onUserId);
          const open = bet.status === "open";
          const projected = liveReturnPence(bet, pool);
          const net = realisedNetPence(bet);

          return (
            <li
              key={bet.id}
              className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-md border border-line bg-surface-2 px-3.5 py-2.5"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium text-ink-strong">
                    {name}
                  </span>
                  <Badge variant={betStatusVariant(bet.status)} size="sm" mono>
                    {betStatusLabel(bet.status)}
                  </Badge>
                </div>
                <div className="mt-0.5 font-mono text-xs tabular-nums text-ink-muted">
                  <Money pence={bet.amountPence} compact tone="muted" /> staked
                  {!open && bet.oddsBps > 0 && ` · ${formatOddsBps(bet.oddsBps)}`}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="text-[0.625rem] font-medium uppercase tracking-wider text-ink-subtle">
                    {open ? "Projected" : "Returned"}
                  </div>
                  {open ? (
                    <Money pence={projected} tone="pot" weight="semibold" />
                  ) : (
                    <div className="flex items-baseline gap-1.5">
                      <Money pence={bet.payoutPence} weight="semibold" />
                      <span className="font-mono text-xs tabular-nums">
                        <Money pence={net} signed tone="auto" compact />
                      </span>
                    </div>
                  )}
                </div>

                {open && cancellable && (
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={cancellingId === bet.id}
                    onClick={() => onCancel(bet.id)}
                  >
                    Pull
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
