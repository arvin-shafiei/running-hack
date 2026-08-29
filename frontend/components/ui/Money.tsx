import type { HTMLAttributes } from "react";
import { cn, currencySymbol, formatMoney } from "@/lib/utils";

type Tone = "inherit" | "pot" | "success" | "danger" | "muted" | "auto";
type Size = "inherit" | "sm" | "md" | "lg" | "xl" | "2xl";
type Weight = "normal" | "medium" | "semibold" | "bold";

export interface MoneyProps
  extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  /** Amount in integer pence (never a float). */
  pence: number;
  /** Drop trailing `.00` (e.g. 1500 -> "£15"). */
  compact?: boolean;
  /** Show a leading "+" on positive amounts (ledger view). */
  signed?: boolean;
  currency?: string;
  tone?: Tone;
  size?: Size;
  weight?: Weight;
  /** Dim the decimal part for a scoreboard-style read (default true). */
  dimSubunit?: boolean;
}

const tones: Record<Tone, string> = {
  inherit: "",
  pot: "text-pot-text",
  success: "text-success-text",
  danger: "text-danger-text",
  muted: "text-ink-muted",
  auto: "",
};

const sizes: Record<Size, string> = {
  inherit: "",
  sm: "text-sm",
  md: "text-base",
  lg: "text-2xl",
  xl: "text-4xl",
  "2xl": "text-6xl",
};

const weights: Record<Weight, string> = {
  normal: "font-normal",
  medium: "font-medium",
  semibold: "font-semibold",
  bold: "font-bold",
};

/**
 * Money — renders integer pence as a currency string with tabular monospace
 * figures (e.g. `1500` -> `£15.00`). Use everywhere money is shown so stakes,
 * pots and ledgers line up column-perfect.
 */
export function Money({
  pence,
  compact = false,
  signed = false,
  currency = "GBP",
  tone = "inherit",
  size = "inherit",
  weight = "semibold",
  dimSubunit = true,
  className,
  ...props
}: MoneyProps) {
  const full = formatMoney(pence, { compact, signed, currency });
  const resolvedTone =
    tone === "auto"
      ? pence < 0
        ? "text-danger-text"
        : "text-success-text"
      : tones[tone];

  // Split "£15.50" into head ("£15") and subunit (".50") to dim the decimals.
  const symbol = currencySymbol(currency);
  const dotIndex = full.lastIndexOf(".");
  const hasSubunit = dotIndex > full.indexOf(symbol);
  const head = hasSubunit ? full.slice(0, dotIndex) : full;
  const sub = hasSubunit ? full.slice(dotIndex) : "";

  return (
    <span
      className={cn(
        "font-mono tabular-nums tracking-tight",
        weights[weight],
        sizes[size],
        resolvedTone,
        className,
      )}
      aria-label={full}
      {...props}
    >
      <span aria-hidden="true">{head}</span>
      {sub && (
        <span aria-hidden="true" className={cn(dimSubunit && "opacity-60")}>
          {sub}
        </span>
      )}
    </span>
  );
}
