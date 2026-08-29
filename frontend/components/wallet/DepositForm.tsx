"use client";

/**
 * DepositForm — the MOCK credit-card deposit.
 *
 * SAFETY (WAVE2-FEATURES.md §B): this is play money, no real charge. The full
 * card number (PAN) and CVC live only in this component's transient state while
 * the user types; they are validated client-side (Luhn + expiry + CVC length)
 * and then REDUCED to { brand, last4, expMonth, expYear }. Only that reduced
 * descriptor + the amount are sent — the PAN/CVC are never transmitted, never
 * written to storage, and are wiped from state on success.
 */

import { useMemo, useState, type FormEvent } from "react";
import { ApiError } from "@/lib/api";
import { Button, Field, Input, Money } from "@/components/ui";
import { cn, formatMoney } from "@/lib/utils";
import {
  BRAND_LABEL,
  brandCvcLength,
  detectBrand,
  digitsOnly,
  formatCardNumber,
  formatExpiry,
  validateCard,
  type CardErrors,
} from "./card";
import { formatCoins } from "./ledger";
import { walletApi, type WalletMutation } from "./wallet-api";
import { IconCreditCard, IconLock } from "./icons";

export interface DepositFormProps {
  onSuccess: (result: WalletMutation) => void;
  /** Optional secondary action rendered next to the submit button. */
  onCancel?: () => void;
  submitLabel?: string;
}

const QUICK_AMOUNTS_PENCE = [500, 1000, 2000];

interface FormErrors extends CardErrors {
  amount?: string;
}

function amountToPence(amount: string): number | null {
  const trimmed = amount.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value * 100);
}

export function DepositForm({
  onSuccess,
  onCancel,
  submitLabel = "Deposit",
}: DepositFormProps) {
  const [amount, setAmount] = useState(""); // in pounds, as typed
  const [number, setNumber] = useState("");
  const [name, setName] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvc, setCvc] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const brand = useMemo(() => detectBrand(number), [number]);
  const pencePreview = amountToPence(amount);

  const setQuickAmount = (pence: number) => {
    setAmount((pence / 100).toString());
    setErrors((e) => ({ ...e, amount: undefined }));
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const nextErrors: FormErrors = {};
    const amountPence = amountToPence(amount);
    if (amountPence === null) {
      nextErrors.amount = "Enter an amount greater than £0";
    }

    const cardResult = validateCard({ number, name, expiry, cvc });
    if (!cardResult.ok) Object.assign(nextErrors, cardResult.errors);

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || amountPence === null || !cardResult.ok) {
      return;
    }

    setSubmitting(true);
    try {
      // Only the reduced, non-sensitive card descriptor is sent — no PAN/CVC.
      const result = await walletApi.deposit({
        amountPence,
        card: cardResult.card,
      });
      // Wipe the transient sensitive fields immediately.
      setNumber("");
      setCvc("");
      setExpiry("");
      setName("");
      setAmount("");
      onSuccess(result);
    } catch (err) {
      setSubmitError(
        err instanceof ApiError
          ? err.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {/* Mock-payment notice — prominent, per the safety rule. */}
      <div className="flex items-start gap-2.5 rounded-lg border border-info/40 bg-info-soft px-3 py-2.5 text-info-text">
        <IconLock className="mt-0.5 h-4 w-4 shrink-0" />
        <div className="text-xs leading-relaxed">
          <p className="font-semibold">Mock deposit — no real money is charged.</p>
          <p className="mt-0.5 text-info-text/85">
            Your card number never leaves this device. We only keep the brand and
            last 4 digits.
          </p>
        </div>
      </div>

      {/* Amount */}
      <Field
        label="Amount"
        error={errors.amount}
        hint={
          pencePreview && !errors.amount
            ? `= ${formatCoins(pencePreview)} coins`
            : "Choose a quick amount or type your own"
        }
      >
        <Input
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          prefix="£"
          value={amount}
          invalid={Boolean(errors.amount)}
          onChange={(e) => {
            setAmount(e.target.value.replace(/[^0-9.]/g, ""));
            if (errors.amount) setErrors((x) => ({ ...x, amount: undefined }));
          }}
        />
      </Field>

      <div className="-mt-1 flex flex-wrap gap-2">
        {QUICK_AMOUNTS_PENCE.map((pence) => {
          const active = pencePreview === pence;
          return (
            <button
              key={pence}
              type="button"
              onClick={() => setQuickAmount(pence)}
              aria-pressed={active}
              className={cn(
                "rounded-full border px-3 py-1 text-sm font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
                active
                  ? "border-brand bg-brand-soft text-brand-text"
                  : "border-line-strong text-ink-muted hover:border-ink-subtle hover:text-ink",
              )}
            >
              <Money pence={pence} compact />
            </button>
          );
        })}
      </div>

      <div className="border-t border-line-subtle pt-4">
        <div className="mb-3 flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-ink-muted">
          <IconCreditCard className="h-4 w-4" />
          Mock card details
        </div>

        <div className="flex flex-col gap-4">
          {/* Card number */}
          <Field label="Card number" error={errors.number}>
            <Input
              // Non-standard name + autoComplete off so browsers don't offer a
              // real saved card for this mock form.
              name="mock-card-number"
              autoComplete="off"
              inputMode="numeric"
              placeholder="4242 4242 4242 4242"
              value={number}
              invalid={Boolean(errors.number)}
              prefix={<IconCreditCard />}
              suffix={
                brand !== "unknown" && digitsOnly(number).length >= 2 ? (
                  <span className="text-xs font-medium text-ink-muted">
                    {BRAND_LABEL[brand]}
                  </span>
                ) : undefined
              }
              onChange={(e) => {
                setNumber(formatCardNumber(e.target.value, detectBrand(e.target.value)));
                if (errors.number) setErrors((x) => ({ ...x, number: undefined }));
              }}
            />
          </Field>

          {/* Name */}
          <Field label="Name on card" error={errors.name}>
            <Input
              name="mock-card-name"
              autoComplete="off"
              placeholder="A. Runner"
              value={name}
              invalid={Boolean(errors.name)}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((x) => ({ ...x, name: undefined }));
              }}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Expiry" error={errors.expiry}>
              <Input
                name="mock-card-exp"
                autoComplete="off"
                inputMode="numeric"
                placeholder="MM / YY"
                value={expiry}
                invalid={Boolean(errors.expiry)}
                onChange={(e) => {
                  setExpiry(formatExpiry(e.target.value));
                  if (errors.expiry) setErrors((x) => ({ ...x, expiry: undefined }));
                }}
              />
            </Field>
            <Field label="CVC" error={errors.cvc}>
              <Input
                name="mock-card-cvc"
                autoComplete="off"
                inputMode="numeric"
                placeholder={brand === "amex" ? "1234" : "123"}
                value={cvc}
                invalid={Boolean(errors.cvc)}
                maxLength={brandCvcLength(brand)}
                onChange={(e) => {
                  setCvc(digitsOnly(e.target.value).slice(0, brandCvcLength(brand)));
                  if (errors.cvc) setErrors((x) => ({ ...x, cvc: undefined }));
                }}
              />
            </Field>
          </div>
        </div>
      </div>

      {submitError && (
        <p className="text-sm text-danger-text" role="alert">
          {submitError}
        </p>
      )}

      <div className="mt-1 flex flex-col gap-2 sm:flex-row-reverse">
        <Button
          type="submit"
          loading={submitting}
          fullWidth
          className="sm:flex-1"
        >
          {pencePreview
            ? `${submitLabel} ${formatMoney(pencePreview)}`
            : submitLabel}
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
