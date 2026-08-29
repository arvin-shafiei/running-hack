import type { Metadata } from "next";
import { OG_IMAGE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Verify a result",
  description:
    "Check a submitted Stakes result before the pot is settled — the recorded figure, how it was tracked, and who it belongs to.",
  alternates: { canonical: "/verify" },
  openGraph: {
    title: "Verify a result · Stakes",
    description:
      "Check a submitted result before the pot is settled — the figure, the method, the athlete.",
    url: "/verify",
    type: "website",
    images: [OG_IMAGE],
  },
};

export default function VerifyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
