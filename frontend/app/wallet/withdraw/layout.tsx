import type { Metadata } from "next";

export const metadata: Metadata = {
  // Absolute: the parent wallet layout sets a plain string title, which
  // supersedes the root "%s · Stakes" template for this subtree.
  title: { absolute: "Withdraw · Stakes" },
  description: "Move your Stakes play-money winnings back out of your wallet.",
  robots: { index: false, follow: false },
};

export default function WithdrawLayout({
  children,
}: { children: React.ReactNode }) {
  return children;
}
