import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/**
 * robots.txt — crawling is allowed everywhere except the authenticated,
 * per-user surfaces, which have nothing useful to index and would only bloat
 * the crawl budget.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/wallet", "/wallet/deposit", "/wallet/withdraw", "/profile"],
    },
    sitemap: siteUrl("/sitemap.xml"),
    host: siteUrl("/"),
  };
}
