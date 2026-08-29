"use client";

/**
 * TransactionList / TransactionRow — the wallet ledger. Each row shows the
 * transaction type (as a Badge), a signed Money amount (green credit / red
 * debit), and a timestamp. Newest first; EmptyState when there are none.
 */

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

export function TransactionRow({ tx }: { tx: Transaction }) {
  const variant = txVariant(tx.type);
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <span
        className={cn(
          "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full [&>svg]:h-[1.125rem] [&>svg]:w-[1.125rem]",
          MEDALLION[variant],
        )}
        aria-hidden
      >
        {txIcon(tx.type)}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <Badge variant={variant} size="sm">
            {txLabel(tx.type)}
          </Badge>
          {tx.lobbyId && (
            <span className="truncate text-xs text-ink-subtle">
              Lobby&nbsp;·&nbsp;{tx.lobbyId.slice(0, 8)}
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

      <Money
        pence={tx.amountPence}
        signed
        tone="auto"
        weight="semibold"
        className="shrink-0"
      />
    </li>
  );
}

export interface TransactionListProps {
  transactions: Transaction[];
  /** Rendered as the primary action in the empty state. */
  emptyAction?: ReactNode;
  className?: string;
}

export function TransactionList({
  transactions,
  emptyAction,
  className,
}: TransactionListProps) {
  if (transactions.length === 0) {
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
    <ul className={cn("divide-y divide-line-subtle", className)}>
      {newestFirst(transactions).map((tx) => (
        <TransactionRow key={tx.id} tx={tx} />
      ))}
    </ul>
  );
}
