import type { MetadataRoute } from "next";
import { API_BASE_URL } from "@/lib/api";
import { siteUrl } from "@/lib/site";
import type { Lobby } from "@/lib/types";

/** Re-check the lobby list hourly; the static routes never change. */
export const revalidate = 3600;

type StaticEntry = {
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority: number;
};

/**
 * Public, crawlable routes. Authenticated surfaces (/wallet, /profile) are
 * omitted here and disallowed in robots.ts.
 */
const STATIC_ROUTES: StaticEntry[] = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/lobbies", changeFrequency: "hourly", priority: 0.9 },
  { path: "/challenges", changeFrequency: "daily", priority: 0.8 },
  { path: "/onboarding", changeFrequency: "monthly", priority: 0.7 },
  { path: "/lobbies/new", changeFrequency: "monthly", priority: 0.5 },
  { path: "/track", changeFrequency: "monthly", priority: 0.4 },
  { path: "/verify", changeFrequency: "monthly", priority: 0.4 },
];

/**
 * Public lobby rooms, so a shared lobby link is discoverable. Private lobbies
 * are join-code gated and deliberately excluded.
 *
 * The sitemap must never fail the build, so a backend that is down, slow, or
 * returning junk degrades to the static routes alone.
 */
async function publicLobbies(): Promise<MetadataRoute.Sitemap> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/lobbies?visibility=public`, {
      signal: AbortSignal.timeout(2500),
      next: { revalidate },
    });
    if (!res.ok) return [];

    const body: unknown = await res.json();
    const lobbies = (body as { lobbies?: Lobby[] } | null)?.lobbies;
    if (!Array.isArray(lobbies)) return [];

    return lobbies
      .filter((l) => l?.id && l.visibility === "public")
      .map((l) => ({
        url: siteUrl(`/lobbies/${l.id}`),
        lastModified: new Date(l.createdAt ?? Date.now()),
        changeFrequency: "hourly" as const,
        priority: 0.6,
      }));
  } catch {
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const lastModified = new Date();

  return [
    ...STATIC_ROUTES.map(({ path, changeFrequency, priority }) => ({
      url: siteUrl(path),
      lastModified,
      changeFrequency,
      priority,
    })),
    ...(await publicLobbies()),
  ];
}
