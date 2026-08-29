import type { Metadata } from "next";

export const metadata: Metadata = {
  // Absolute: the parent wallet layout sets a plain string title, which
  // supersedes the root "%s · Stakes" template for this subtree.
  title: { absolute: "Add funds · Stakes" },
  description: "Top up your Stakes play-money balance so you can enter a lobby.",
  robots: { index: false, follow: false },
};

export default function DepositLayout({
  children,
}: { children: React.ReactNode }) {
  return children;
}
