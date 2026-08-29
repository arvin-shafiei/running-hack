import type { Metadata } from "next";
import { OG_IMAGE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Challenges",
  description:
    "Every Stakes challenge — push-ups, timed miles, plank holds and your own custom events — with the win rule and how each one is tracked.",
  alternates: { canonical: "/challenges" },
  openGraph: {
    title: "Challenges · Stakes",
    description:
      "Push-ups, timed miles, plank holds and custom events — with the win rule for each.",
    url: "/challenges",
    type: "website",
    images: [OG_IMAGE],
  },
};

export default function ChallengesLayout({
  children,
}: { children: React.ReactNode }) {
  return children;
}
