import { cn } from "@/lib/utils";
import { Money } from "./Money";

export interface StakeMeterProps {
  /** Members whose stake is paid — fills the pot. */
  paid: number;
  /** Max members (target seats). */
  capacity: number;
  /** Per-member stake, in pence. */
  stakePence: number;
  /**
   * Members joined but not yet paid (pending). Shown as a lighter fill between
   * `paid` and `capacity`. Defaults to `paid`.
   */
  joined?: number;
  /** Heading above the meter. Defaults to "Pot". */
  label?: string;
  /** Show the pot / target money figures (default true). */
  showAmounts?: boolean;
  size?: "sm" | "md";
  className?: string;
}

/**
 * StakeMeter — visualizes a lobby's pot filling toward its target as members
 * stake in. Fills in gold (the money). Renders discrete "seats" for small
 * lobbies and a continuous bar for large ones.
 */
export function StakeMeter({
  paid,
  capacity,
  stakePence,
  joined,
  label = "Pot",
  showAmounts = true,
  size = "md",
  className,
}: StakeMeterProps) {
  const cap = Math.max(capacity, 1);
  const paidN = Math.min(Math.max(paid, 0), cap);
  const joinedN = Math.min(Math.max(joined ?? paidN, paidN), cap);

  const potPence = paidN * stakePence;
  const targetPence = cap * stakePence;
  const pct = Math.round((paidN / cap) * 100);

  const barH = size === "sm" ? "h-2.5" : "h-3.5";
  const segmented = cap <= 16;

  return (
    <div
      className={cn("flex flex-col gap-2", className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={cap}
      aria-valuenow={paidN}
      aria-label={`${label}: ${paidN} of ${cap} stakes paid`}
    >
      {showAmounts && (
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            {label}
          </span>
          <span className="flex items-baseline gap-1.5">
            <Money pence={potPence} tone="pot" size={size === "sm" ? "md" : "lg"} />
            <span className="font-mono text-xs text-ink-subtle">
              / <Money pence={targetPence} compact tone="muted" weight="medium" />
            </span>
          </span>
        </div>
      )}

      {segmented ? (
        <div className={cn("flex gap-1", barH)}>
          {Array.from({ length: cap }).map((_, i) => {
            const state =
              i < paidN ? "paid" : i < joinedN ? "pending" : "empty";
            return (
              <span
                key={i}
                className={cn(
                  "flex-1 rounded-full transition-colors duration-500 ease-out",
                  state === "paid" && "bg-pot",
                  state === "pending" && "bg-pot/35",
                  state === "empty" && "bg-surface-3",
                )}
              />
            );
          })}
        </div>
      ) : (
        <div
          className={cn(
            "relative w-full overflow-hidden rounded-full bg-surface-3",
            barH,
          )}
        >
          <span
            className="absolute inset-y-0 left-0 bg-pot/30 transition-[width] duration-500 ease-out"
            style={{ width: `${(joinedN / cap) * 100}%` }}
          />
          <span
            className="absolute inset-y-0 left-0 rounded-full bg-pot transition-[width] duration-700 ease-out"
            style={{ width: `${(paidN / cap) * 100}%` }}
          />
        </div>
      )}

      <div className="flex items-center justify-between text-xs text-ink-muted">
        <span>
          <span className="font-mono tabular-nums text-ink">{paidN}</span>
          <span className="text-ink-subtle"> / {cap} in</span>
        </span>
        <span className="font-mono tabular-nums text-ink-subtle">
          {pct}% · <Money pence={stakePence} compact tone="muted" weight="medium" />{" "}
          each
        </span>
      </div>
    </div>
  );
}
