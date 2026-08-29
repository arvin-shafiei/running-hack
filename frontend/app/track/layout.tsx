import type { Metadata } from "next";
import { OG_IMAGE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Rep tracker",
  description:
    "Test the Stakes pose tracker in your browser. Count push-ups and star jumps live from your camera, or check it against a sample clip.",
  alternates: { canonical: "/track" },
  openGraph: {
    title: "Rep tracker · Stakes",
    description:
      "Count push-ups and star jumps live from your camera with on-device pose tracking.",
    url: "/track",
    type: "website",
    images: [OG_IMAGE],
  },
};

export default function TrackLayout({ children }: { children: React.ReactNode }) {
  return children;
}
