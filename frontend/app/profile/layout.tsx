import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Profile",
  description:
    "Your Stakes record — lobbies entered, results submitted, pots won, and your running balance.",
  // Per-user surface: useful to no crawler, and mirrored in robots.ts.
  robots: { index: false, follow: false },
};

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  return children;
}
