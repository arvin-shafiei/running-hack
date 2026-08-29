import type { Metadata } from "next";
import { OG_IMAGE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Open lobbies",
  description:
    "Browse open fitness lobbies, see the pot, the buy-in and who has already staked — then join one and compete for the whole pot.",
  alternates: { canonical: "/lobbies" },
  openGraph: {
    title: "Open lobbies · Stakes",
    description:
      "Browse open fitness lobbies, see the pot, the buy-in and who has already staked.",
    url: "/lobbies",
    type: "website",
    images: [OG_IMAGE],
  },
};

export default function LobbiesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
