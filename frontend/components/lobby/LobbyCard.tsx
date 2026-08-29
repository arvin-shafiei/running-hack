import Image from "next/image";
import Link from "next/link";
import { Avatar, Badge, Card, Money, StakeMeter } from "@/components/ui";
import { IconStopwatch, IconUsers } from "@/components/ui/icons";
import type { Challenge, Lobby } from "@/lib/types";
import {
  challengeTypeLabel,
  countPaid,
  lobbyStatusVariant,
  statusLabel,
} from "./meta";
import { artForChallenge } from "./art";

/**
 * LobbyCard — one open lobby in the browse grid. Links into the room. Member
 * avatars are seeded from their ids (browse doesn't hydrate names to stay light).
 */
export function LobbyCard({
  lobby,
  challenge,
}: {
  lobby: Lobby;
  challenge?: Challenge;
}) {
  const paid = countPaid(lobby.members);
  const joined = lobby.members.length;
  const shownAvatars = lobby.members.slice(0, 5);
  const overflow = joined - shownAvatars.length;
  const art = artForChallenge(challenge);

  return (
    <Link
      href={`/lobbies/${lobby.id}`}
      className="group rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
      aria-label={`Open lobby ${lobby.name}`}
    >
      <Card
        interactive
        padding="none"
        className="flex h-full flex-col overflow-hidden"
      >
        {/* Challenge art: a wide crop of the square source, anchored on the
            subject (~58% height) and left unscaled — zooming in pushes the lit
            figure out of the plate and leaves only dark floor. */}
        <div className="relative h-32 w-full shrink-0 overflow-hidden border-b border-line bg-canvas">
          <Image
            src={art.src}
            alt={art.alt}
            width={art.width}
            height={art.height}
            sizes="(min-width: 1024px) 360px, (min-width: 640px) 45vw, 90vw"
            className="h-full w-full object-cover object-[50%_58%] transition-transform duration-500 ease-out group-hover:scale-105"
          />
        </div>

        <div className="flex flex-1 flex-col p-5 pt-4 sm:p-6 sm:pt-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-ink-muted">
              <IconStopwatch className="h-3.5 w-3.5 text-brand-text" />
              <span className="truncate">
                {challenge ? challengeTypeLabel(challenge.type) : "Challenge"}
                {challenge ? ` · ${challenge.title}` : ""}
              </span>
            </div>
            <h3 className="mt-1.5 truncate font-display text-lg font-bold text-ink-strong">
              {lobby.name}
            </h3>
          </div>
          <Badge variant={lobbyStatusVariant(lobby.status)} dot>
            {statusLabel(lobby.status)}
          </Badge>
        </div>

        <div className="mt-5">
          <StakeMeter
            paid={paid}
            joined={joined}
            capacity={lobby.maxMembers}
            stakePence={lobby.stakePence}
            size="sm"
          />
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-line-subtle pt-4">
          <div className="flex items-center gap-2">
            <div className="flex -space-x-2">
              {shownAvatars.map((m) => (
                <Avatar
                  key={m.userId}
                  name={m.userId}
                  size="xs"
                  className="ring-2 ring-surface"
                />
              ))}
              {overflow > 0 && (
                <span className="inline-flex h-6 items-center rounded-full bg-surface-3 px-2 font-mono text-[0.625rem] font-medium text-ink-muted ring-2 ring-surface">
                  +{overflow}
                </span>
              )}
            </div>
            <span className="inline-flex items-center gap-1 text-xs text-ink-subtle">
              <IconUsers className="h-3.5 w-3.5" />
              <span className="font-mono tabular-nums">
                {joined}/{lobby.maxMembers}
              </span>
            </span>
          </div>
          <div className="text-right">
            <div className="text-[0.625rem] font-medium uppercase tracking-wider text-ink-subtle">
              Buy-in
            </div>
            <Money pence={lobby.stakePence} tone="pot" weight="semibold" />
          </div>
        </div>
        </div>
      </Card>
    </Link>
  );
}
