"use client";

/**
 * SettlementPanel — the payout moment. Replaces the old thin "winner takes the
 * pot" strip with a receipt that answers all four questions at once: who won,
 * how big the pot was, what landed in THIS viewer's wallet, and where their
 * side bets ended up.
 *
 * Money is gold, wins are emerald (DESIGN.md "The Timing Board"). The viewer's
 * own line is the emphasised one — a settlement screen that doesn't tell you
 * what YOU got is just a scoreboard.
 */
import type { ReactNode } from "react";
import Link from "next/link";
import type { Bet, Challenge, Lobby, User } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Avatar, Badge, Button, Card, Money } from "@/components/ui";
import {
  IconArrowRight,
  IconCheck,
  IconTrophy,
  IconWallet,
} from "@/components/ui/icons";
import { displayNameFor } from "./useUsers";
import { rankMembers, resultDisplay } from "./meta";
import { realisedNetPence } from "./betting";

export interface SettlementPanelProps {
  lobby: Lobby;
  users: Record<string, User>;
  challenge?: Challenge;
  viewer: User | null;
  /** Every bet on this lobby (the panel filters to the viewer's own). */
  bets: Bet[] | null;
}

export function SettlementPanel({
  lobby,
  users,
  challenge,
  viewer,
  bets,
}: SettlementPanelProps) {
  const potPence = lobby.potPence ?? 0;
  const winnerId = lobby.winnerUserId || null;
  const winnerName = winnerId ? displayNameFor(users, winnerId) : null;

  const membership = viewer
    ? (lobby.members.find((m) => m.userId === viewer.id) ?? null)
    : null;
  const viewerCompeted = Boolean(membership);
  const viewerWon = Boolean(viewer && winnerId === viewer.id);

  const myBets = viewer
    ? (bets ?? []).filter((b) => b.bettorUserId === viewer.id)
    : [];
  const betNetPence = myBets.reduce((sum, b) => sum + realisedNetPence(b), 0);
  const betReturnedPence = myBets.reduce((sum, b) => sum + b.payoutPence, 0);
  // Total ever staked across these bets — `LobbyPosition.atRiskPence` only
  // counts still-open bets, which is zero once the lobby has settled.
  const betStakedPence = myBets.reduce((sum, b) => sum + b.amountPence, 0);

  // What actually moved in the viewer's wallet, netted across both games:
  // the competitor payout (pot minus their own stake) plus side-bet P&L.
  const competitorNetPence = viewerCompeted
    ? (viewerWon ? potPence : 0) - lobby.stakePence
    : 0;
  const walletDeltaPence = competitorNetPence + betNetPence;
  const hasWalletDelta = viewerCompeted || myBets.length > 0;

  const ranked = rankMembers(lobby.members, challenge?.higherWins ?? true);
  const runnerUp = ranked.find((r) => r.member.userId !== winnerId);

  return (
    <Card
      padding="lg"
      elevated
      className={cn(
        "mt-6 overflow-hidden",
        viewerWon
          ? "border-success/50 bg-success-soft/50"
          : "border-pot/40 bg-pot-soft/40",
      )}
    >
      {/* ---------------------------------------------------------- headline */}
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex min-w-0 items-center gap-3.5">
          <span
            aria-hidden
            className={cn(
              "inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-full",
              viewerWon
                ? "bg-success text-success-fg"
                : "bg-pot text-pot-fg",
            )}
          >
            <IconTrophy className="h-7 w-7" />
          </span>
          <div className="min-w-0">
            <div
              className={cn(
                "text-xs font-medium uppercase tracking-wider",
                viewerWon ? "text-success-text" : "text-pot-text",
              )}
            >
              {viewerWon ? "You won the pot" : "Winner takes the pot"}
            </div>
            <div className="mt-1 flex items-center gap-2">
              {winnerId && (
                <Avatar
                  name={winnerName ?? undefined}
                  src={users[winnerId]?.avatarUrl}
                  size="sm"
                />
              )}
              <span className="truncate font-display text-xl font-extrabold text-ink-strong">
                {viewerWon ? "You" : (winnerName ?? "Settled")}
              </span>
              {winnerId && lobby.members.find((m) => m.userId === winnerId)?.result && (
                <Badge variant="success" size="sm" mono>
                  {resultDisplay(
                    lobby.members.find((m) => m.userId === winnerId)!.result,
                  )}
                </Badge>
              )}
            </div>
            {runnerUp?.member.result && (
              <p className="mt-1 text-xs text-ink-muted">
                Runner-up {displayNameFor(users, runnerUp.member.userId)} ·{" "}
                <span className="font-mono tabular-nums">
                  {resultDisplay(runnerUp.member.result)}
                </span>
              </p>
            )}
          </div>
        </div>

        <div className="text-right">
          <div className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Pot paid out
          </div>
          <Money pence={potPence} tone="pot" size="xl" weight="bold" />
          <div className="mt-0.5 font-mono text-xs tabular-nums text-ink-subtle">
            {lobby.members.length} ×{" "}
            <Money pence={lobby.stakePence} compact tone="muted" />
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------ your receipt */}
      {hasWalletDelta && (
        <div className="mt-5 rounded-lg border border-line bg-surface/70 p-4">
          <div className="flex items-center gap-2">
            <IconWallet className="h-4 w-4 text-ink-muted" />
            <h3 className="text-xs font-medium uppercase tracking-wider text-ink-muted">
              Your wallet
            </h3>
          </div>

          <dl className="mt-3 flex flex-col gap-2 text-sm">
            {viewerCompeted && (
              <>
                <ReceiptRow
                  label="Your buy-in"
                  value={<Money pence={-lobby.stakePence} signed tone="auto" />}
                />
                {viewerWon && (
                  <ReceiptRow
                    label="Pot won"
                    value={<Money pence={potPence} signed tone="auto" />}
                  />
                )}
              </>
            )}

            {myBets.length > 0 && (
              <>
                <ReceiptRow
                  label={`Side bets (${myBets.length})`}
                  value={<Money pence={-betStakedPence} signed tone="auto" />}
                />
                <ReceiptRow
                  label="Bets returned"
                  value={<Money pence={betReturnedPence} signed tone="auto" />}
                />
              </>
            )}

            <div className="mt-1 flex items-baseline justify-between gap-4 border-t border-line-subtle pt-2.5">
              <dt className="text-sm font-semibold text-ink-strong">
                Net this lobby
              </dt>
              <dd>
                <Money
                  pence={walletDeltaPence}
                  signed
                  tone="auto"
                  size="lg"
                  weight="bold"
                />
              </dd>
            </div>
          </dl>

          {/* Per-bet breakdown: what every side bet actually returned. */}
          {myBets.length > 0 && (
            <ul className="mt-3 flex flex-col gap-1.5 border-t border-line-subtle pt-3">
              {myBets.map((bet) => {
                const net = realisedNetPence(bet);
                const won = bet.status === "won" || bet.status === "paid";
                return (
                  <li
                    key={bet.id}
                    className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span
                        aria-hidden
                        className={cn(
                          "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full",
                          won
                            ? "bg-success-soft text-success-text"
                            : "bg-surface-3 text-ink-subtle",
                        )}
                      >
                        {won ? <IconCheck className="h-2.5 w-2.5" /> : "—"}
                      </span>
                      <span className="truncate text-ink-muted">
                        Backed {displayNameFor(users, bet.onUserId)}
                      </span>
                    </span>
                    <span className="flex items-baseline gap-2 font-mono tabular-nums">
                      <Money pence={bet.amountPence} compact tone="muted" />
                      <span aria-hidden className="text-ink-subtle">
                        →
                      </span>
                      <Money pence={bet.payoutPence} compact />
                      <Money pence={net} signed compact tone="auto" />
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <Button href="/wallet" size="sm" variant="secondary" iconLeft={<IconWallet />}>
              Open wallet
            </Button>
            <Button
              href="/lobbies"
              size="sm"
              variant={viewerWon ? "primary" : "outline"}
              iconRight={<IconArrowRight />}
            >
              Find another lobby
            </Button>
          </div>
        </div>
      )}

      {/* Spectator with no stake and no bets: just point them onward. */}
      {!hasWalletDelta && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-4">
          <p className="text-sm text-ink-muted">
            You weren&apos;t in this one.{" "}
            <Link
              href="/lobbies"
              className="font-medium text-brand-text underline-offset-2 hover:underline"
            >
              Find a lobby with open seats
            </Link>
            .
          </p>
          <Button href="/lobbies" size="sm" iconRight={<IconArrowRight />}>
            Browse lobbies
          </Button>
        </div>
      )}
    </Card>
  );
}

function ReceiptRow({
  label,
  value,
}: {
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-ink-muted">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
