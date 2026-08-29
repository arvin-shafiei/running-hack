/**
 * Canonical site origin, shared by the metadata routes (sitemap, robots,
 * manifest) and layout.tsx's `metadataBase`.
 *
 * Vercel injects VERCEL_URL without a scheme; NEXT_PUBLIC_SITE_URL overrides it
 * for any other host. Falls back to the local dev origin.
 */
export const SITE_URL: string =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : "http://localhost:3000");

/** Join a route onto the site origin without doubling the slash. */
export function siteUrl(path = "/"): string {
  return new URL(path, SITE_URL).toString();
}

/**
 * Shared social-card image.
 *
 * Next merges metadata *shallowly*, so any segment that declares its own
 * `openGraph` object REPLACES the parent's entirely — including the image
 * inherited from the app/opengraph-image.jpg file convention. Every route that
 * sets `openGraph` must therefore spread this back in, or its link previews
 * ship with no image.
 */
export const OG_IMAGE = {
  url: "/opengraph-image.jpg",
  width: 1200,
  height: 630,
  alt: "Runners racing under stadium floodlights at night, lane lines streaking past, with a stack of gold coins on the track beside them.",
} as const;
