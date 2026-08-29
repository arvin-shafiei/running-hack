"use client";

/**
 * BetSlip — stake entry for one competitor. Quick chips, a stepper, and a live
 * projection that recomputes from the pool on every keystroke AND every time
 * the pool itself moves underneath the user.
 *
 * The projection deliberately models the stake as already in the pool (see
 * `projectPayoutPence`), so it shortens as the user types. That is honest
 * pari-mutuel behaviour: quoting the pre-bet odds would overstate the return on
 * exactly the bets people care most about.
 */
import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import type { BetPool } from "@/lib/types";
import { Badge, Button, Money } from "@/components/ui";
import { Field, Input } from "@/components/ui/Field";
import { IconWallet } from "@/components/ui/icons";
import {
  STAKE_CHIPS_PENCE,
  clampStakePence,
  formatOddsBps,
  projectOddsBps,
  projectPayoutPence,
  projectProfitPence,
} from "./betting";

export interface BetSlipProps {
  runnerName: string;
  onUserId: string;
  pool: BetPool | null;
  walletPence: number;
  placing: boolean;
  onPlace: (amountPence: number) => void;
  onCancel: () => void;
}

/** Pence -> the pounds string shown in the input (e.g. 250 -> "2.50"). */
function penceToInput(pence: number): string {
  return (pence / 100).toFixed(2);
}

/** Parse a pounds string back to integer pence; NaN-safe, returns 0 on junk. */
function inputToPence(raw: string): number {
  const parsed = Number.parseFloat(raw.replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(parsed)) return 0;
  return Math.round(parsed * 100);
}

export function BetSlip({
  runnerName,
  onUserId,
  pool,
  walletPence,
  placing,
  onPlace,
  onCancel,
}: BetSlipProps) {
  // Open on the smallest chip the wallet can actually cover.
  const [raw, setRaw] = useState(() =>
    penceToInput(Math.min(STAKE_CHIPS_PENCE[0], Math.max(walletPence, 0))),
  );

  const typedPence = inputToPence(raw);
  const stakePence = clampStakePence(typedPence, walletPence);

  // Over-betting is a hard stop, not a warning: the backend rejects it anyway,
  // and letting the button stay live would promise a bet that cannot land.
  const overBalance = typedPence > walletPence;
  const belowMinimum = typedPence > 0 && typedPence < 1;
  const noFunds = walletPence <= 0;
  const canPlace = stakePence > 0 && !overBalance && !placing;

  const projection = useMemo(() => {
    if (stakePence <= 0) {
      return { payout: 0, profit: 0, oddsBps: 0 };
    }
    return {
      payout: projectPayoutPence(pool, onUserId, stakePence),
      profit: projectProfitPence(pool, onUserId, stakePence),
      oddsBps: projectOddsBps(pool, onUserId, stakePence),
    };
  }, [pool, onUserId, stakePence]);

  // Submitting via the form keeps Enter working from the input.
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!canPlace) return;
    onPlace(stakePence);
  };

  const bump = (deltaPence: number) => {
    const next = clampStakePence(Math.max(stakePence + deltaPence, 0), walletPence);
    setRaw(penceToInput(next));
  };

  return (
    <form
      onSubmit={submit}
      className="mt-3 rounded-md border border-brand/40 bg-brand-soft/40 p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-ink-strong">
          Backing <span className="text-brand-text">{runnerName}</span>
        </span>
        <span className="flex items-center gap-1.5 text-xs text-ink-muted">
          <IconWallet className="h-3.5 w-3.5" />
          <Money pence={walletPence} compact tone="muted" weight="medium" />{" "}
          available
        </span>
      </div>

      {/* Quick chips */}
      <div className="mt-3 flex flex-wrap gap-2">
        {STAKE_CHIPS_PENCE.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={chip > walletPence}
            onClick={() => setRaw(penceToInput(chip))}
            className="inline-flex h-8 items-center rounded-full border border-line-strong bg-surface-2 px-3 font-mono text-xs font-semibold tabular-nums text-ink transition-colors hover:border-brand hover:text-brand-text disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-line-strong disabled:hover:text-ink"
          >
            <Money pence={chip} compact />
          </button>
        ))}
        <button
          type="button"
          disabled={noFunds}
          onClick={() => setRaw(penceToInput(walletPence))}
          className="inline-flex h-8 items-center rounded-full border border-line-strong bg-surface-2 px-3 text-xs font-semibold uppercase tracking-wide text-ink transition-colors hover:border-brand hover:text-brand-text disabled:cursor-not-allowed disabled:opacity-40"
        >
          Max
        </button>
      </div>

      {/* Stepper */}
      <div className="mt-3 flex items-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Decrease stake by £1"
          disabled={stakePence <= 0}
          onClick={() => bump(-100)}
          className="h-11 w-11 shrink-0 text-lg"
        >
          −
        </Button>
        <Field
          label="Stake"
          className="flex-1"
          error={
            overBalance
              ? "That's more than your wallet holds."
              : belowMinimum
                ? "Minimum stake is 1p."
                : undefined
          }
        >
          <Input
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            inputMode="decimal"
            autoComplete="off"
            prefix="£"
            className="font-mono tabular-nums"
          />
        </Field>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Increase stake by £1"
          disabled={stakePence >= walletPence}
          onClick={() => bump(100)}
          className="h-11 w-11 shrink-0 text-lg"
        >
          +
        </Button>
      </div>

      {/* Live projection */}
      <div
        className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-surface-2 px-3.5 py-3"
        role="status"
        aria-live="polite"
      >
        <div>
          <div className="text-[0.6875rem] font-medium uppercase tracking-wider text-ink-muted">
            You&apos;d win
          </div>
          <div className="mt-0.5 flex items-baseline gap-2">
            <Money
              pence={projection.payout}
              tone="pot"
              size="lg"
              weight="bold"
            />
            {projection.profit > 0 && (
              <span className="font-mono text-xs tabular-nums text-success-text">
                +<Money pence={projection.profit} compact />
              </span>
            )}
          </div>
        </div>
        <Badge variant="pot" size="sm" mono>
          {formatOddsBps(projection.oddsBps)}
        </Badge>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-ink-subtle">
        Pari-mutuel — the pool is split between everyone backing the winner, so
        this figure moves until the lobby locks.
      </p>

      <div className="mt-3 flex gap-2">
        <Button
          type="submit"
          fullWidth
          loading={placing}
          disabled={!canPlace}
        >
          {stakePence > 0 ? (
            <>
              Place <Money pence={stakePence} weight="semibold" /> bet
            </>
          ) : (
            "Place bet"
          )}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={placing}>
          Cancel
        </Button>
      </div>

      {noFunds && (
        <p className="mt-2 text-xs text-danger-text">
          Your wallet is empty —{" "}
          <a
            href="/wallet/deposit"
            className="font-medium underline underline-offset-2"
          >
            top up
          </a>{" "}
          to bet.
        </p>
      )}
    </form>
  );
}
