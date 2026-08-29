import type { MetadataRoute } from "next";

/**
 * Web app manifest — lets Stakes install cleanly to a phone home screen.
 * Colors mirror the dark canvas (--ink-950) and the brand lime (--lime-500).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Stakes — challenge your friends, stake the pot",
    short_name: "Stakes",
    description:
      "Rally your friends into a fitness challenge, everyone stakes the pot, compete, verify the results — winner takes it.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#080a0f",
    theme_color: "#080a0f",
    categories: ["fitness", "health", "sports", "games"],
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/apple-icon.png",
        sizes: "180x180",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/favicon.ico",
        sizes: "any",
        type: "image/x-icon",
      },
    ],
  };
}
