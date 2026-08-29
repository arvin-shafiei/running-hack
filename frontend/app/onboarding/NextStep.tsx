"use client";

/**
 * The screen a user lands on the moment they have a session — whether they
 * just registered or arrived at /onboarding already signed in.
 *
 * The rule this exists to satisfy: never dead-end after signup. A brand-new
 * account has no lobbies, so a bare "you're in" card would leave the user
 * staring at nothing. Instead both real next actions are offered as working
 * buttons, with "Join a random lobby" doing the actual API call and routing
 * straight into the lobby room.
 */

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useSession } from "@/lib/auth";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Money } from "@/components/ui/Money";
import {
  IconArrowRight,
  IconCheck,
  IconPlus,
  IconTarget,
  IconUsers,
} from "@/components/ui/icons";
import type { User } from "@/lib/types";

export function NextStep({ user }: { user: User }) {
  const router = useRouter();
  const { signOut, refresh } = useSession();
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Match into any open public lobby the wallet can afford. Deliberately sent
   * with no `maxStakePence` filter: the backend already rejects lobbies the
   * user cannot pay for, and passing a cap narrows the pool to nothing once
   * the affordable lobbies are joined.
   */
  const joinRandom = async () => {
    setError(null);
    setJoining(true);
    try {
      const lobby = await api.lobbies.joinRandom({});
      void refresh();
      router.push(`/lobbies/${lobby.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.isNotFound) {
        setError(
          "No open lobby has a free seat your wallet can cover right now — start your own instead.",
        );
      } else {
        setError(
          err instanceof ApiError
            ? err.message
            : "Couldn't find a lobby. Try again, or start your own.",
        );
      }
      setJoining(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-12 sm:py-16">
      <Card padding="lg" elevated className="flex flex-col gap-6">
        {/* Who you are, and what you have to play with. */}
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-success-soft text-success-text">
            <IconCheck className="h-6 w-6" />
          </span>
          <div className="flex flex-col gap-1">
            <h1 className="font-display text-2xl font-bold text-ink-strong">
              You&apos;re in, {user.displayName.split(" ")[0]}
            </h1>
            <p className="text-sm text-ink-muted">
              Pick how you want to start. Both take about ten seconds.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-lg border border-line bg-surface-2 p-3">
          <Avatar name={user.displayName} src={user.avatarUrl} size="md" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink">
              {user.displayName}
            </p>
            <p className="text-xs text-ink-subtle">{user.email}</p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-xs uppercase tracking-wider text-ink-muted">
              Wallet
            </p>
            <Money pence={user.walletPence} tone="pot" weight="semibold" />
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-danger/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
          >
            {error}
          </div>
        )}

        {/* The two real next actions. */}
        <div className="flex flex-col gap-3">
          <Button
            size="lg"
            fullWidth
            loading={joining}
            onClick={joinRandom}
            iconLeft={<IconUsers />}
          >
            Join a random lobby
          </Button>
          <Button
            href="/lobbies/new"
            size="lg"
            fullWidth
            variant="secondary"
            iconLeft={<IconPlus />}
          >
            Start your own lobby
          </Button>
          <Button
            href="/lobbies"
            variant="ghost"
            fullWidth
            iconRight={<IconArrowRight />}
          >
            Browse all open lobbies
          </Button>
        </div>

        <div className="flex items-start gap-2 border-t border-line pt-4 text-xs leading-relaxed text-ink-subtle">
          <IconTarget className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <p>
            Your balance is play money — no card, nothing real at stake. Staking
            into a lobby holds the amount until the lobby settles.
          </p>
        </div>

        <button
          type="button"
          onClick={() => signOut()}
          className="mx-auto text-xs text-ink-subtle underline-offset-2 hover:text-ink-muted hover:underline"
        >
          Sign out
        </button>
      </Card>
    </div>
  );
}
