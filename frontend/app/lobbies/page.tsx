"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { useSession } from "@/lib/auth";
import type { Challenge, Lobby } from "@/lib/types";
import { Button, Skeleton } from "@/components/ui";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  IconArrowRight,
  IconPlus,
  IconTarget,
  IconTrophy,
} from "@/components/ui/icons";
import { LobbyCard } from "@/components/lobby/LobbyCard";
import {
  ErrorBanner,
  ErrorState,
  PageContainer,
  PageHeader,
  SignInGate,
} from "@/components/lobby/ui";

export default function LobbiesBrowsePage() {
  const router = useRouter();
  const { status, refresh } = useSession();

  const [lobbies, setLobbies] = useState<Lobby[] | null>(null);
  const [challenges, setChallenges] = useState<Record<string, Challenge>>({});
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setLobbies(null);
    try {
      const [openLobbies, allChallenges] = await Promise.all([
        api.lobbies.list({ status: "open", visibility: "public" }),
        api.challenges.list(),
      ]);
      const map: Record<string, Challenge> = {};
      for (const c of allChallenges) map[c.id] = c;
      setChallenges(map);
      setLobbies(openLobbies);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Couldn't reach the server. Check that the API is running.",
      );
      setLobbies([]);
    }
  }, []);

  useEffect(() => {
    if (status === "authenticated") void load();
  }, [status, load]);

  const joinRandom = async () => {
    setActionError(null);
    setJoining(true);
    try {
      const lobby = await api.lobbies.joinRandom();
      void refresh();
      router.push(`/lobbies/${lobby.id}`);
    } catch (err) {
      if (err instanceof ApiError && (err.isNotFound || err.isConflict)) {
        setActionError(
          "No open public lobby to drop into right now — start one and be the house.",
        );
      } else {
        setActionError(
          err instanceof ApiError
            ? err.message
            : "Couldn't match you into a lobby. Try again.",
        );
      }
      setJoining(false);
    }
  };

  if (status === "loading") {
    return (
      <PageContainer>
        <Skeleton height={92} radius="rounded-lg" />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} height={240} radius="rounded-lg" />
          ))}
        </div>
      </PageContainer>
    );
  }

  if (status === "anonymous") {
    return (
      <PageContainer>
        <PageHeader
          eyebrow="Lobbies"
          title="Open public lobbies"
          description="Drop into a public challenge or start your own. Every seat stakes the same buy-in."
        />
        <div className="mt-10">
          <SignInGate description="Sign in to browse open lobbies, drop into a random one, or start your own." />
        </div>
      </PageContainer>
    );
  }

  const actions = (
    <>
      <Button
        variant="primary"
        onClick={joinRandom}
        loading={joining}
        iconLeft={<IconTarget />}
      >
        Join random
      </Button>
      <Button
        href="/lobbies/new"
        variant="secondary"
        iconLeft={<IconPlus />}
      >
        New lobby
      </Button>
    </>
  );

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Lobbies"
        title="Open public lobbies"
        description="Drop into a public challenge or start your own. Every seat stakes the same buy-in — winner takes the pot."
        actions={actions}
      />

      {actionError && <ErrorBanner message={actionError} className="mt-6" />}

      <div className="mt-8">
        {error ? (
          <ErrorState message={error} onRetry={load} />
        ) : lobbies === null ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} height={240} radius="rounded-lg" />
            ))}
          </div>
        ) : lobbies.length === 0 ? (
          <EmptyState
            icon={<IconTrophy />}
            title="No open lobbies yet"
            description="Be the first to set a challenge and put a pot on the line. Others can then match in."
            action={
              <Button href="/lobbies/new" iconRight={<IconArrowRight />}>
                Create the first lobby
              </Button>
            }
            secondaryAction={
              <Button variant="ghost" size="sm" href="/challenges">
                Browse challenges
              </Button>
            }
          />
        ) : (
          <>
            <p className="mb-4 text-sm text-ink-muted">
              <span className="font-mono tabular-nums text-ink">
                {lobbies.length}
              </span>{" "}
              open {lobbies.length === 1 ? "lobby" : "lobbies"} waiting for players.
            </p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {lobbies.map((lobby) => (
                <LobbyCard
                  key={lobby.id}
                  lobby={lobby}
                  challenge={challenges[lobby.challengeId]}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </PageContainer>
  );
}
