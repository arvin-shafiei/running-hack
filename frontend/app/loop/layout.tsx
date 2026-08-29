import type { Metadata } from "next";
import { OG_IMAGE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Loop",
  description:
    "Close the wellness feedback loop: log what you change, and Stakes tells you whether it's actually working — a signed effect with an honest confidence level, spoken aloud so you can hear it on the move.",
  alternates: { canonical: "/loop" },
  openGraph: {
    title: "Loop · Stakes",
    description:
      "Is it actually working? Log a change; get a clear verdict with visible uncertainty — not another dashboard.",
    url: "/loop",
    type: "website",
    images: [OG_IMAGE],
  },
};

export default function LoopLayout({ children }: { children: React.ReactNode }) {
  return children;
}
