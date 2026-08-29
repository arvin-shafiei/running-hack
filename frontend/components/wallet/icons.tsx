/**
 * Wallet-local icons — same authored family as `@/components/ui/icons`
 * (24×24 grid, 1.75 stroke, currentColor, round caps/joins). Colocated here so
 * the wallet feature has the coin / card / flow glyphs it needs without editing
 * the shared (frozen) icon set. Never substitute emoji or unicode glyphs.
 */
import type { SVGProps } from "react";

export interface IconProps extends SVGProps<SVGSVGElement> {
  size?: number;
}

function Base({
  size,
  children,
  ...props
}: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

/** A stack of coins — the coin glyph for the balance. */
export const IconCoins = (p: IconProps) => (
  <Base {...p}>
    <ellipse cx="8.5" cy="6.5" rx="5.5" ry="2.5" />
    <path d="M3 6.5v4c0 1.38 2.46 2.5 5.5 2.5s5.5-1.12 5.5-2.5v-4" />
    <path d="M3 10.5v4c0 1.38 2.46 2.5 5.5 2.5 1 0 1.95-.12 2.77-.34" />
    <ellipse cx="15.5" cy="15.5" rx="5.5" ry="2.5" />
    <path d="M10 15.5v4c0 1.38 2.46 2.5 5.5 2.5s5.5-1.12 5.5-2.5v-4" />
  </Base>
);

export const IconCreditCard = (p: IconProps) => (
  <Base {...p}>
    <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
    <path d="M2.5 9.5h19M6 15h3" />
  </Base>
);

/** Incoming / deposit — arrow pointing down-left into the wallet. */
export const IconArrowDownLeft = (p: IconProps) => (
  <Base {...p}>
    <path d="M17 7 7 17M17 17H7V7" />
  </Base>
);

/** Outgoing / withdraw — arrow pointing up-right out of the wallet. */
export const IconArrowUpRight = (p: IconProps) => (
  <Base {...p}>
    <path d="M7 17 17 7M8 7h9v9" />
  </Base>
);

export const IconLock = (p: IconProps) => (
  <Base {...p}>
    <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
    <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3M12 14.5v2.5" />
  </Base>
);

export const IconReceipt = (p: IconProps) => (
  <Base {...p}>
    <path d="M5 3.5h14v17l-2.3-1.5L14.4 20 12 18.5 9.6 20 7.3 19 5 20.5V3.5Z" />
    <path d="M9 8h6M9 11.5h6M9 15h3" />
  </Base>
);
