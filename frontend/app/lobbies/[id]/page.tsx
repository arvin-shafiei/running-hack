"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { api, ApiError } from "@/lib/api";
import { useSession } from "@/lib/auth";
import type { Challenge, Evidence, Lobby } from "@/lib/types";
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  CardTitle,
  Money,
  Skeleton,
  StakeMeter,
} from "@/components/ui";
import { Field, Input } from "@/components/ui/Field";
import {
  IconArrowRight,
  IconCheck,
  IconShieldCheck,
  IconStopwatch,
  IconTarget,
  IconTrophy,
  IconUsers,
} from "@/components/ui/icons";
import { MemberList } from "@/components/lobby/MemberList";
import { BettingBoard } from "@/components/lobby/BettingBoard";
import {
  ResultRecorder,
  type RecordedResult,
} from "@/components/lobby/ResultRecorder";
import { useUsers, displayNameFor } from "@/components/lobby/useUsers";
import {
  challengeTypeLabel,
  countPaid,
  derivePotPence,
  lobbyStatusVariant,
  statusLabel,
  trackerModeForChallenge,
  trackingModeLabel,
  winRuleLabel,
} from "@/components/lobby/meta";
import {
  ErrorBanner,
  ErrorState,
  PageContainer,
} from "@/components/lobby/ui";
import { Leaderboard, ShareSheet } from "@/components/social";

export default function LobbyRoomPage() {
  const params = useParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const { status: sessionStatus, user, refresh } = useSession();

  const [lobby, setLobby] = useState<Lobby | null>(null);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const [joinCode, setJoinCode] = useState("");
  const [busy, setBusy] = useState<null | "join" | "leave" | "lock" | "settle" | "verify">(
    null,
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastRecorded, setLastRecorded] = useState<RecordedResult | null>(null);
  const [verifyRequested, setVerifyRequested] = useState(false);

  const load = useCallback(async () => {
    // A missing id can never resolve, so it must land on a terminal state
    // rather than leaving the skeleton up forever.
    if (!id) {
      setNotFound(true);
      return;
    }
    setLoadError(null);
    setNotFound(false);
    setLobby(null);
    try {
      const l = await api.lobbies.get(id);
      setLobby(l);
      try {
        setChallenge(await api.challenges.get(l.challengeId));
      } catch {
        setChallenge(null);
      }
    } catch (err) {
      if (err instanceof ApiError && err.isNotFound) {
        setNotFound(true);
      } else {
        setLoadError(
          err instanceof ApiError
            ? err.message
            : "Couldn't load this lobby. Check that the API is running.",
        );
      }
    }
  }, [id]);

  // The lobby read is public, so it must NOT wait on a session. Loading it
  // eagerly (and re-running when the session resolves, so a signing-in user
  // gets their membership view) is what keeps anonymous visitors off the
  // permanent skeleton.
  useEffect(() => {
    if (sessionStatus === "loading") return;
    // Fetch-on-mount: `load` resets to its pending state before awaiting. That
    // synchronous reset is the intended behaviour, not a cascading render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [sessionStatus, load]);

  const memberIds = useMemo(
    () => lobby?.members.map((m) => m.userId) ?? [],
    [lobby],
  );
  const users = useUsers(memberIds, user);

  /* ------------------------------------------------------------- actions -- */

  const runAction = async (
    kind: NonNullable<typeof busy>,
    fn: () => Promise<Lobby>,
    refreshWallet = false,
  ) => {
    setActionError(null);
    setBusy(kind);
    try {
      const updated = await fn();
      setLobby(updated);
      if (refreshWallet) void refresh();
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.message
          : "That action didn't go through. Try again.",
      );
    } finally {
      setBusy(null);
    }
  };

  const onResultSubmitted = (updated: Lobby, recorded: RecordedResult) => {
    setLobby(updated);
    setLastRecorded(recorded);
    setVerifyRequested(false);
  };

  const requestVerification = async () => {
    if (!lobby || !user) return;
    const myMembership = lobby.members.find((m) => m.userId === user.id);
    if (!myMembership?.result) return;
    setActionError(null);
    setBusy("verify");
    const evidence: Evidence =
      lastRecorded?.evidence ??
      {
        type: "note",
        payload: {
          value: myMembership.result.value,
          unit: myMembership.result.unit,
        },
      };
    try {
      await api.lobbies.verifications.create(lobby.id, {
        kind: "result",
        evidence,
      });
      setVerifyRequested(true);
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.message
          : "Couldn't open a verification request.",
      );
    } finally {
      setBusy(null);
    }
  };

  /* --------------------------------------------------------------- gates -- */

  if (sessionStatus === "loading") {
    return (
      <PageContainer>
        <Skeleton height={40} width={220} radius="rounded-md" />
        <div className="mt-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <Skeleton height={420} radius="rounded-lg" />
          <Skeleton height={320} radius="rounded-lg" />
        </div>
      </PageContainer>
    );
  }

  if (notFound) {
    return (
      <PageContainer>
        <ErrorState
          title="Lobby not found"
          message="This lobby may have been settled, cancelled, or the link is wrong."
          onRetry={undefined}
        />
        <div className="mt-4 flex justify-center">
          <Button href="/lobbies" variant="secondary">
            Back to lobbies
          </Button>
        </div>
      </PageContainer>
    );
  }

  if (loadError) {
    return (
      <PageContainer>
        <ErrorState message={loadError} onRetry={load} />
      </PageContainer>
    );
  }

  if (!lobby) {
    return (
      <PageContainer>
        <Skeleton height={40} width={220} radius="rounded-md" />
        <div className="mt-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <Skeleton height={420} radius="rounded-lg" />
          <Skeleton height={320} radius="rounded-lg" />
        </div>
      </PageContainer>
    );
  }

  /* ----------------------------------------------------------- derived ---- */

  const membership = lobby.members.find((m) => m.userId === user?.id) ?? null;
  const isMember = Boolean(membership);
  const isOwner =
    Boolean(user) &&
    (lobby.createdBy === user!.id ||
      membership?.role === "owner" ||
      user!.roles.includes("admin"));
  const paid = countPaid(lobby.members);
  const potPence = lobby.potPence ?? derivePotPence(lobby.members, lobby.stakePence);
  const isFull = lobby.members.length >= lobby.maxMembers;
  const canAfford = (user?.walletPence ?? 0) >= lobby.stakePence;
  const isSettled = lobby.status === "settled";
  const isCancelled = lobby.status === "cancelled";
  const trackerMode = trackerModeForChallenge(challenge ?? undefined);

  // Anonymous spectators see every public figure on this page; only the
  // controls that move money or state swap out for a sign-in prompt.
  const isAnonymous = sessionStatus !== "authenticated" || !user;

  const canJoin = !isAnonymous && !isMember && lobby.status === "open" && !isFull;
  const canLeave = isMember && lobby.status === "open" && !isOwner;
  const canRecord =
    isMember &&
    (lobby.status === "open" ||
      lobby.status === "locked" ||
      lobby.status === "active");
  const canLock = isOwner && lobby.status === "open";
  const canSettle =
    isOwner && (lobby.status === "locked" || lobby.status === "active");

  const winnerName = lobby.winnerUserId
    ? displayNameFor(users, lobby.winnerUserId)
    : null;

  return (
    <PageContainer>
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-line pb-6">
        <div className="flex items-center gap-2 text-sm">
          <Link
            href="/lobbies"
            className="text-ink-muted transition-colors hover:text-ink"
          >
            Lobbies
          </Link>
          <span className="text-ink-subtle">/</span>
          <span className="truncate text-ink">{lobby.name}</span>
        </div>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-ink-muted">
              <IconStopwatch className="h-4 w-4 text-brand-text" />
              {challenge ? challengeTypeLabel(challenge.type) : "Challenge"}
              {challenge ? ` · ${challenge.title}` : ""}
            </div>
            <h1 className="mt-1.5 text-balance font-display text-display-sm font-extrabold text-ink-strong">
              {lobby.name}
            </h1>
          </div>
          <Badge variant={lobbyStatusVariant(lobby.status)} dot size="md">
            {statusLabel(lobby.status)}
          </Badge>
        </div>
      </div>

      {actionError && <ErrorBanner message={actionError} className="mt-6" />}

      {/* Settled banner */}
      {isSettled && (
        <Card
          padding="lg"
          elevated
          className="mt-6 border-pot/40 bg-pot-soft/60"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-pot text-pot-fg">
                <IconTrophy className="h-6 w-6" />
              </span>
              <div>
                <div className="text-xs font-medium uppercase tracking-wider text-pot-text">
                  Winner takes the pot
                </div>
                <div className="mt-0.5 flex items-center gap-2">
                  {lobby.winnerUserId && (
                    <Avatar
                      name={winnerName ?? undefined}
                      src={users[lobby.winnerUserId]?.avatarUrl}
                      size="sm"
                    />
                  )}
                  <span className="font-display text-lg font-bold text-ink-strong">
                    {winnerName ?? "Settled"}
                  </span>
                </div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                Payout
              </div>
              <Money pence={potPence} tone="pot" size="xl" weight="bold" />
            </div>
          </div>
        </Card>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        {/* Main column */}
        <div className="flex flex-col gap-6">
          {/* Live standings — ranked by the win rule, with movement arrows. */}
          <Card padding="md">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <IconTrophy className="h-5 w-5 text-pot-text" />
                Leaderboard
              </CardTitle>
              <span className="font-mono text-sm tabular-nums text-ink-muted">
                {lobby.members.length}/{lobby.maxMembers}
              </span>
            </div>
            <div className="mt-4">
              <Leaderboard
                members={lobby.members}
                users={users}
                challenge={challenge ?? undefined}
                currentUserId={user?.id}
                winnerUserId={lobby.winnerUserId || undefined}
                live={
                  lobby.status === "open" ||
                  lobby.status === "locked" ||
                  lobby.status === "active"
                }
              />
            </div>
          </Card>

          {/* Spectator book — live pari-mutuel odds on the competitors. */}
          <BettingBoard
            lobby={lobby}
            users={users}
            viewer={user}
            isCompetitor={isMember}
            onWalletChanged={refresh}
          />

          {/* Roster — seats, stake status and verification state. */}
          <Card padding="md">
            <CardTitle className="flex items-center gap-2">
              <IconUsers className="h-5 w-5 text-ink-muted" />
              Seats &amp; stakes
            </CardTitle>
            <div className="mt-4">
              <MemberList
                members={lobby.members}
                users={users}
                challenge={challenge ?? undefined}
                currentUserId={user?.id}
                winnerUserId={lobby.winnerUserId || undefined}
              />
            </div>
          </Card>

          {/* Record result */}
          {canRecord && (
            <Card padding="md">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <IconTarget className="h-5 w-5 text-brand-text" />
                  Record your result
                </CardTitle>
              </CardHeader>
              <div className="mt-4">
                <ResultRecorder
                  lobbyId={lobby.id}
                  mode={trackerMode}
                  existingResult={membership?.result}
                  onSubmitted={onResultSubmitted}
                />
              </div>

              {membership?.result && (
                <div className="mt-4 border-t border-line-subtle pt-4">
                  {verifyRequested ? (
                    <div className="flex items-center gap-2 text-sm text-success-text">
                      <IconCheck className="h-4 w-4" />
                      Verification requested — peers can vote in the verify
                      center.
                      <Link
                        href={`/verify?lobby=${lobby.id}`}
                        className="font-medium text-brand-text underline-offset-2 hover:underline"
                      >
                        Open
                      </Link>
                    </div>
                  ) : membership.result.verified ? (
                    <div className="flex items-center gap-2 text-sm text-success-text">
                      <IconShieldCheck className="h-4 w-4" />
                      Your result is verified.
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-sm text-ink-muted">
                        Ask other players to verify your result before payout.
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={requestVerification}
                        loading={busy === "verify"}
                        iconLeft={<IconShieldCheck />}
                      >
                        Request verification
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </Card>
          )}

          {/* Non-member prompt */}
          {!isMember && !isAnonymous && !isSettled && !isCancelled && (
            <Card padding="md" className="border-dashed">
              <div className="flex flex-col items-start gap-2">
                <CardTitle as="h3">Not in this lobby yet</CardTitle>
                <p className="text-sm text-ink-muted">
                  {lobby.status === "open"
                    ? "Stake in from the pot panel to claim a seat and record your result."
                    : "This lobby is already underway and no longer taking players."}
                </p>
              </div>
            </Card>
          )}
        </div>

        {/* Sidebar */}
        <div className="flex flex-col gap-6">
          {/* Pot */}
          <Card padding="md">
            <StakeMeter
              paid={paid}
              joined={lobby.members.length}
              capacity={lobby.maxMembers}
              stakePence={lobby.stakePence}
              label="Live pot"
            />
            <div className="mt-4 flex items-center justify-between border-t border-line-subtle pt-4 text-sm">
              <span className="text-ink-muted">Winner takes</span>
              <Money pence={potPence} tone="pot" size="lg" weight="bold" />
            </div>
          </Card>

          {/* Actions */}
          {!isSettled && !isCancelled && (
            <Card padding="md" className="flex flex-col gap-3">
              <CardTitle as="h3">
                Your seat
              </CardTitle>

              {isAnonymous && (
                <>
                  <p className="text-sm text-ink-muted">
                    {lobby.status === "open"
                      ? "This lobby is open. Sign in to stake in and claim a seat."
                      : "This lobby is already underway."}
                  </p>
                  {lobby.status === "open" && (
                    <Button
                      href="/onboarding"
                      fullWidth
                      size="lg"
                      iconRight={<IconArrowRight />}
                    >
                      Sign in to join ·{" "}
                      <Money pence={lobby.stakePence} weight="semibold" />
                    </Button>
                  )}
                </>
              )}

              {canJoin && (
                <>
                  {lobby.visibility === "private" && (
                    <Field label="Join code" required>
                      <Input
                        value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value)}
                        placeholder="Enter the code you were given"
                        autoComplete="off"
                      />
                    </Field>
                  )}
                  <Button
                    fullWidth
                    size="lg"
                    loading={busy === "join"}
                    disabled={
                      !canAfford ||
                      (lobby.visibility === "private" && !joinCode.trim())
                    }
                    iconRight={<IconArrowRight />}
                    onClick={() =>
                      runAction(
                        "join",
                        () =>
                          api.lobbies.join(
                            lobby.id,
                            lobby.visibility === "private"
                              ? { joinCode: joinCode.trim() }
                              : {},
                          ),
                        true,
                      )
                    }
                  >
                    Stake in ·{" "}
                    <Money pence={lobby.stakePence} weight="semibold" />
                  </Button>
                  {!canAfford && (
                    <p className="text-xs text-danger-text">
                      Not enough coins for the buy-in.{" "}
                      <Link
                        href="/wallet"
                        className="font-medium underline-offset-2 hover:underline"
                      >
                        Top up your wallet
                      </Link>
                      .
                    </p>
                  )}
                </>
              )}

              {!isAnonymous && !isMember && isFull && lobby.status === "open" && (
                <p className="text-sm text-ink-muted">
                  This lobby is full — every seat is taken.
                </p>
              )}

              {isMember && (
                <div className="flex items-center gap-2 rounded-lg bg-surface-2 px-3.5 py-2.5 text-sm">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-success-soft text-success-text">
                    <IconCheck className="h-4 w-4" />
                  </span>
                  <span className="text-ink">You&apos;re in this lobby.</span>
                </div>
              )}

              {canLeave && (
                <Button
                  variant="outline"
                  fullWidth
                  loading={busy === "leave"}
                  onClick={() =>
                    runAction("leave", () => api.lobbies.leave(lobby.id), true)
                  }
                >
                  Leave &amp; refund stake
                </Button>
              )}

              {/* Owner controls */}
              {(canLock || canSettle) && (
                <div className="mt-1 flex flex-col gap-2 border-t border-line-subtle pt-3">
                  <span className="text-xs font-medium uppercase tracking-wider text-ink-subtle">
                    Owner controls
                  </span>
                  {canLock && (
                    <Button
                      variant="secondary"
                      fullWidth
                      loading={busy === "lock"}
                      onClick={() =>
                        runAction("lock", () => api.lobbies.lock(lobby.id))
                      }
                    >
                      Lock lobby
                    </Button>
                  )}
                  {canSettle && (
                    <Button
                      fullWidth
                      loading={busy === "settle"}
                      iconLeft={<IconTrophy />}
                      onClick={() =>
                        runAction(
                          "settle",
                          () => api.lobbies.settle(lobby.id),
                          true,
                        )
                      }
                    >
                      Settle &amp; pay out
                    </Button>
                  )}
                  <p className="text-xs text-ink-subtle">
                    {canLock
                      ? "Locking stops new players joining, then you can settle."
                      : "Settling picks the winner and pays the pot out."}
                  </p>
                </div>
              )}
            </Card>
          )}

          {/* Share surface — join code, link, native share sheet */}
          {!isSettled && !isCancelled && (lobby.visibility === "public" || isMember) && (
            <ShareSheet lobby={lobby} challengeTitle={challenge?.title} />
          )}

          {/* Challenge details */}
          {challenge && (
            <Card padding="md">
              <CardTitle as="h3">
                The challenge
              </CardTitle>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                {challenge.description}
              </p>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-ink-subtle">
                    Win rule
                  </dt>
                  <dd className="mt-0.5 text-ink">{winRuleLabel(challenge)}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-ink-subtle">
                    Unit
                  </dt>
                  <dd className="mt-0.5 font-mono text-ink">{challenge.unit}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-xs uppercase tracking-wide text-ink-subtle">
                    Tracking
                  </dt>
                  <dd className="mt-0.5 text-ink">
                    {trackingModeLabel(challenge.trackingMode)}
                  </dd>
                </div>
              </dl>
              <div className="mt-4 border-t border-line-subtle pt-3">
                <Link
                  href={`/verify?lobby=${lobby.id}`}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-text underline-offset-2 hover:underline"
                >
                  <IconShieldCheck className="h-4 w-4" />
                  Verification center
                </Link>
              </div>
            </Card>
          )}
        </div>
      </div>
    </PageContainer>
  );
}
