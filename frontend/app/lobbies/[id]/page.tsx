"use client";

/**
 * The lobby room — the money loop: stake in -> record -> settle -> paid.
 *
 * Everything on this page reads its state from ONE derivation (`deriveFlow`).
 * That is deliberate: the page previously let each panel decide for itself
 * whether it should render, which is how a camera recorder ended up on screen
 * in a lobby whose backend refuses results. Now `flow.canRecord` is the single
 * gate, and it mirrors the server's rule exactly (locked | active).
 *
 * Layout priority, top to bottom: the FlowRail (what do I do now, plus the one
 * loud action) -> the recorder when it's your turn -> standings -> the book ->
 * the roster. Sidebar carries the pot and the seat/owner controls.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { api, ApiError } from "@/lib/api";
import { useSession } from "@/lib/auth";
import type { Bet, Challenge, Evidence, Lobby } from "@/lib/types";
import {
  Badge,
  Button,
  Card,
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
  IconWallet,
} from "@/components/ui/icons";
import { MemberList } from "@/components/lobby/MemberList";
import { BettingBoard } from "@/components/lobby/BettingBoard";
import { type RecordedResult } from "@/components/lobby/ResultRecorder";
import {
  RecordPanel,
  PostedSummary,
  VerifyFooter,
} from "@/components/lobby/RecordPanel";
import { FlowRail, PostedProgress } from "@/components/lobby/FlowRail";
import { SettlementPanel } from "@/components/lobby/SettlementPanel";
import { deriveFlow, pendingMembers } from "@/components/lobby/flow";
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
import { ErrorBanner, ErrorState, PageContainer } from "@/components/lobby/ui";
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
  const [busy, setBusy] = useState<
    null | "join" | "leave" | "lock" | "settle" | "verify"
  >(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastRecorded, setLastRecorded] = useState<RecordedResult | null>(null);
  const [verifyRequested, setVerifyRequested] = useState(false);

  // Settlement needs the viewer's own bets so the payout receipt can show what
  // every side bet returned. The board fetches its own copy for the live odds;
  // this read is only used once the lobby is settled.
  const [settledBets, setSettledBets] = useState<Bet[] | null>(null);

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

  // Pull the resolved book once the lobby settles, for the payout receipt.
  const lobbyStatus = lobby?.status;
  useEffect(() => {
    if (!id || lobbyStatus !== "settled") return;
    let cancelled = false;
    api.lobbies.bets
      .list(id)
      .then((payload) => {
        if (!cancelled) setSettledBets(payload.bets);
      })
      .catch(() => {
        // The receipt degrades to the competitor payout alone — not fatal.
        if (!cancelled) setSettledBets([]);
      });
    return () => {
      cancelled = true;
    };
  }, [id, lobbyStatus]);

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
    const evidence: Evidence = lastRecorded?.evidence ?? {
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

  if (sessionStatus === "loading" || (!lobby && !notFound && !loadError)) {
    return (
      <PageContainer>
        <Skeleton height={40} width={220} radius="rounded-md" />
        <Skeleton height={128} radius="rounded-lg" className="mt-6" />
        <div className="mt-6 grid min-w-0 gap-6 lg:grid-cols-[1.4fr_1fr]">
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

  if (!lobby) return null;

  /* ----------------------------------------------------------- derived ---- */

  // ONE derivation drives every gate, every instruction and every button on
  // this page. See components/lobby/flow.ts.
  const flow = deriveFlow({
    lobby,
    viewer: user ?? null,
    authenticated: sessionStatus === "authenticated",
  });

  const membership = lobby.members.find((m) => m.userId === user?.id) ?? null;
  const paid = countPaid(lobby.members);
  const potPence =
    lobby.potPence ?? derivePotPence(lobby.members, lobby.stakePence);
  const canAfford = (user?.walletPence ?? 0) >= lobby.stakePence;
  const trackerMode = trackerModeForChallenge(challenge ?? undefined);
  const waitingOn = pendingMembers(lobby.members).map((m) =>
    displayNameFor(users, m.userId),
  );

  /* ------------------------------------------------------ primary action -- */

  const joinButton = (
    <Button
      size="lg"
      loading={busy === "join"}
      disabled={
        !canAfford || (lobby.visibility === "private" && !joinCode.trim())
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
      Stake in · <Money pence={lobby.stakePence} weight="semibold" />
    </Button>
  );

  const lockButton = (
    <Button
      size="lg"
      loading={busy === "lock"}
      iconRight={<IconArrowRight />}
      onClick={() => runAction("lock", () => api.lobbies.lock(lobby.id))}
    >
      Lock lobby &amp; start
    </Button>
  );

  const settleButton = (
    <Button
      size="lg"
      loading={busy === "settle"}
      iconLeft={<IconTrophy />}
      onClick={() =>
        runAction("settle", () => api.lobbies.settle(lobby.id), true)
      }
    >
      Settle &amp; pay out · <Money pence={potPence} weight="semibold" />
    </Button>
  );

  /** The single loudest control on the page, chosen by the current step. */
  const primaryAction = (() => {
    switch (flow.step) {
      case "signIn":
        return (
          <Button href="/onboarding" size="lg" iconRight={<IconArrowRight />}>
            Sign in to join · <Money pence={lobby.stakePence} weight="semibold" />
          </Button>
        );
      case "join":
        return joinButton;
      case "joinBlockedFunds":
        return (
          <Button href="/wallet" size="lg" iconLeft={<IconWallet />}>
            Top up your wallet
          </Button>
        );
      case "ownerShouldLock":
        return lockButton;
      case "record":
        return (
          <Button
            href="#record"
            size="lg"
            iconRight={<IconTarget />}
            aria-label="Jump to the recorder"
          >
            Open the recorder
          </Button>
        );
      case "ownerShouldSettle":
        return settleButton;
      case "waitingForLock":
        // The owner holds the only key here, so this viewer has nothing to
        // press in THIS lobby. Without an action the rail is a dead end — offer
        // the one thing that always moves them forward: another heat to enter.
        return (
          <Button href="/lobbies" size="lg" variant="secondary" iconRight={<IconArrowRight />}>
            Browse other lobbies
          </Button>
        );
      case "won":
      case "lost":
      case "settledSpectator":
      case "cancelled":
        return (
          <Button href="/lobbies" size="lg" iconRight={<IconArrowRight />}>
            Find another lobby
          </Button>
        );
      default:
        return null;
    }
  })();

  /** Progress is shown wherever the honest instruction is "wait". */
  const showProgress =
    flow.step === "waitingForOthers" ||
    flow.step === "waitingForSettle" ||
    flow.step === "waitingForLock" ||
    flow.step === "ownerShouldSettle" ||
    (flow.step === "spectate" && flow.fieldSize > 0);

  const winnerName = lobby.winnerUserId
    ? displayNameFor(users, lobby.winnerUserId)
    : null;

  return (
    <PageContainer>
      {/* -------------------------------------------------------- header -- */}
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

      {/* ------------------------------------------------ what do I do now -- */}
      {flow.isSettled ? (
        <SettlementPanel
          lobby={lobby}
          users={users}
          challenge={challenge ?? undefined}
          viewer={user ?? null}
          bets={settledBets}
        />
      ) : (
        <FlowRail
          flow={flow}
          potPence={potPence}
          action={primaryAction}
          progress={
            showProgress ? (
              <PostedProgress
                posted={flow.posted}
                field={flow.fieldSize}
                waitingOn={waitingOn}
              />
            ) : undefined
          }
        />
      )}

      {/* `min-w-0` on both columns is load-bearing: a grid item defaults to
          min-width:auto, so a wide descendant (the pot meter fill, a long
          runner name) forces the track wider than the viewport. Without it
          this page scrolled horizontally to 716px at a 360px viewport. */}
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        {/* ------------------------------------------------- main column -- */}
        <div className="flex min-w-0 flex-col gap-6">
          {/* THE MOMENT. Sits above the standings whenever the viewer is a
              competitor in a live lobby, so recording is never a hunt. */}
          {flow.isMember && !flow.isTerminal && (
            <>
              {flow.canRecord && membership?.result && (
                <PostedSummary result={membership.result} potPence={potPence} />
              )}
              <RecordPanel
                lobby={lobby}
                challenge={challenge ?? undefined}
                mode={trackerMode}
                existingResult={membership?.result}
                unlocked={flow.canRecord}
                lockAction={flow.canLock ? lockButton : undefined}
                onSubmitted={onResultSubmitted}
                verifyFooter={
                  membership?.result ? (
                    <VerifyFooter
                      lobbyId={lobby.id}
                      requested={verifyRequested}
                      verified={Boolean(membership.result.verified)}
                      busy={busy === "verify"}
                      onRequest={requestVerification}
                    />
                  ) : undefined
                }
              />
            </>
          )}

          {/* Live standings — ranked by the win rule, with movement arrows. */}
          <Card padding="md">
            <div className="flex items-center justify-between gap-3">
              <CardTitle className="flex items-center gap-2">
                <IconTrophy className="h-5 w-5 text-pot-text" />
                Leaderboard
              </CardTitle>
              <div className="flex items-center gap-3">
                {!flow.isTerminal && flow.fieldSize > 0 && (
                  <span className="font-mono text-xs tabular-nums text-ink-muted">
                    {flow.posted}/{flow.fieldSize} posted
                  </span>
                )}
                <span className="font-mono text-sm tabular-nums text-ink-muted">
                  {lobby.members.length}/{lobby.maxMembers}
                </span>
              </div>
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
            isCompetitor={flow.isMember}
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
        </div>

        {/* ----------------------------------------------------- sidebar -- */}
        <div className="flex min-w-0 flex-col gap-6">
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
              <span className="text-ink-muted">
                {flow.isSettled ? "Winner took" : "Winner takes"}
              </span>
              <Money pence={potPence} tone="pot" size="lg" weight="bold" />
            </div>
            {flow.isSettled && winnerName && (
              <div className="mt-2 flex items-center justify-between text-sm">
                <span className="text-ink-muted">Winner</span>
                <span className="font-medium text-success-text">
                  {winnerName}
                </span>
              </div>
            )}
          </Card>

          {/* Your seat + owner controls */}
          {!flow.isTerminal && (
            <Card padding="md" className="flex flex-col gap-3">
              <CardTitle as="h3">Your seat</CardTitle>

              {flow.isAnonymous && (
                <p className="text-sm text-ink-muted">
                  {lobby.status === "open"
                    ? "This lobby is open. Sign in to stake in and claim a seat."
                    : "This lobby is already underway. You can still watch and back a competitor."}
                </p>
              )}

              {flow.canJoin && (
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
                  <div className="[&>button]:w-full">{joinButton}</div>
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

              {flow.step === "joinBlockedFull" && (
                <p className="text-sm text-ink-muted">
                  This lobby is full — every seat is taken. Back a competitor on
                  the book instead.
                </p>
              )}

              {flow.isMember && (
                <div className="flex items-center gap-2 rounded-lg bg-surface-2 px-3.5 py-2.5 text-sm">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-success-soft text-success-text">
                    <IconCheck className="h-4 w-4" />
                  </span>
                  <span className="text-ink">
                    You&apos;re in ·{" "}
                    <Money pence={lobby.stakePence} compact tone="muted" />{" "}
                    staked
                  </span>
                </div>
              )}

              {flow.canLeave && (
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
              {(flow.canLock || flow.canSettle) && (
                <div className="mt-1 flex flex-col gap-2 border-t border-line-subtle pt-3">
                  <span className="text-xs font-medium uppercase tracking-wider text-ink-subtle">
                    Owner controls
                  </span>
                  {flow.canLock && (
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
                  {flow.canSettle && (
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
                    {flow.canLock
                      ? "Locking closes the seats and opens the recorder for every player."
                      : flow.allPosted
                        ? "Everyone has posted — settling pays the pot to the winner."
                        : `${flow.posted} of ${flow.fieldSize} have posted. Settling now pays out on the results that are in.`}
                  </p>
                </div>
              )}
            </Card>
          )}

          {/* Share surface — join code, link, native share sheet */}
          {!flow.isTerminal &&
            (lobby.visibility === "public" || flow.isMember) && (
              <ShareSheet lobby={lobby} challengeTitle={challenge?.title} />
            )}

          {/* Challenge details */}
          {challenge && (
            <Card padding="md">
              <CardTitle as="h3">The challenge</CardTitle>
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
