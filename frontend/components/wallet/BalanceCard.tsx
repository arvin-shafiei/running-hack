"use client";

/**
 * BalanceCard — the wallet's hero: the balance shown as coins (1 coin = 1p) with
 * a coin glyph, the £ equivalent via <Money>, and the quick deposit / withdraw
 * actions.
 */

import { Button, Card, Money } from "@/components/ui";
import { formatCoins } from "./ledger";
import { IconArrowDownLeft, IconArrowUpRight, IconCoins } from "./icons";

export interface BalanceCardProps {
  balancePence: number;
  onDeposit: () => void;
  onWithdraw: () => void;
  /** Disable actions (e.g. while a mutation is in flight). */
  busy?: boolean;
}

export function BalanceCard({
  balancePence,
  onDeposit,
  onWithdraw,
  busy = false,
}: BalanceCardProps) {
  return (
    <Card elevated padding="lg" className="relative overflow-hidden">
      <div
        className="bg-lanes pointer-events-none absolute inset-0 opacity-50 [mask-image:radial-gradient(90%_120%_at_100%_0%,black,transparent_70%)]"
        aria-hidden
      />
      <div className="relative">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-ink-muted">
          <IconCoins className="h-4 w-4 text-pot-text" />
          Coin balance
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-x-4 gap-y-1">
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-5xl font-bold tabular-nums slashed-zero tracking-tight text-ink-strong">
              {formatCoins(balancePence)}
            </span>
            <span className="font-display text-lg font-semibold text-pot-text">
              coins
            </span>
          </div>
          <span className="pb-1 text-sm text-ink-muted">
            ={" "}
            <Money pence={balancePence} tone="pot" weight="semibold" /> · play
            money
          </span>
        </div>

        <p className="mt-2 text-xs text-ink-subtle">
          1 coin = 1p. Stake coins to join lobbies — win the pot, or cash out any
          time.
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <Button
            onClick={onDeposit}
            disabled={busy}
            iconLeft={<IconArrowDownLeft />}
            className="sm:flex-1"
          >
            Add coins
          </Button>
          <Button
            variant="outline"
            onClick={onWithdraw}
            disabled={busy || balancePence <= 0}
            iconLeft={<IconArrowUpRight />}
            className="sm:flex-1"
          >
            Withdraw
          </Button>
        </div>
      </div>
    </Card>
  );
}
