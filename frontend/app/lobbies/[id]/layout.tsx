import type { Metadata } from "next";
import { API_BASE_URL } from "@/lib/api";
import { OG_IMAGE } from "@/lib/site";
import { formatMoney } from "@/lib/utils";
import type { Lobby } from "@/lib/types";

/**
 * The room itself is client-rendered, so this layout exists purely to give a
 * shared lobby link a real title and description instead of the generic
 * site-wide default.
 */
async function getLobby(id: string): Promise<Lobby | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/lobbies/${id}`, {
      signal: AbortSignal.timeout(2500),
      next: { revalidate: 60 },
    });
    if (!res.ok) return null;

    const body: unknown = await res.json();
    const lobby = (body as { lobby?: Lobby } | null)?.lobby ?? (body as Lobby);
    return lobby?.id ? lobby : null;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const lobby = await getLobby(id);

  // Backend unreachable or lobby gone — fall back to something sensible
  // rather than leaking an error into the tab title.
  if (!lobby) {
    return {
      title: { absolute: "Lobby · Stakes" },
      description: "A Stakes lobby — stake the pot, compete, winner takes it.",
      alternates: { canonical: `/lobbies/${id}` },
    };
  }

  const paid = lobby.members.filter((m) => m.stakeStatus === "paid").length;
  const pot = formatMoney(lobby.stakePence * paid, { compact: true });
  const buyIn = formatMoney(lobby.stakePence, { compact: true });
  const seats = `${lobby.members.length}/${lobby.maxMembers} players`;

  const description = `${buyIn} to enter · ${pot} pot · ${seats}. Stake the pot, compete, winner takes it.`;

  return {
    // Absolute: the parent /lobbies layout's plain-string title supersedes the
    // root "%s · Stakes" template here, so the suffix is written out.
    title: { absolute: `${lobby.name} · Stakes` },
    description,
    alternates: { canonical: `/lobbies/${id}` },
    // Private lobbies are join-code gated — keep them out of the index.
    robots:
      lobby.visibility === "public"
        ? undefined
        : { index: false, follow: false },
    openGraph: {
      title: `${lobby.name} · Stakes`,
      description,
      url: `/lobbies/${id}`,
      type: "website",
      images: [OG_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title: `${lobby.name} · Stakes`,
      description,
      images: [OG_IMAGE.url],
    },
  };
}

export default function LobbyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
