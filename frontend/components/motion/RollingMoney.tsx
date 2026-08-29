"use client";

/**
 * RollingMoney — <Money> whose figure rolls when the underlying pence changes.
 * Composes the shared primitive rather than restyling it, so every Money prop
 * (tone, size, weight, compact) behaves identically.
 *
 * `aria-label` on Money always reflects the value passed in, so the announced
 * amount is the real one even mid-roll.
 */

import { Money, type MoneyProps } from "@/components/ui";
import { useCountUp } from "./useCountUp";

export function RollingMoney({ pence, ...props }: MoneyProps) {
  const rolled = useCountUp(pence);
  return <Money pence={rolled} {...props} />;
}
