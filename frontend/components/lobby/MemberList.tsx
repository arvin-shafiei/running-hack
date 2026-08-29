import { Avatar, Badge } from "@/components/ui";
import { IconCheck, IconShieldCheck, IconTrophy } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import type { Challenge, Membership, User } from "@/lib/types";
import {
  rankMembers,
  resultDisplay,
  stakeStatusVariant,
  statusLabel,
} from "./meta";
import { displayNameFor } from "./useUsers";

/**
 * MemberList — the lobby scoreboard. Ranks members by their submitted result
 * per the challenge's win rule, marks the owner + the settled winner, and shows
 * each seat's stake status and (if verified) a verification tick.
 */
export function MemberList({
  members,
  users,
  challenge,
  currentUserId,
  winnerUserId,
}: {
  members: Membership[];
  users: Record<string, User>;
  challenge?: Challenge;
  currentUserId?: string;
  winnerUserId?: string;
}) {
  const higherWins = challenge?.higherWins ?? true;
  const ranked = rankMembers(members, higherWins);

  return (
    <ol className="flex flex-col gap-1.5">
      {ranked.map(({ member, rank }) => {
        const isWinner = Boolean(winnerUserId) && member.userId === winnerUserId;
        const isYou = member.userId === currentUserId;
        const name = displayNameFor(users, member.userId);
        const user = users[member.userId];

        return (
          <li
            key={member.userId}
            className={cn(
              "flex items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors",
              isWinner
                ? "border-pot/40 bg-pot-soft"
                : "border-transparent bg-surface-2",
            )}
          >
            <span className="w-5 shrink-0 text-center font-mono text-sm tabular-nums text-ink-subtle">
              {rank ?? "–"}
            </span>
            <Avatar name={user?.displayName ?? name} src={user?.avatarUrl} size="sm" />

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="truncate text-sm font-medium text-ink">
                  {name}
                </span>
                {isYou && (
                  <span className="rounded-full bg-brand-soft px-1.5 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wide text-brand-text">
                    You
                  </span>
                )}
                {member.role === "owner" && (
                  <Badge variant="neutral" size="sm">
                    Owner
                  </Badge>
                )}
                {isWinner && (
                  <IconTrophy className="h-3.5 w-3.5 text-pot-text" aria-label="Winner" />
                )}
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-ink-subtle">
                <Badge variant={stakeStatusVariant(member.stakeStatus)} size="sm">
                  {statusLabel(member.stakeStatus)}
                </Badge>
                {member.result?.verified && (
                  <span className="inline-flex items-center gap-0.5 text-success-text">
                    <IconShieldCheck className="h-3.5 w-3.5" />
                    Verified
                  </span>
                )}
              </div>
            </div>

            <div className="shrink-0 text-right">
              <div
                className={cn(
                  "font-mono text-lg tabular-nums",
                  isWinner
                    ? "font-semibold text-pot-text"
                    : member.result
                      ? "text-ink-strong"
                      : "text-ink-subtle",
                )}
              >
                {resultDisplay(member.result)}
              </div>
              {member.result && !member.result.verified && (
                <div className="text-[0.625rem] uppercase tracking-wide text-ink-subtle">
                  Awaiting verify
                </div>
              )}
              {member.result?.verified && (
                <div className="inline-flex items-center gap-0.5 text-[0.625rem] uppercase tracking-wide text-success-text">
                  <IconCheck className="h-3 w-3" />
                  Confirmed
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
