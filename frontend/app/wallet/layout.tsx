import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Wallet",
  description:
    "Your Stakes play-money balance, stakes held in open lobbies, and the full ledger of every payout.",
  // Per-user surface: useful to no crawler, and mirrored in robots.ts.
  robots: { index: false, follow: false },
};

export default function WalletLayout({ children }: { children: React.ReactNode }) {
  return children;
}
