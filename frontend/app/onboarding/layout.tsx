import type { Metadata } from "next";
import { OG_IMAGE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Get started",
  description:
    "Create your Stakes account in seconds. Pick a challenge, stake the pot with play money, and settle it with verified results.",
  alternates: { canonical: "/onboarding" },
  openGraph: {
    title: "Get started · Stakes",
    description:
      "Create your account, pick a challenge, and stake the pot with play money.",
    url: "/onboarding",
    type: "website",
    images: [OG_IMAGE],
  },
};

export default function OnboardingLayout({
  children,
}: { children: React.ReactNode }) {
  return children;
}
