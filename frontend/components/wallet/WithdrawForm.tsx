"use client";

/**
 * WithdrawForm — cash coins back out. Guards amount ≤ balance client-side, and
 * still handles the backend's 400 `bad_request` overdraw error defensively.
 */

import { useState, type FormEvent } from "react";
import { ApiError } from "@/lib/api";
import { Button, Field, Input, Money } from "@/components/ui";
import { cn } from "@/lib/utils";
import { formatCoins } from "./ledger";
import { walletApi, type WalletMutation } from "./wallet-api";
import { IconArrowUpRight } from "./icons";

export interface WithdrawFormProps {
  balancePence: number;
  onSuccess: (result: WalletMutation) => void;
  onCancel?: () => void;
}

function amountToPence(amount: string): number | null {
  const trimmed = amount.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value * 100);
}

export function WithdrawForm({
  balancePence,
  onSuccess,
  onCancel,
}: WithdrawFormProps) {
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const pencePreview = amountToPence(amount);
  const exceeds = pencePreview !== null && pencePreview > balancePence;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const amountPence = amountToPence(amount);
    if (amountPence === null) {
      setError("Enter an amount greater than £0");
      return;
    }
    if (amountPence > balancePence) {
      setError("You can't withdraw more than your balance");
      return;
    }
    setError(null);

    setSubmitting(true);
    try {
      const result = await walletApi.withdraw({ amountPence });
      setAmount("");
      onSuccess(result);
    } catch (err) {
      if (err instanceof ApiError) {
        // 400 bad_request = overdraw guard on the backend.
        setSubmitError(
          err.status === 400 || err.code === "bad_request"
            ? err.message || "Amount exceeds your balance"
            : err.message,
        );
      } else {
        setSubmitError("Something went wrong. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <div className="flex items-center justify-between rounded-lg border border-line bg-surface-2 px-3 py-2.5 text-sm">
        <span className="text-ink-muted">Available</span>
        <span>
          <span className="font-mono font-semibold tabular-nums text-ink">
            {formatCoins(balancePence)}
          </span>{" "}
          <span className="text-ink-subtle">coins</span>
          <span className="ml-2 text-ink-subtle">
            (<Money pence={balancePence} compact tone="pot" size="sm" />)
          </span>
        </span>
      </div>

      <Field
        label="Amount to withdraw"
        error={error ?? undefined}
        hint={
          pencePreview && !error
            ? `= ${formatCoins(pencePreview)} coins`
            : "Coins are returned to you as play money"
        }
      >
        <Input
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          prefix="£"
          value={amount}
          invalid={Boolean(error) || exceeds}
          onChange={(e) => {
            setAmount(e.target.value.replace(/[^0-9.]/g, ""));
            if (error) setError(null);
          }}
        />
      </Field>

      <div className="-mt-1">
        <button
          type="button"
          onClick={() => {
            setAmount((balancePence / 100).toString());
            setError(null);
          }}
          disabled={balancePence <= 0}
          className={cn(
            "rounded-full border border-line-strong px-3 py-1 text-sm font-medium text-ink-muted transition-colors hover:border-ink-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:opacity-50",
          )}
        >
          Withdraw all
        </button>
      </div>

      {submitError && (
        <p className="text-sm text-danger-text" role="alert">
          {submitError}
        </p>
      )}

      <div className="mt-1 flex flex-col gap-2 sm:flex-row-reverse">
        <Button
          type="submit"
          variant="primary"
          loading={submitting}
          disabled={exceeds}
          iconLeft={<IconArrowUpRight />}
          fullWidth
          className="sm:flex-1"
        >
          Withdraw
        </Button>
        {onCancel && (
          <Button
            type="button"
            variant="ghost"
            onClick={onCancel}
            disabled={submitting}
          >
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
