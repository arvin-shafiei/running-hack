"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { useSession } from "@/lib/auth";
import type { Challenge, Lobby } from "@/lib/types";
import { Button, LiveDot, Skeleton, StatTile } from "@/components/ui";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconArrowRight, IconPlus, IconTarget, IconUsers } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { LobbyCard } from "@/components/lobby/LobbyCard";
import { LobbyBoardRow } from "@/components/lobby/LobbyBoardRow";
import { countPaid, derivePotPence } from "@/components/lobby/meta";
import { EMPTY_LOBBIES_ART } from "@/components/lobby/art";
import { Reveal, RollingMoney } from "@/components/motion";
import {
  ErrorBanner,
  ErrorState,
  PageContainer,
  PageHeader,
} from "@/components/lobby/ui";

type Density = "board" | "grid";

/** Sort so the lobbies closest to going off are read first. */
function byUrgency(a: Lobby, b: Lobby): number {
  const seatsA = a.maxMembers - a.members.length;
  const seatsB = b.maxMembers - b.members.length;
  // A heat with no seats left can't be joined, so it must never head the board
  // — a browser's first click should always land somewhere they can stake in.
  const joinableA = seatsA > 0;
  const joinableB = seatsB > 0;
  if (joinableA !== joinableB) return joinableA ? -1 : 1;
  // Then the closest to going off (fewest seats left), then by biggest pot.
  if (seatsA !== seatsB) return seatsA - seatsB;
  return (
    derivePotPence(b.members, b.stakePence) -
    derivePotPence(a.members, a.stakePence)
  );
}

export default function LobbiesBrowsePage() {
  const router = useRouter();
  const { status, refresh } = useSession();

  const [lobbies, setLobbies] = useState<Lobby[] | null>(null);
  const [challenges, setChallenges] = useState<Record<string, Challenge>>({});
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [density, setDensity] = useState<Density>("board");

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

  // The lobby list is public data — load it for everyone. Waiting for a session
  // here is what previously left signed-out visitors on a sign-in wall.
  useEffect(() => {
    if (status === "loading") return;
    // Fetch-on-mount: `load` resets to its pending state before awaiting. That
    // synchronous reset is the intended behaviour, not a cascading render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [status, load]);

  const sorted = useMemo(
    () => (lobbies ? [...lobbies].sort(byUrgency) : null),
    [lobbies],
  );

  // Board totals — the "what's live right now" line above the list.
  const totals = useMemo(() => {
    if (!lobbies) return null;
    return lobbies.reduce(
      (acc, l) => {
        acc.pot += l.potPence ?? derivePotPence(l.members, l.stakePence);
        acc.players += l.members.length;
        acc.seats += Math.max(l.maxMembers - l.members.length, 0);
        acc.staked += countPaid(l.members);
        return acc;
      },
      { pot: 0, players: 0, seats: 0, staked: 0 },
    );
  }, [lobbies]);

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
        <div className="mt-8 flex flex-col gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} height={104} radius="rounded-lg" />
          ))}
        </div>
      </PageContainer>
    );
  }

  const isAnonymous = status !== "authenticated";

  // Reading the board is public; only the actions that create or join a lobby
  // need a session, so those swap for a sign-in route rather than gating the page.
  const actions = isAnonymous ? (
    <Button href="/onboarding" variant="primary" iconRight={<IconArrowRight />}>
      Sign in to join
    </Button>
  ) : (
    <>
      <Button
        variant="primary"
        onClick={joinRandom}
        loading={joining}
        iconLeft={<IconTarget />}
      >
        Join random
      </Button>
      <Button href="/lobbies/new" variant="secondary" iconLeft={<IconPlus />}>
        New lobby
      </Button>
    </>
  );

  return (
    <PageContainer>
      <PageHeader
        eyebrow={
          <span className="inline-flex items-center gap-2">
            Lobbies
            <LiveDot size="sm" label="LIVE BOARD" />
          </span>
        }
        title="Open public lobbies"
        description="Drop into a public challenge or start your own. Every seat stakes the same buy-in — winner takes the pot."
        actions={actions}
      />

      {actionError && <ErrorBanner message={actionError} className="mt-6" />}

      {/* Board totals — the marquee across the top of the timing board. */}
      {totals && sorted && sorted.length > 0 && (
        <Reveal className="relative mt-6 overflow-hidden rounded-lg border border-line bg-surface">
          <div
            aria-hidden
            className="bg-lanes pointer-events-none absolute inset-0 opacity-50 [mask-image:linear-gradient(to_right,black,transparent_70%)]"
          />
          <div className="relative grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
            <StatTile
              label="Pot in play"
              value={<RollingMoney pence={totals.pot} tone="pot" />}
              bare
              live
              className="bg-surface p-3.5 sm:p-4"
            />
            <StatTile
              label="Open heats"
              value={sorted.length}
              bare
              className="bg-surface p-3.5 sm:p-4"
            />
            <StatTile
              label="Players in"
              value={totals.players}
              icon={<IconUsers className="h-3.5 w-3.5" />}
              bare
              className="bg-surface p-3.5 sm:p-4"
            />
            <StatTile
              label="Seats free"
              value={totals.seats}
              sentiment={totals.seats === 0 ? "negative" : "positive"}
              bare
              className="bg-surface p-3.5 sm:p-4"
            />
          </div>
        </Reveal>
      )}

      <div className="mt-8">
        {error ? (
          <ErrorState message={error} onRetry={load} />
        ) : sorted === null ? (
          <div className="flex flex-col gap-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} height={104} radius="rounded-lg" />
            ))}
          </div>
        ) : sorted.length === 0 ? (
          /* The illustration sits above the panel rather than inside it:
             EmptyState's `icon` slot is a fixed 56px aria-hidden medallion. */
          <div className="flex flex-col items-center">
            <Image
              src={EMPTY_LOBBIES_ART.src}
              alt={EMPTY_LOBBIES_ART.alt}
              width={EMPTY_LOBBIES_ART.width}
              height={EMPTY_LOBBIES_ART.height}
              sizes="(min-width: 640px) 420px, 300px"
              className="mb-2 h-auto w-[280px] max-w-full sm:w-[360px]"
            />
            <EmptyState
              className="w-full"
              title="No open lobbies yet"
              description="Be the first to set a challenge and put a pot on the line. Others can then match in."
              action={
                <Button
                  href={isAnonymous ? "/onboarding" : "/lobbies/new"}
                  iconRight={<IconArrowRight />}
                >
                  {isAnonymous
                    ? "Sign in to start a lobby"
                    : "Create the first lobby"}
                </Button>
              }
              secondaryAction={
                <Button variant="ghost" size="sm" href="/challenges">
                  Browse challenges
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-ink-muted">
                <span className="font-mono tabular-nums text-ink">
                  {sorted.length}
                </span>{" "}
                open {sorted.length === 1 ? "heat" : "heats"} · closest to filling
                first
              </p>
              <DensityToggle value={density} onChange={setDensity} />
            </div>

            {density === "board" ? (
              <ol className="flex flex-col gap-2.5">
                {sorted.map((lobby, i) => (
                  <Reveal as="li" key={lobby.id} index={i} step={45}>
                    <LobbyBoardRow
                      lobby={lobby}
                      challenge={challenges[lobby.challengeId]}
                      index={i}
                    />
                  </Reveal>
                ))}
              </ol>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {sorted.map((lobby, i) => (
                  <Reveal key={lobby.id} index={i} step={45}>
                    <LobbyCard
                      lobby={lobby}
                      challenge={challenges[lobby.challengeId]}
                    />
                  </Reveal>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </PageContainer>
  );
}

/* ------------------------------------------------------------- density -- */

function DensityToggle({
  value,
  onChange,
}: {
  value: Density;
  onChange: (next: Density) => void;
}) {
  const options: Array<{ value: Density; label: string }> = [
    { value: "board", label: "Board" },
    { value: "grid", label: "Grid" },
  ];
  return (
    <div
      role="radiogroup"
      aria-label="Result density"
      className="inline-flex gap-1 rounded-lg border border-line bg-surface-2 p-1"
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              "inline-flex h-8 items-center rounded-md px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "bg-surface text-ink-strong shadow-sm"
                : "text-ink-muted hover:text-ink",
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
