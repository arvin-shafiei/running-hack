"use client";

/**
 * BettingBoard — the spectator book for one lobby: live pari-mutuel odds per
 * competitor, a one-tap bet action, and the viewer's own position.
 *
 * Placement is OPTIMISTIC: the pool and the bet list update the instant the
 * user commits, then reconcile against the server response. On any failure the
 * pre-flight snapshot is restored wholesale, so the UI can never keep claiming
 * a bet landed when the request did not.
 *
 * Betting closes when the lobby leaves "open" (the backend enforces this), so
 * the locked and settled boards are separate first-class reads of the same
 * data rather than a disabled version of the open one.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { formatMoney } from "@/lib/utils";
import type { Bet, BetPool, Lobby, User } from "@/lib/types";
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardTitle,
  Countdown,
  EmptyState,
  LiveDot,
  Money,
  OddsPill,
  PotMeter,
  Skeleton,
  StatTile,
} from "@/components/ui";
import { IconCheck, IconTrophy, IconUsers } from "@/components/ui/icons";
import { IconCoins } from "@/components/wallet/icons";
import { displayNameFor } from "./useUsers";
import { ErrorBanner } from "./ui";
import { BetSlip } from "./BetSlip";
import { MyBets } from "./MyBets";
import {
  buildBook,
  formatImpliedPct,
  formatOddsBps,
  lobbyPosition,
} from "./betting";

export interface BettingBoardProps {
  lobby: Lobby;
  users: Record<string, User>;
  /** The signed-in viewer, or null when anonymous. */
  viewer: User | null;
  /** True when the viewer competes in this lobby — competitors cannot bet. */
  isCompetitor: boolean;
  /** Called after a bet settles money, so the wallet balance can be refreshed. */
  onWalletChanged: () => void;
}

export function BettingBoard({
  lobby,
  users,
  viewer,
  isCompetitor,
  onWalletChanged,
}: BettingBoardProps) {
  const [pool, setPool] = useState<BetPool | null>(null);
  const [bets, setBets] = useState<Bet[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [openSlipFor, setOpenSlipFor] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const optimisticSeq = useRef(0);

  const lobbyId = lobby.id;
  // The lobby's status is the source of truth for whether the book is open;
  // the pool echoes it, but the lobby prop updates first after owner actions.
  const bettingOpen = lobby.status === "open";
  const isSettled = lobby.status === "settled";
  const isLive = lobby.status === "active" || lobby.status === "locked";

  // `reloads` is the fetch trigger: bumping it re-runs the effect below. State
  // is only written from the awaited response, never synchronously on the
  // effect's own call path.
  const [reloads, setReloads] = useState(0);
  const load = useCallback(() => setReloads((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    api.lobbies.bets
      .list(lobbyId)
      .then((payload) => {
        if (cancelled) return;
        setPool(payload.pool);
        setBets(payload.bets);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadError(
          err instanceof ApiError
            ? err.message
            : "Couldn't load the book for this lobby.",
        );
      });
    return () => {
      cancelled = true;
    };
    // `reloads` is a manual retry / transition trigger, not a value we read.
  }, [lobbyId, reloads]);

  // Re-read the book whenever the lobby transitions (lock / settle), since both
  // resolve bets server-side and change every figure on this panel.
  const lastStatus = useRef(lobby.status);
  useEffect(() => {
    if (lastStatus.current === lobby.status) return;
    lastStatus.current = lobby.status;
    load();
  }, [lobby.status, load]);

  const myBets = useMemo(
    () => (viewer ? (bets ?? []).filter((b) => b.bettorUserId === viewer.id) : []),
    [bets, viewer],
  );

  const book = useMemo(
    () => buildBook(lobby.members, pool, myBets, viewer?.id),
    [lobby.members, pool, myBets, viewer?.id],
  );

  /* ------------------------------------------------------------ placement -- */

  const placeBet = async (onUserId: string, amountPence: number) => {
    if (!viewer) return;
    setActionError(null);
    setPlacing(true);

    // Snapshot for rollback. Restoring these exact objects is what guarantees
    // a failed request leaves no trace of the optimistic bet.
    const previousPool = pool;
    const previousBets = bets;

    // A counter, not a timestamp: the id only has to be unique within this
    // list until the server response replaces it with the real one.
    optimisticSeq.current += 1;
    const optimisticId = `optimistic-${optimisticSeq.current}`;
    const optimisticBet: Bet = {
      id: optimisticId,
      lobbyId,
      bettorUserId: viewer.id,
      onUserId,
      amountPence,
      status: "open",
      oddsBps: 0,
      payoutPence: 0,
      createdAt: "",
      settledAt: "",
    };

    setBets([...(bets ?? []), optimisticBet]);
    setPool(projectPool(pool, lobbyId, onUserId, amountPence));
    setOpenSlipFor(null);

    try {
      const payload = await api.lobbies.bets.place(lobbyId, {
        onUserId,
        amountPence,
      });
      // Reconcile against the server's authoritative pool + real bet id.
      setPool(payload.pool);
      setBets((current) =>
        (current ?? []).map((b) => (b.id === optimisticId ? payload.bet : b)),
      );
      onWalletChanged();
    } catch (err) {
      setPool(previousPool);
      setBets(previousBets);
      setOpenSlipFor(onUserId);
      setActionError(
        err instanceof ApiError
          ? err.message
          : "That bet didn't go through. Nothing was staked.",
      );
    } finally {
      setPlacing(false);
    }
  };

  const cancelBet = async (betId: string) => {
    setActionError(null);
    setCancellingId(betId);

    const previousPool = pool;
    const previousBets = bets;

    // Optimistically drop it from the book.
    const pulled = (bets ?? []).find((b) => b.id === betId);
    setBets((current) => (current ?? []).filter((b) => b.id !== betId));
    if (pulled) {
      setPool(projectPool(pool, lobbyId, pulled.onUserId, -pulled.amountPence));
    }

    try {
      // Cancel returns the recomputed pool, so the board reconciles from the
      // one response — no follow-up read needed.
      const payload = await api.bets.cancel(betId);
      setPool(payload.pool);
      // The optimistic update removed the row; re-insert the now-voided bet so
      // the refund stays visible in the history rather than vanishing.
      setBets((current) => [
        ...(current ?? []).filter((b) => b.id !== payload.bet.id),
        payload.bet,
      ]);
      onWalletChanged();
    } catch (err) {
      setPool(previousPool);
      setBets(previousBets);
      setActionError(
        err instanceof ApiError
          ? err.message
          : "Couldn't pull that bet. It's still standing.",
      );
    } finally {
      setCancellingId(null);
    }
  };

  /* ---------------------------------------------------------------- views -- */

  const targetPence = lobby.maxMembers * lobby.stakePence;
  const position = lobbyPosition(myBets, pool);

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <CardTitle className="flex items-center gap-2">
        <IconCoins className="h-5 w-5 text-pot-text" />
        The book
      </CardTitle>
      {isLive ? (
        <LiveDot label="LIVE" variant="danger" />
      ) : bettingOpen ? (
        <Badge variant="success" size="sm" dot>
          Betting open
        </Badge>
      ) : (
        <Badge variant="neutral" size="sm">
          {isSettled ? "Settled" : "Betting closed"}
        </Badge>
      )}
    </div>
  );

  // ---- loading ----
  if (bets === null && !loadError) {
    return (
      <Card padding="md">
        {header}
        <div className="mt-4 flex flex-col gap-3">
          <Skeleton height={72} radius="rounded-md" />
          {lobby.members.slice(0, 3).map((m) => (
            <Skeleton key={m.userId} height={56} radius="rounded-md" />
          ))}
        </div>
      </Card>
    );
  }

  // ---- load failure ----
  if (loadError) {
    return (
      <Card padding="md">
        {header}
        <div className="mt-4">
          <ErrorBanner message={loadError} />
          <Button variant="secondary" size="sm" className="mt-3" onClick={load}>
            Try again
          </Button>
        </div>
      </Card>
    );
  }

  const poolTotal = pool?.totalPence ?? 0;
  const winnerId = lobby.winnerUserId || null;

  return (
    <Card padding="md">
      {header}

      {actionError && <ErrorBanner message={actionError} className="mt-3" />}

      {/* Odds move on every bet anyone places. Per-runner announcements would
          be unusable, so only the pool total and bet count are spoken. */}
      <span className="sr-only" role="status" aria-live="polite">
        {bettingOpen && pool
          ? `Side pool ${formatMoney(pool.totalPence, { compact: true })} from ${pool.betCount} bet${pool.betCount === 1 ? "" : "s"}`
          : ""}
      </span>

      {/* Pool + pot */}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <PotMeter
          potPence={lobby.potPence ?? 0}
          targetPence={targetPence}
          label="Race pot"
          trailing={
            isSettled ? (
              <Badge variant="pot" size="sm" mono>
                Paid
              </Badge>
            ) : undefined
          }
        />
        <div className="grid grid-cols-2 gap-2">
          <StatTile
            size="sm"
            label="Side pool"
            value={<Money pence={poolTotal} tone="pot" />}
            hint={`${pool?.betCount ?? 0} bet${(pool?.betCount ?? 0) === 1 ? "" : "s"}`}
          />
          <StatTile
            size="sm"
            label="Runners"
            value={lobby.members.length}
            unit={`of ${lobby.maxMembers}`}
            icon={<IconUsers className="h-3.5 w-3.5" />}
          />
        </div>
      </div>

      {/* Countdown to lock, when the lobby advertises a start time */}
      {bettingOpen && lobby.startsAt && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-md border border-line bg-surface-2 px-3.5 py-3">
          <Countdown
            target={lobby.startsAt}
            label="Book closes in"
            size="sm"
            expiredLabel="Closed"
            onExpire={load}
          />
          <span className="max-w-[15rem] text-right text-xs leading-relaxed text-ink-subtle">
            Bets lock when the race starts.
          </span>
        </div>
      )}

      {/* Settled summary */}
      {isSettled && winnerId && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-pot/40 bg-pot-soft/50 px-3.5 py-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-pot text-pot-fg">
              <IconTrophy className="h-4 w-4" />
            </span>
            <div>
              <div className="text-[0.625rem] font-medium uppercase tracking-wider text-pot-text">
                Result
              </div>
              <div className="text-sm font-semibold text-ink-strong">
                {displayNameFor(users, winnerId)} won
              </div>
            </div>
          </div>
          {myBets.length > 0 && (
            <div className="text-right">
              <div className="text-[0.625rem] font-medium uppercase tracking-wider text-ink-muted">
                Your P&amp;L
              </div>
              <Money
                pence={position.realisedNetPence}
                signed
                tone="auto"
                size="lg"
                weight="bold"
              />
            </div>
          )}
        </div>
      )}

      {/* The board */}
      {book.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            size="sm"
            title="No runners yet"
            description="Once competitors stake into this lobby they'll show up here to bet on."
          />
        </div>
      ) : (
        <ul className="mt-4 flex flex-col gap-2">
          {book.map((row) => {
            const name = displayNameFor(users, row.userId);
            const isWinner = winnerId === row.userId;
            const slipOpen = openSlipFor === row.userId;
            const unbacked = row.runner.stakedPence === 0;

            return (
              <li
                key={row.userId}
                className={
                  isWinner
                    ? "rounded-md border border-success/40 bg-success-soft/40 px-3.5 py-3"
                    : "rounded-md border border-line bg-surface-2 px-3.5 py-3"
                }
              >
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar
                      name={name}
                      src={users[row.userId]?.avatarUrl}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-medium text-ink-strong">
                          {name}
                        </span>
                        {isWinner && (
                          <IconTrophy
                            className="h-3.5 w-3.5 shrink-0 text-pot-text"
                            aria-label="Winner"
                          />
                        )}
                        {row.myStakePence > 0 && (
                          <Badge variant="brand" size="sm" mono>
                            Yours
                          </Badge>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-xs tabular-nums text-ink-subtle">
                        {unbacked ? (
                          "Nobody backing"
                        ) : (
                          <>
                            <Money
                              pence={row.runner.stakedPence}
                              compact
                              tone="muted"
                            />{" "}
                            · {formatImpliedPct(row.runner.impliedPctBps)} of pool
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {unbacked ? (
                      <span
                        className="font-mono text-sm font-semibold tabular-nums text-ink-subtle"
                        title="Nothing staked on this runner yet — a bet now would take the whole pool"
                      >
                        {formatOddsBps(row.runner.oddsBps)}
                      </span>
                    ) : (
                      // aria-live off per row: one bet moves every runner's
                      // odds at once, and N live regions firing together is
                      // unusable. The pool summary region speaks instead; the
                      // pill's aria-label still reads on browse.
                      <OddsPill
                        probability={row.probability}
                        format="decimal"
                        size="sm"
                        aria-live="off"
                      />
                    )}

                    {bettingOpen && !isCompetitor && viewer && (
                      <Button
                        size="sm"
                        variant={slipOpen ? "secondary" : "outline"}
                        onClick={() =>
                          setOpenSlipFor(slipOpen ? null : row.userId)
                        }
                        /* size="sm" is 36px tall — under the 44px touch
                           minimum for the primary betting action on a phone.
                           Restored to the sm height from 640px up. */
                        className="h-11 min-w-[3.25rem] px-4 sm:h-9 sm:px-3"
                      >
                        {slipOpen ? "Close" : "Back"}
                      </Button>
                    )}
                  </div>
                </div>

                {slipOpen && viewer && (
                  <BetSlip
                    runnerName={name}
                    onUserId={row.userId}
                    pool={pool}
                    walletPence={viewer.walletPence}
                    placing={placing}
                    onPlace={(amountPence) => placeBet(row.userId, amountPence)}
                    onCancel={() => setOpenSlipFor(null)}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Why you can't bet */}
      {bettingOpen && isCompetitor && (
        <p className="mt-3 flex items-center gap-2 text-xs text-ink-subtle">
          <IconCheck className="h-3.5 w-3.5 text-success-text" />
          You&apos;re racing in this lobby — competitors can&apos;t bet on their
          own race.
        </p>
      )}
      {bettingOpen && !viewer && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-surface-2 px-3.5 py-3">
          <p className="text-xs leading-relaxed text-ink-subtle">
            The odds above are live and public. Sign in to back a runner.
          </p>
          <Button href="/onboarding" size="sm" variant="outline">
            Sign in to bet
          </Button>
        </div>
      )}
      {!bettingOpen && !isSettled && (
        <p className="mt-3 text-xs text-ink-subtle">
          The book closed when this lobby locked. Odds above are final.
        </p>
      )}

      {/* Your position */}
      {viewer && (
        <MyBets
          bets={myBets}
          pool={pool}
          users={users}
          cancellable={bettingOpen}
          cancellingId={cancellingId}
          onCancel={cancelBet}
        />
      )}
    </Card>
  );
}

/**
 * Optimistically recompute the pool as if `amountPence` had just landed on
 * `onUserId` (negative to model a pulled bet). Mirrors the backend's `buildPool`
 * exactly — including leaving odds at 0 for an unbacked runner — so the board
 * never flickers between a locally-derived shape and the server's.
 */
function projectPool(
  pool: BetPool | null,
  lobbyId: string,
  onUserId: string,
  amountPence: number,
): BetPool {
  const base: BetPool = pool ?? {
    lobbyId,
    totalPence: 0,
    betCount: 0,
    runners: [],
    locked: false,
  };

  const total = Math.max(base.totalPence + amountPence, 0);
  const staked = new Map(base.runners.map((r) => [r.userId, { ...r }]));
  const existing = staked.get(onUserId);
  if (existing) {
    existing.stakedPence = Math.max(existing.stakedPence + amountPence, 0);
    existing.betCount = Math.max(existing.betCount + (amountPence > 0 ? 1 : -1), 0);
  } else if (amountPence > 0) {
    staked.set(onUserId, {
      userId: onUserId,
      stakedPence: amountPence,
      betCount: 1,
      oddsBps: 0,
      impliedPctBps: 0,
    });
  }

  const runners = Array.from(staked.values()).map((r) => {
    if (r.stakedPence <= 0 || total <= 0) {
      return { ...r, oddsBps: 0, impliedPctBps: 0 };
    }
    return {
      ...r,
      oddsBps: Math.floor((total * 10_000) / r.stakedPence),
      impliedPctBps: Math.floor((r.stakedPence * 10_000) / total),
    };
  });

  return {
    ...base,
    totalPence: total,
    betCount: Math.max(base.betCount + (amountPence > 0 ? 1 : -1), 0),
    runners,
    locked: base.locked,
  };
}
