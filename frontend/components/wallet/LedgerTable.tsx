"use client";

/**
 * LedgerTable — the wallet ledger as an auditable statement.
 *
 * Trust here comes from arithmetic the reader can check: every row shows the
 * signed movement AND the balance it produced, so running a finger down the
 * column proves the balance. The running balance is reconstructed backwards
 * from the authoritative current balance (the newest row must equal it), which
 * means it stays correct even though the API returns no per-row balance.
 *
 * Ins are emerald, outs are rose — the same pair used for wins and forfeits
 * everywhere else in the product.
 */

import { useMemo } from "react";
import type { ReactNode } from "react";
import { Badge, EmptyState, Money } from "@/components/ui";
import { IconTrophy } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import type { BadgeVariant } from "@/components/ui";
import type { Transaction } from "@/lib/types";
import {
  formatTimestamp,
  newestFirst,
  txLabel,
  txVariant,
  type LedgerTxType,
} from "./ledger";
import {
  IconArrowDownLeft,
  IconArrowUpRight,
  IconCoins,
  IconReceipt,
} from "./icons";

const MEDALLION: Record<BadgeVariant, string> = {
  brand: "bg-brand-soft text-brand-text",
  success: "bg-success-soft text-success-text",
  pot: "bg-pot-soft text-pot-text",
  neutral: "bg-surface-3 text-ink-muted",
  info: "bg-info-soft text-info-text",
  danger: "bg-danger-soft text-danger-text",
};

function txIcon(type: Transaction["type"]): ReactNode {
  switch (type as LedgerTxType) {
    case "deposit":
    case "refund":
      return <IconArrowDownLeft />;
    case "withdrawal":
      return <IconArrowUpRight />;
    case "payout":
      return <IconTrophy />;
    case "stake":
      return <IconCoins />;
    default:
      return <IconReceipt />;
  }
}

interface LedgerRow {
  tx: Transaction;
  /** Balance immediately AFTER this transaction settled. */
  balanceAfter: number;
}

/**
 * Walk newest→oldest subtracting each movement, so row[0].balanceAfter is
 * exactly `currentBalancePence` and each earlier row is the balance before the
 * row above it.
 */
export function buildLedgerRows(
  transactions: Transaction[],
  currentBalancePence: number,
): LedgerRow[] {
  const ordered = newestFirst(transactions);
  const rows: LedgerRow[] = [];
  let running = currentBalancePence;
  for (const tx of ordered) {
    rows.push({ tx, balanceAfter: running });
    running -= tx.amountPence;
  }
  return rows;
}

export interface LedgerTableProps {
  transactions: Transaction[];
  /** Authoritative current balance, in integer pence. */
  balancePence: number;
  emptyAction?: ReactNode;
  className?: string;
}

export function LedgerTable({
  transactions,
  balancePence,
  emptyAction,
  className,
}: LedgerTableProps) {
  const rows = useMemo(
    () => buildLedgerRows(transactions, balancePence),
    [transactions, balancePence],
  );

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={<IconReceipt />}
        title="No transactions yet"
        description="Your deposits, withdrawals, stakes and payouts will show up here."
        action={emptyAction}
        size="sm"
        className={className}
      />
    );
  }

  return (
    /* The statement is a real table so the balance column is announced with its
       header. It scrolls inside its own box rather than widening the page. */
    <div className={cn("w-full overflow-x-auto", className)}>
      <table className="w-full min-w-[34rem] border-collapse text-left">
        <caption className="sr-only">
          Wallet transactions, newest first, with the running balance after each.
        </caption>
        <thead>
          <tr className="border-b border-line-subtle">
            <th
              scope="col"
              className="px-4 py-2.5 text-[0.625rem] font-medium uppercase tracking-wider text-ink-subtle"
            >
              Entry
            </th>
            <th
              scope="col"
              className="px-4 py-2.5 text-right text-[0.625rem] font-medium uppercase tracking-wider text-ink-subtle"
            >
              In / out
            </th>
            <th
              scope="col"
              className="px-4 py-2.5 text-right text-[0.625rem] font-medium uppercase tracking-wider text-ink-subtle"
            >
              Balance
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line-subtle">
          {rows.map(({ tx, balanceAfter }) => {
            const variant = txVariant(tx.type);
            const isIn = tx.amountPence >= 0;
            return (
              <tr
                key={tx.id}
                className="transition-colors duration-150 hover:bg-surface-2"
              >
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full [&>svg]:h-[1.125rem] [&>svg]:w-[1.125rem]",
                        MEDALLION[variant],
                      )}
                      aria-hidden
                    >
                      {txIcon(tx.type)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={variant} size="sm">
                          {txLabel(tx.type)}
                        </Badge>
                        {tx.lobbyId && (
                          <span className="truncate font-mono text-[0.625rem] text-ink-subtle">
                            {tx.lobbyId.slice(0, 8)}
                          </span>
                        )}
                      </div>
                      <time
                        dateTime={tx.createdAt}
                        className="mt-1 block text-xs text-ink-subtle"
                      >
                        {formatTimestamp(tx.createdAt)}
                      </time>
                    </div>
                  </div>
                </td>

                <td className="whitespace-nowrap px-4 py-3 text-right">
                  <span className="inline-flex items-center justify-end gap-1.5">
                    <span
                      aria-hidden
                      className={cn(
                        "inline-block h-1.5 w-1.5 shrink-0 rounded-full",
                        isIn ? "bg-success" : "bg-danger",
                      )}
                    />
                    <Money
                      pence={tx.amountPence}
                      signed
                      tone="auto"
                      weight="semibold"
                    />
                  </span>
                </td>

                {/* Running balance: deliberately neutral-toned. Only the
                    movement carries sentiment; the balance is just a fact. */}
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  <Money
                    pence={balanceAfter}
                    weight="medium"
                    className="text-ink-muted"
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
