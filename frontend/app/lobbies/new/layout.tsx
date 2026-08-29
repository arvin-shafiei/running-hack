import type { Metadata } from "next";
import { OG_IMAGE } from "@/lib/site";

export const metadata: Metadata = {
  // `absolute` because the closest parent (app/lobbies/layout.tsx) sets a plain
  // string title, which replaces the root's "%s · Stakes" template for this
  // subtree — so the suffix has to be written out here.
  title: { absolute: "Create a lobby · Stakes" },
  description:
    "Start a lobby: pick the challenge, set the buy-in and the number of seats, then invite your friends to stake the pot.",
  alternates: { canonical: "/lobbies/new" },
  openGraph: {
    title: "Create a lobby · Stakes",
    description:
      "Pick the challenge, set the buy-in, invite your friends to stake the pot.",
    url: "/lobbies/new",
    type: "website",
    images: [OG_IMAGE],
  },
};

export default function NewLobbyLayout({
  children,
}: { children: React.ReactNode }) {
  return children;
}
