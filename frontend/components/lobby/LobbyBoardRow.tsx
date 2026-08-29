"use client";

/**
 * LobbyBoardRow — one lobby as a race entry on a timing board.
 *
 * Built for scanning a column of them: every field sits at a fixed x-position
 * so the eye can run straight down a single column (buy-in, pot, seats). The
 * grid degrades to a stacked block under `sm` where columns would be illegible.
 *
 * Complements LobbyCard (the art-led grid tile) rather than replacing it —
 * the browse page offers both densities.
 */

import Image from "next/image";
import Link from "next/link";
import {
  AvatarStack,
  Badge,
  Countdown,
  LiveDot,
  Money,
} from "@/components/ui";
import { IconUsers } from "@/components/ui/icons";
import type { Challenge, Lobby } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  challengeTypeLabel,
  countPaid,
  derivePotPence,
  lobbyStatusVariant,
  statusLabel,
} from "./meta";
import { artForChallenge } from "./art";

export function LobbyBoardRow({
  lobby,
  challenge,
  index = 0,
}: {
  lobby: Lobby;
  challenge?: Challenge;
  /** Position in the board — rendered as the lane number. */
  index?: number;
}) {
  const paid = countPaid(lobby.members);
  const joined = lobby.members.length;
  const potPence = lobby.potPence ?? derivePotPence(lobby.members, lobby.stakePence);
  const fillPct = Math.min((joined / Math.max(lobby.maxMembers, 1)) * 100, 100);
  const seatsLeft = Math.max(lobby.maxMembers - joined, 0);
  const art = artForChallenge(challenge);
  const almostFull = seatsLeft > 0 && seatsLeft <= 1;

  return (
    <Link
      href={`/lobbies/${lobby.id}`}
      aria-label={`Open lobby ${lobby.name}`}
      className={cn(
        "group relative block overflow-hidden rounded-lg border border-line bg-surface",
        "transition-colors duration-200 hover:border-line-strong hover:bg-surface-2",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
      )}
    >
      {/* Fill state as a hairline along the row's bottom edge — the "how full
          is this heat" signal, readable without parsing any number. */}
      <span
        aria-hidden
        className="absolute inset-x-0 bottom-0 h-0.5 bg-line-subtle"
      >
        <span
          className={cn(
            "block h-full transition-[width] duration-700 ease-out",
            almostFull ? "bg-pot" : "bg-brand",
          )}
          style={{ width: `${fillPct}%` }}
        />
      </span>

      <div className="flex flex-col gap-4 p-4 sm:grid sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center sm:gap-5 sm:p-5">
        {/* Lane number + art chip */}
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className="w-6 shrink-0 text-center font-mono text-sm tabular-nums text-ink-subtle"
          >
            {String(index + 1).padStart(2, "0")}
          </span>
          {/* Square thumb, so the frame's own 1:1 composition is used as drawn. */}
          <span className="relative hidden h-14 w-14 shrink-0 overflow-hidden rounded-md bg-canvas sm:block">
            <Image
              src={art.src}
              alt=""
              width={art.width}
              height={art.height}
              sizes="56px"
              className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-110"
            />
          </span>
        </div>

        {/* Identity */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="min-w-0 truncate font-display text-base font-bold text-ink-strong">
              {lobby.name}
            </h3>
            <Badge variant={lobbyStatusVariant(lobby.status)} size="sm" dot>
              {statusLabel(lobby.status)}
            </Badge>
            {lobby.status === "active" && <LiveDot size="sm" label="LIVE" />}
          </div>
          <p className="mt-1 truncate text-xs text-ink-muted">
            {challenge ? challengeTypeLabel(challenge.type) : "Challenge"}
            {challenge ? ` · ${challenge.title}` : ""}
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
            <AvatarStack
              people={lobby.members.map((m) => ({ id: m.userId, name: m.userId }))}
              max={4}
              size="xs"
              total={joined}
            />
            <span className="inline-flex items-center gap-1 text-xs text-ink-subtle">
              <IconUsers className="h-3.5 w-3.5" />
              <span className="font-mono tabular-nums">
                {joined}/{lobby.maxMembers}
              </span>
            </span>
            {seatsLeft > 0 ? (
              <span
                className={cn(
                  "font-mono text-xs tabular-nums",
                  almostFull ? "text-pot-text" : "text-ink-subtle",
                )}
              >
                {seatsLeft} seat{seatsLeft === 1 ? "" : "s"} left
              </span>
            ) : (
              /* An "open" lobby with every seat taken can't be joined. Saying so
                 here stops a browser clicking through to a blocked join. */
              <span className="text-xs font-medium text-ink-subtle">
                Full · watch only
              </span>
            )}
            {lobby.startsAt && (
              <Countdown
                target={lobby.startsAt}
                label="Locks in"
                size="sm"
                expiredLabel="Locked"
                className="gap-0"
              />
            )}
          </div>
        </div>

        {/* Figures — the scan column. Right-aligned so digits stack. */}
        <div className="flex items-center justify-between gap-6 border-t border-line-subtle pt-3 sm:justify-end sm:border-0 sm:pt-0">
          <div className="text-left sm:text-right">
            <div className="text-[0.625rem] font-medium uppercase tracking-wider text-ink-subtle">
              Buy-in
            </div>
            <Money pence={lobby.stakePence} weight="semibold" />
          </div>
          <div className="text-right">
            <div className="text-[0.625rem] font-medium uppercase tracking-wider text-ink-subtle">
              Pot
            </div>
            <Money pence={potPence} tone="pot" size="md" weight="bold" />
            <div className="font-mono text-[0.625rem] tabular-nums text-ink-subtle">
              {paid} staked
            </div>
          </div>
        </div>
      </div>
    </Link>
  );
}
